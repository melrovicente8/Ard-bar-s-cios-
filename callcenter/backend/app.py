"""Call Center Copilot — API.

Ouve a chamada (microfone do agente + áudio do auscultador/partilhado),
transcreve, sugere respostas em tempo real e produz o resumo da chamada.
"""
import asyncio
import base64
import json
import logging
import os
import re
import subprocess
import tempfile
import time
import uuid
from datetime import datetime, timezone
from typing import List, Literal, Optional

import httpx
import ocr as nexus_ocr
import talkdesk as td
import transcriber as whisper
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel

from knowledge import (
    context as kb_context,
    search as kb_search,
    titles as kb_titles,
    tokens as kb_tokens,
)

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("callcenter")

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://mongo:27017")
DB_NAME = os.environ.get("DB_NAME", "callcenter")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_TRANSCRIBE_MODEL = os.environ.get("GEMINI_TRANSCRIBE_MODEL", "gemini-3.5-transcribe")
GEMINI_FALLBACK_MODELS = [
    m.strip()
    for m in os.environ.get(
        "GEMINI_FALLBACK_MODELS", "gemini-3.5-flash,gemini-3.6-flash"
    ).split(",")
    if m.strip()
]
# Transcrição: "auto" usa o Gemini e passa ao modelo local quando ele falha;
# "local" transcreve sempre na máquina (sem nuvem); "gemini" nunca usa o local.
TRANSCRIBE_ENGINE = os.environ.get("TRANSCRIBE_ENGINE", "auto").strip().lower()
# Quando o Gemini recusa por quota (429/503), fica de fora durante este tempo
# para os excertos seguintes não esperarem pelos erros dele.
GEMINI_COOLDOWN = int(os.environ.get("GEMINI_COOLDOWN", "600"))
_gemini_baixa_ate = 0.0

# Modelos que rejeitam `thinkingConfig` (devolvem 400) — não lhe passamos esse campo.
NO_THINKING_MODELS = {"gemini-3.5-flash-lite", "gemini-3.5-transcribe", "gemini-flash-lite-latest"}
# Uma resposta da IA que demore mais do que isto deixa de interessar: a chamada tem
# de fechar (com o resumo de recurso) em vez de ficar presa à espera do modelo.
IA_PRAZO = 20


def supports_thinking(name: str) -> bool:
    return name not in NO_THINKING_MODELS
GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Call Center Copilot")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Speaker = Literal["agente", "cliente"]

# Ficha de contacto usada na app de registo de atendimento.
FICHA_SIM_NAO = (
    "validacao_dados",
    "bd_actualizada",
    "custos",
    "siga",
    "reagendamento_17h",
    "satisfacao",
)
FICHA_TEXTO = ("nome_interlocutor", "relacao_tt", "contacto", "motivo")


# ---------- Helpers ----------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean_number(value: Optional[str]) -> str:
    """Guarda o número só com dígitos, mantendo o + quando é internacional."""
    value = (value or "").strip()
    if not value:
        return ""
    digits = re.sub(r"\D", "", value)
    return f"+{digits}" if value.startswith("+") else digits


def clean_json(text: str) -> dict:
    """A IA às vezes devolve o JSON dentro de ```json ... ```."""
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.MULTILINE).strip()
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("sem JSON na resposta")
    return json.loads(text[start : end + 1])


async def gemini(
    prompt: str,
    audio_b64: Optional[str] = None,
    mime: Optional[str] = None,
    model: Optional[str] = None,
) -> str:
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Falta a chave GEMINI_API_KEY. Adiciona-a nos segredos da app.",
        )
    parts: List[dict] = [{"text": prompt}]
    if audio_b64:
        parts.append({"inline_data": {"mime_type": mime or "audio/wav", "data": audio_b64}})
    primary = model or GEMINI_MODEL
    # O modelo pode estar saturado (503/429): tenta de novo e recorre a alternativos.
    candidates = [primary, primary] + GEMINI_FALLBACK_MODELS
    resp = None
    # Todo o pedido tem um prazo: com o modelo saturado, as tentativas e as esperas
    # entre elas não podem deixar o agente à espera para sempre.
    prazo = time.monotonic() + IA_PRAZO
    async with httpx.AsyncClient(timeout=IA_PRAZO) as http:
        for attempt, name in enumerate(candidates):
            resto = prazo - time.monotonic()
            if resto < 2:
                log.warning("Gemini sem tempo para %s", name)
                break
            # Orçamento de saída pequeno: respostas curtas e rápidas (com 2048 tokens
            # o modelo demora ~25 s em vez de ~1 s nestas tarefas).
            config = {"temperature": 0.35, "maxOutputTokens": 1024}
            if supports_thinking(name):
                # Respostas curtas e rápidas: sem "thinking" para não atrasar a chamada.
                config["thinkingConfig"] = {"thinkingBudget": 0}
            body = {"contents": [{"role": "user", "parts": parts}], "generationConfig": config}
            try:
                resp = await http.post(
                    f"{GEMINI_BASE}/{name}:generateContent",
                    params={"key": GEMINI_API_KEY},
                    json=body,
                    timeout=resto,
                )
            except httpx.HTTPError as exc:
                log.warning("Gemini rede (%s): %s", name, exc)
                resp = None
                await asyncio.sleep(min(1.5 * (attempt + 1), max(0.0, prazo - time.monotonic())))
                continue
            if resp.status_code == 200:
                break
            log.warning("Gemini %s (%s): %s", resp.status_code, name, resp.text[:300])
            if resp.status_code not in (429, 500, 503):
                break
            await asyncio.sleep(min(1.5 * (attempt + 1), max(0.0, prazo - time.monotonic())))
    if resp is None or resp.status_code != 200:
        if resp is not None and resp.status_code == 429:
            raise HTTPException(
                status_code=503,
                detail=(
                    "A chave da IA esgotou a quota do Gemini (429). "
                    "Verifica o plano e a faturação da chave."
                ),
            )
        if resp is None:
            raise HTTPException(
                status_code=503, detail="A IA não respondeu a tempo. Tenta outra vez."
            )
        raise HTTPException(status_code=502, detail="A IA não respondeu. Tenta novamente.")
    data = resp.json()
    try:
        return "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"])
    except (KeyError, IndexError):
        raise HTTPException(status_code=502, detail="Resposta inválida da IA.")


def to_wav(raw: bytes, suffix: str) -> bytes:
    """Converte qualquer áudio do browser (webm/ogg/mp4) em WAV 16 kHz mono."""
    src = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
    src.write(raw)
    src.close()
    dst = src.name + ".wav"
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-i", src.name, "-ac", "1", "-ar", "16000", "-f", "wav", dst],
            capture_output=True,
            timeout=90,
        )
        with open(dst, "rb") as fh:
            wav = fh.read()
        if len(wav) < 100:
            raise HTTPException(status_code=422, detail="Áudio vazio ou ilegível.")
        return wav
    finally:
        for path in (src.name, dst):
            try:
                os.remove(path)
            except OSError:
                pass


def gemini_em_baixa() -> bool:
    return time.monotonic() < _gemini_baixa_ate


def marcar_gemini_em_baixa() -> None:
    global _gemini_baixa_ate
    _gemini_baixa_ate = time.monotonic() + GEMINI_COOLDOWN


def limpar_transcricao(texto: str) -> str:
    texto = (texto or "").strip().strip('"')
    texto = re.sub(r"^\s*(transcrição|texto)\s*:\s*", "", texto, flags=re.IGNORECASE)
    return "" if texto in {"", "-"} else texto.strip()


async def transcrever_excerto(wav: bytes) -> tuple:
    """Transcreve com o Gemini e recorre ao modelo local quando ele não responde."""
    usar_local = TRANSCRIBE_ENGINE == "local" or (
        TRANSCRIBE_ENGINE != "gemini" and gemini_em_baixa()
    )
    if not usar_local:
        prompt = (
            "Transcreve este excerto de uma chamada telefónica em português de Portugal, "
            "literalmente e sem comentários. Devolve só o texto falado. "
            "Se não houver fala inteligível, devolve string vazia."
        )
        try:
            texto = await gemini(
                prompt,
                audio_b64=base64.b64encode(wav).decode(),
                mime="audio/wav",
                model=GEMINI_TRANSCRIBE_MODEL,
            )
            return limpar_transcricao(texto), "gemini"
        except HTTPException as exc:
            if exc.status_code not in (502, 503):
                raise
            log.warning("Gemini não transcreveu (%s): %s", exc.status_code, exc.detail)
            if TRANSCRIBE_ENGINE == "gemini":
                raise
            if exc.status_code == 503:
                # Quota esgotada ou chave em falta: não vale a pena insistir já.
                marcar_gemini_em_baixa()
    if not whisper.disponivel():
        raise HTTPException(
            status_code=503,
            detail=(
                "A transcrição está indisponível: o Gemini não respondeu e o modelo "
                "local (faster-whisper) não está instalado."
            ),
        )
    return limpar_transcricao(await whisper.transcrever(wav)), "local"


# ---------- Models ----------
class TurnIn(BaseModel):
    speaker: Speaker
    text: str


class CallIn(BaseModel):
    agent_name: Optional[str] = None
    customer_name: Optional[str] = None
    numero_contacto: Optional[str] = None
    talkdesk_call_id: Optional[str] = None
    cliente_nome: Optional[str] = None
    cliente_pn: Optional[str] = None
    cliente_morada: Optional[str] = None


class IdentificacaoIn(BaseModel):
    """Dados que identificam a chamada na Talkdesk (número de entrada e ID)."""

    numero_contacto: Optional[str] = None
    talkdesk_call_id: Optional[str] = None


class ClienteIn(BaseModel):
    """Dados do cliente copiados da aplicação Nexus (nome, PN, morada)."""

    cliente_nome: Optional[str] = None
    cliente_pn: Optional[str] = None
    cliente_morada: Optional[str] = None


class TextoIn(BaseModel):
    texto: str


class CallOut(BaseModel):
    id: str
    status: str
    started_at: str
    ended_at: Optional[str] = None
    agent_name: Optional[str] = None
    customer_name: Optional[str] = None
    numero_contacto: Optional[str] = ""
    talkdesk_call_id: Optional[str] = ""
    cliente_nome: Optional[str] = ""
    cliente_pn: Optional[str] = ""
    cliente_morada: Optional[str] = ""
    transcript: List[dict] = []
    summary: Optional[dict] = None


async def get_call(call_id: str) -> dict:
    call = await db.calls.find_one({"id": call_id}, {"_id": 0})
    if not call:
        raise HTTPException(status_code=404, detail="Chamada não encontrada.")
    return call


def normalize_ficha(raw: Optional[dict], call_id: str) -> dict:
    """Mantém a ficha sempre com os mesmos campos e valores Sim/Não/Não aplicável."""
    raw = raw if isinstance(raw, dict) else {}
    ficha = {"id": call_id}
    for field in FICHA_SIM_NAO:
        value = raw.get(field)
        value = value.strip().lower() if isinstance(value, str) else ""
        if value.startswith("sim"):
            ficha[field] = "Sim"
        elif value.startswith("não") or value.startswith("nao"):
            ficha[field] = "Não aplicável" if "aplic" in value else "Não"
        else:
            ficha[field] = "Não aplicável"
    for field in FICHA_TEXTO:
        value = raw.get(field)
        ficha[field] = value.strip() if isinstance(value, str) else ""
    # Fichas antigas juntavam nome e relacionamento num só campo.
    if not ficha["nome_interlocutor"] and isinstance(raw.get("nome_relacionamento"), str):
        ficha["nome_interlocutor"] = raw["nome_relacionamento"].strip()
    return ficha


def limpar_lido(valor: str) -> str:
    """Valores mascarados («123******») não são dados a guardar."""
    valor = (valor or "").strip()
    return "" if nexus_ocr.MASCARADO.search(valor) else valor


def cliente_texto(call: dict) -> str:
    """Dados do cliente copiados do Nexus, numa linha (nome · PN · morada)."""
    pn = (call.get("cliente_pn") or "").strip()
    partes = [call.get("cliente_nome"), f"PN {pn}" if pn else None, call.get("cliente_morada")]
    return " · ".join(p.strip() for p in partes if isinstance(p, str) and p.strip())


def transcript_text(turns: List[dict], limit: int = 40) -> str:
    lines = []
    for t in turns[-limit:]:
        who = "AGENTE" if t.get("speaker") == "agente" else "CLIENTE"
        lines.append(f"{who}: {t.get('text', '')}")
    return "\n".join(lines) or "(sem falas registadas)"


# ---------- Aprendizagem com as respostas do agente ----------
async def remember_answer(text: str) -> None:
    """Guarda as respostas dadas pelo agente para as sugestões seguirem o estilo dele."""
    text = (text or "").strip()
    if len(text) < 12:
        return
    await db.learnings.update_one(
        {"text": text},
        {
            "$set": {"last_at": now_iso()},
            "$inc": {"usos": 1},
            "$setOnInsert": {"text": text, "at": now_iso()},
        },
        upsert=True,
    )


async def learned_examples(query: str, limit: int = 4) -> str:
    """Respostas anteriores do agente mais próximas do que está a ser dito agora."""
    rows = [
        row
        async for row in db.learnings.find({}, {"_id": 0}).sort("last_at", -1).limit(80)
    ]
    if not rows:
        return ""
    words = kb_tokens(query)
    scored = sorted(
        rows,
        key=lambda row: (-len(words & kb_tokens(row.get("text", ""))), row.get("usos", 0)),
    )
    picked = [row["text"][:220] for row in scored[:limit] if row.get("text")]
    return "\n".join(f"- {text}" for text in picked)


# ---------- Routes ----------
@app.on_event("startup")
async def preparar_transcricao_local():
    """Deixa o modelo local pronto antes de a chamada precisar dele."""
    if TRANSCRIBE_ENGINE != "gemini":
        whisper.preparar()


@app.get("/api/health")
async def health():
    return {
        "ok": True,
        "ai": bool(GEMINI_API_KEY),
        "model": GEMINI_MODEL,
        "transcribe_model": GEMINI_TRANSCRIBE_MODEL,
        "transcribe": TRANSCRIBE_ENGINE,
        "transcribe_local": whisper.disponivel(),
        "talkdesk": td.configurado(),
    }


@app.get("/api/talkdesk/estado")
async def talkdesk_estado():
    """Confirma se as credenciais de consulta da Talkdesk estão a funcionar."""
    return await td.estado()


@app.get("/api/knowledge")
async def read_knowledge(q: str = "", limit: int = 3):
    """Pesquisa na bibliografia de atendimento (procedimentos, valores, encaminhamentos)."""
    if not q.strip():
        return {"secoes": [{"titulo": t, "texto": ""} for t in kb_titles()]}
    return {"secoes": kb_search(q, limit)}


@app.get("/api/calls")
async def list_calls(limit: int = 30):
    cursor = db.calls.find({}, {"_id": 0}).sort("started_at", -1).limit(limit)
    return [c async for c in cursor]


@app.get("/api/calls/{call_id}")
async def read_call(call_id: str):
    return await get_call(call_id)


@app.post("/api/calls", response_model=CallOut)
async def create_call(payload: CallIn):
    call = {
        "id": str(uuid.uuid4()),
        "status": "em_curso",
        "started_at": now_iso(),
        "ended_at": None,
        "agent_name": payload.agent_name or "Agente",
        "customer_name": payload.customer_name or "Cliente",
        "numero_contacto": clean_number(payload.numero_contacto),
        "talkdesk_call_id": (payload.talkdesk_call_id or "").strip(),
        "cliente_nome": (payload.cliente_nome or "").strip(),
        "cliente_pn": (payload.cliente_pn or "").strip(),
        "cliente_morada": (payload.cliente_morada or "").strip(),
        "transcript": [],
        "summary": None,
    }
    await db.calls.insert_one(dict(call))
    return call


@app.patch("/api/calls/{call_id}/identificacao")
async def set_identificacao(call_id: str, payload: IdentificacaoIn):
    """Guarda o número de entrada e o ID da chamada na Talkdesk.

    É também o ponto de entrada para a Talkdesk (webhook/integração) preencher
    automaticamente estes dados quando a conta estiver ligada.
    """
    await get_call(call_id)
    update = {}
    if payload.numero_contacto is not None:
        update["numero_contacto"] = clean_number(payload.numero_contacto)
    if payload.talkdesk_call_id is not None:
        update["talkdesk_call_id"] = payload.talkdesk_call_id.strip()
    if update:
        await db.calls.update_one({"id": call_id}, {"$set": update})
    call = await get_call(call_id)
    return {
        "ok": True,
        "numero_contacto": call.get("numero_contacto", ""),
        "talkdesk_call_id": call.get("talkdesk_call_id", ""),
    }


@app.patch("/api/calls/{call_id}/cliente")
async def set_cliente(call_id: str, payload: ClienteIn):
    """Guarda os dados do cliente (nome, PN, morada) copiados do Nexus."""
    await get_call(call_id)
    update = {}
    for field in ("cliente_nome", "cliente_pn", "cliente_morada"):
        value = getattr(payload, field)
        if value is not None:
            update[field] = value.strip()
    if update:
        await db.calls.update_one({"id": call_id}, {"$set": update})
    call = await get_call(call_id)
    return {
        "ok": True,
        "cliente_nome": call.get("cliente_nome", ""),
        "cliente_pn": call.get("cliente_pn", ""),
        "cliente_morada": call.get("cliente_morada", ""),
    }


@app.post("/api/cliente/extrair")
async def extrair_cliente(payload: TextoIn):
    """Lê o texto copiado da página do cliente no Nexus e devolve nome, PN e morada."""
    texto = (payload.texto or "").strip()
    if len(texto) < 5:
        raise HTTPException(status_code=422, detail="Cola a ficha do cliente do Nexus.")
    prompt = f"""És um assistente que lê texto copiado da aplicação interna de atendimento
(E-Redes / Nexus) e extrai os dados do cliente.

TEXTO COPIADO:
\"\"\"
{texto[:6000]}
\"\"\"

Devolve APENAS JSON válido, sem markdown, com esta forma:
{{"nome": "nome do cliente (titular do contrato), ou ''",
  "pn": "código do PN / ponto de entrega (ex.: PT0002000…), ou ''",
  "morada": "morada completa numa só linha, ou ''"}}

Regras: copia os valores tal como aparecem no texto, sem inventar nem completar.
O nome do utilizador com sessão iniciada (cabeçalho, canto superior, menu do utilizador,
«Bem-vindo», «Olá», «Sessão», «Sair») é o do agente e nunca é o nome do cliente: ignora-o.
O PN começa por «PT» (ex.: PT0002000…); o campo «Número P. N.» é o mesmo PN. O NIF
aparece mascarado com asteriscos e não é o PN.
Se um dado não estiver no texto, devolve string vazia nesse campo."""
    raw = await gemini(prompt)
    try:
        data = clean_json(raw)
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(status_code=502, detail="Não consegui ler os dados do cliente.")
    return {
        "cliente_nome": limpar_lido(data.get("nome")),
        # Um NIF mascarado ou outro valor qualquer não pode entrar como PN.
        "cliente_pn": nexus_ocr.pn_valido(str(data.get("pn") or "")),
        "cliente_morada": limpar_lido(data.get("morada")),
    }


# A IA só entra quando as regras não chegam, e nunca mais de uma vez por minuto:
# é ela que separa nome, PN, morada, número e ID quando o ecrã tem outra disposição.
_ultima_ia_ecra = 0.0
ESPERA_IA_ECRA = 60
# Uma imagem a ser lida de cada vez (ver `ler_ecra`).
_ocr_a_ler = False


async def extrair_ecra(texto: str) -> dict:
    """Separa nome, PN, morada e número do texto lido do ecrã partilhado."""
    prompt = f"""És um assistente que lê o texto reconhecido de uma fotografia do ecrã de um
agente de call center da E-Redes. No ecrã estão, tipicamente, a aplicação interna Nexus ou
EDP Contact (dados do cliente, em campos com fundo amarelo sobre branco e, por vezes, no
bloco «P15-» com fundo cinzento/azul claro), o bloco de notas do agente (onde ele escreve
o nome do cliente, sem rótulo) e a aplicação Talkdesk (a chamada, com o número de quem liga).

TEXTO LIDO DO ECRÃ:
\"\"\"
{texto[:6000]}
\"\"\"

Devolve APENAS JSON válido, sem markdown, com esta forma:
{{"nome": "nome do titular do contrato (cliente), ou ''",
  "pn": "código do PN / ponto de entrega (ex.: PT0002000…), ou ''",
  "morada": "morada completa numa só linha, ou ''",
  "numero": "número de telefone de quem está a ligar, só dígitos, ou ''",
  "id_chamada": "identificador/ID da chamada mostrado pela Talkdesk (letras e dígitos), ou ''"}}

Regras: copia os valores tal como aparecem, sem inventar nem completar. O nome do utilizador
com sessão iniciada (cabeçalho, canto superior, menu do utilizador, «Bem-vindo», «Olá»,
«Sessão», «Sair») é o do agente e nunca é o nome do cliente: ignora-o. O número é o de quem
liga (o contacto da chamada na Talkdesk), não um telefone da
E-Redes nem um NIF. O PN está visível no Nexus e começa por «PT» (ex.: PT0002000…); o campo
«Número P. N.» é o mesmo PN. O NIF aparece mascarado com asteriscos e não é o PN. O ID da
chamada é o código que a Talkdesk
atribui a esta chamada (por vezes junto ao rótulo «Call ID», «ID da chamada» ou «Interaction
ID»), não o número do telefone nem o ID do agente. O nome do cliente pode estar escrito à mão
no bloco de notas, sem rótulo nenhum: aceita-o como nome se for claramente um nome de pessoa.
Se um dado não estiver no texto, devolve string vazia."""

    raw = await gemini(prompt)
    try:
        data = clean_json(raw)
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(status_code=502, detail="A IA devolveu um formato inesperado.")
    numero = re.sub(r"\D", "", str(data.get("numero") or ""))
    # «+351 912…» é o mesmo número nacional: fica só com os 9 dígitos.
    if len(numero) == 12 and numero.startswith("351"):
        numero = numero[3:]
    id_chamada = re.sub(r"[^0-9A-Za-z\-]", "", str(data.get("id_chamada") or ""))
    return {
        "cliente_nome": limpar_lido(data.get("nome")),
        # Um NIF mascarado ou outro valor qualquer não pode entrar como PN.
        "cliente_pn": nexus_ocr.pn_valido(str(data.get("pn") or "")),
        "cliente_morada": limpar_lido(data.get("morada")),
        "numero_contacto": numero if len(numero) >= 9 else "",
        "talkdesk_call_id": id_chamada if len(id_chamada) >= 6 else "",
    }


@app.post("/api/cliente/ecra")
async def ler_ecra(imagem: UploadFile = File(...), ia: str = "auto"):
    """Lê a fotografia do que está partilhado e extrai nome, PN, morada, número e ID.

    Com o ecrã inteiro partilhado a mesma imagem tem o Nexus e a app da Talkdesk,
    por isso o número de quem liga e o ID da chamada também são lidos daqui.
    `ia=1` usa sempre a IA; `ia=auto` (o que a leitura automática usa) começa pelas
    regras e só chama a IA quando falta algum campo, no máximo uma vez por minuto;
    `ia=0` fica só pelas regras.
    """
    global _ocr_a_ler
    raw = await imagem.read()
    if len(raw) < 2000:
        raise HTTPException(status_code=422, detail="A imagem do separador veio vazia.")
    # Uma leitura de cada vez: a leitura automática pede uma imagem a cada 12 s e,
    # com várias a decorrer, o tesseract atrasava (e bloqueava) a API toda.
    if _ocr_a_ler:
        raise HTTPException(status_code=429, detail="Ainda estou a ler a imagem anterior.")
    _ocr_a_ler = True
    try:
        # O tesseract é pesado: fora do ciclo do servidor, para a transcrição e o
        # resto da API continuarem a responder enquanto a imagem é lida.
        texto = await asyncio.to_thread(nexus_ocr.ler, raw)
    except (RuntimeError, subprocess.SubprocessError) as exc:
        log.warning("OCR falhou: %s", exc)
        raise HTTPException(status_code=503, detail="Não consegui ler a imagem do separador.")
    finally:
        _ocr_a_ler = False
    if len(texto.strip()) < 5:
        raise HTTPException(
            status_code=422,
            detail="Não encontrei texto na imagem. Partilha o separador do Nexus e tenta outra vez.",
        )

    dados = nexus_ocr.campos(texto)
    modo = (ia or "auto").strip().lower()
    pode_ia = bool(GEMINI_API_KEY) and not gemini_em_baixa()
    falta = not all(dados.values())
    global _ultima_ia_ecra
    if modo in ("1", "true", "sim"):
        usar_ia = pode_ia
    elif modo in ("auto", ""):
        usar_ia = pode_ia and falta and time.monotonic() - _ultima_ia_ecra >= ESPERA_IA_ECRA
    else:
        usar_ia = False
    if usar_ia:
        _ultima_ia_ecra = time.monotonic()
        try:
            lido = await extrair_ecra(texto)
            dados = {campo: lido.get(campo) or valor for campo, valor in dados.items()}
        except HTTPException as exc:
            if exc.status_code == 503:
                marcar_gemini_em_baixa()
    return {"ok": True, **dados, "texto": texto[:600]}


@app.delete("/api/calls/{call_id}")
async def delete_call(call_id: str):
    result = await db.calls.delete_one({"id": call_id})
    if not result.deleted_count:
        raise HTTPException(status_code=404, detail="Chamada não encontrada.")
    return {"ok": True}


@app.post("/api/calls/{call_id}/turns")
async def add_turn(call_id: str, payload: TurnIn):
    call = await get_call(call_id)
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(status_code=422, detail="Fala vazia.")
    turn = {"speaker": payload.speaker, "text": text, "at": now_iso()}
    await db.calls.update_one({"id": call_id}, {"$push": {"transcript": turn}})
    if payload.speaker == "agente":
        await remember_answer(text)
    return {"ok": True, "turn": turn, "total": len(call.get("transcript", [])) + 1}


@app.post("/api/calls/{call_id}/suggest")
async def suggest(call_id: str):
    call = await get_call(call_id)
    turns = call.get("transcript", [])
    if not turns:
        raise HTTPException(status_code=422, detail="Ainda não há falas para analisar.")

    referencia = kb_context(transcript_text(turns, limit=10))
    estilo = await learned_examples(transcript_text(turns, limit=6))
    prompt = f"""És um copiloto de atendimento telefónico (call center) em português de Portugal.
Estás a ouvir uma chamada em direto. Ajuda o agente AGORA.

TRANSCRIÇÃO (mais recente no fim):
{transcript_text(turns)}

BIBLIOGRAFIA DE ATENDIMENTO (usa só o que se aplicar; não inventes valores nem procedimentos):
{referencia or "(sem referência aplicável)"}

RESPOSTAS QUE ESTE AGENTE JÁ DEU (aprende com elas: segue o mesmo estilo, tom e fórmulas):
{estilo or "(ainda sem respostas registadas)"}

DADOS DO CLIENTE (copiados do Nexus; é o titular do contrato e pode não ser quem fala):
{cliente_texto(call) or "(não preenchido)"}

Devolve APENAS JSON válido, sem markdown, com esta forma:
{{"sugestoes": [{{"texto": "frase pronta a dizer pelo agente", "porque": "motivo em 6 palavras"}}],
  "sentimento": "positivo|neutro|negativo",
  "proximo_passo": "o que o agente deve fazer a seguir, numa frase curta",
  "alerta": "risco ou oportunidade a ter em conta, ou string vazia"}}

Regras: 3 sugestões, cada uma com no máximo 30 palavras, naturais e educadas,
adequadas ao que o cliente acabou de dizer. Se o cliente pediu algo concreto,
uma sugestão deve confirmar o pedido. Usa os valores e procedimentos da bibliografia
quando se aplicarem (ex.: compensação de 20 €, selagem 17,04 € + IVA, corte/religação
29,94–146,10 € + IVA). As sugestões devem soar como o próprio agente: usa as respostas
anteriores dele como modelo de estilo. Não inventes dados (preços, prazos, nomes)."""

    raw = await gemini(prompt)
    try:
        data = clean_json(raw)
    except (ValueError, json.JSONDecodeError):
        raise HTTPException(status_code=502, detail="A IA devolveu um formato inesperado.")

    sugestoes = [s for s in data.get("sugestoes", []) if isinstance(s, dict) and s.get("texto")]
    result = {
        "sugestoes": sugestoes[:3],
        "sentimento": data.get("sentimento") or "neutro",
        "proximo_passo": data.get("proximo_passo") or "",
        "alerta": data.get("alerta") or "",
        "referencias": [s["titulo"] for s in kb_search(transcript_text(turns, limit=10))],
        "gerado_em": now_iso(),
    }
    await db.calls.update_one({"id": call_id}, {"$set": {"last_suggestion": result}})
    return result


async def build_summary(
    turns: List[dict], call_id: str, cliente: str = "", cliente_nome: str = ""
) -> dict:
    """Preenche a ficha de contacto e o resumo a partir da transcrição."""
    referencia = kb_context(transcript_text(turns, limit=400))
    prompt = f"""És um assistente que preenche a ficha de contacto de uma chamada de call center,
em português de Portugal. A ficha serve para registar o atendimento na aplicação de registo de contactos.

Analisa a transcrição e devolve APENAS JSON válido, sem markdown, com esta forma:
{{"ficha": {{
   "nome_interlocutor": "nome da pessoa com quem o agente falou (o interlocutor), ou '' se não for dito",
   "relacao_tt": "relação do interlocutor com o titular do contrato (TT), ex.: 'Titular do contrato (TT)', 'Cônjuge do TT', 'Filho/a do TT', 'Representante do TT', ou '' se não for dito",
   "validacao_dados": "Sim|Não|Não aplicável",
   "bd_actualizada": "Sim|Não|Não aplicável",
   "custos": "Sim|Não|Não aplicável",
   "siga": "Sim|Não|Não aplicável",
   "reagendamento_17h": "Sim|Não|Não aplicável",
   "satisfacao": "Sim|Não|Não aplicável",
   "contacto": "telefone, email ou outro contacto referido, ou ''",
   "motivo": "motivo do contacto em poucas palavras (ex.: 'Pretende saber o estado da encomenda')"
 }},
 "resumo": "parágrafo de 2 a 4 frases com o essencial da chamada",
 "sentimento": "positivo|neutro|negativo"}}

Significado dos campos:
- validacao_dados: os dados do cliente foram validados / a legitimidade foi confirmada na chamada?
- bd_actualizada: a base de dados foi atualizada durante a chamada?
- custos: foram tratados custos (pagamentos, valores, isenções)?
- siga: é preciso seguimento, ou seja, trabalho posterior para outra equipa?
- reagendamento_17h: ficou marcado um reagendamento até às 17h?
- satisfacao: foi registada a satisfação do cliente?
- motivo: o que o cliente pretende ("Pretende saber…").

Regras: responde "Sim" ou "Não" apenas quando a transcrição o mostrar; se a chamada não
tratar desse assunto responde "Não aplicável". Não inventes informação que não esteja na transcrição.

Quem fala com o agente é o interlocutor e pode NÃO ser o titular do contrato (TT). Identifica
sempre o nome do interlocutor tal como é dito (primeiro e último nome) e a relação dele com o
TT. Se for o próprio titular, escreve em relacao_tt "Titular do contrato (TT)". Se a relação
não for dita na chamada, deixa relacao_tt como ''. Não confundas o titular do contrato com o
interlocutor nem inventes nomes ou parentescos. O nome que vem nos dados do cliente é o do
titular: só o usa como interlocutor se a chamada o confirmar.

DADOS DO CLIENTE (do Nexus; é o titular do contrato e não é necessariamente o interlocutor):
{cliente or "(não preenchido)"}

BIBLIOGRAFIA DE ATENDIMENTO (para acertar valores, procedimentos e encaminhamentos):
{referencia or "(sem referência aplicável)"}

TRANSCRIÇÃO:
{transcript_text(turns, limit=400)}"""

    raw = await gemini(prompt)
    try:
        data = clean_json(raw)
    except (ValueError, json.JSONDecodeError):
        data = {"resumo": raw.strip()[:1500]}

    ficha = normalize_ficha(data.get("ficha"), call_id)
    # O nome nunca fica vazio: a chamada diz o nome ou usa-se o titular do Nexus.
    if not ficha["nome_interlocutor"] and cliente_nome.strip():
        ficha["nome_interlocutor"] = cliente_nome.strip()
        ficha["relacao_tt"] = ficha["relacao_tt"] or "Titular do contrato (TT)"

    return {
        "ficha": ficha,
        "resumo": (data.get("resumo") or "").strip(),
        "sentimento": data.get("sentimento") or "neutro",
        "referencias": [s["titulo"] for s in kb_search(transcript_text(turns, limit=400))],
        "gerado_em": now_iso(),
    }


@app.post("/api/calls/{call_id}/ficha")
async def draft_ficha(call_id: str):
    """Preenche a ficha durante a chamada, para no fim ser instantânea."""
    call = await get_call(call_id)
    turns = call.get("transcript", [])
    if not turns:
        raise HTTPException(status_code=422, detail="Ainda não há falas para preencher a ficha.")
    summary = await build_summary(
        turns, call_id, cliente_texto(call), call.get("cliente_nome") or ""
    )
    await db.calls.update_one(
        {"id": call_id},
        {"$set": {"draft": {"summary": summary, "turn_count": len(turns)}}},
    )
    return summary


def summary_sem_ia(turns: List[dict], call_id: str, motivo: str, call: Optional[dict] = None) -> dict:
    """Resumo de recurso: a chamada tem de fechar mesmo sem transcrição ou sem IA.

    A ficha sai na mesma preenchida com o que a chamada já tem: o número de entrada
    e o motivo dito pelo cliente, para não ficar uma ficha vazia no fim.
    """
    texto = " ".join(turn.get("text", "") for turn in turns).strip()
    resumo = motivo if not texto else f"{motivo} Falas registadas: {texto[:600]}"
    ficha = normalize_ficha(None, call_id)
    call = call or {}
    if call.get("numero_contacto"):
        ficha["contacto"] = call["numero_contacto"]
    cliente = next(
        (
            (turn.get("text") or "").strip()
            for turn in turns
            if turn.get("speaker") == "cliente" and (turn.get("text") or "").strip()
        ),
        "",
    )
    if cliente:
        ficha["motivo"] = cliente[:160]
    # O nome nunca fica vazio: a chamada diz o nome ou usa-se o titular do Nexus.
    if not ficha["nome_interlocutor"] and (call.get("cliente_nome") or "").strip():
        ficha["nome_interlocutor"] = call["cliente_nome"].strip()
        ficha["relacao_tt"] = ficha["relacao_tt"] or "Titular do contrato (TT)"
    return {
        "ficha": ficha,
        "resumo": resumo,
        "sentimento": "neutro",
        "referencias": [],
        "gerado_em": now_iso(),
    }


@app.post("/api/calls/{call_id}/end")
async def end_call(call_id: str):
    call = await get_call(call_id)
    turns = call.get("transcript", [])

    draft = call.get("draft") or {}
    # A ficha já foi preparada durante a chamada: terminar fica instantâneo.
    if turns and draft.get("summary") and draft.get("turn_count") == len(turns):
        summary = draft["summary"]
    elif turns:
        try:
            summary = await build_summary(
                turns, call_id, cliente_texto(call), call.get("cliente_nome") or ""
            )
        except HTTPException as err:
            # A IA pode estar em baixo ou sem quota: a chamada fecha na mesma.
            summary = summary_sem_ia(
                turns, call_id, f"Resumo automático indisponível ({err.detail}).", call
            )
    else:
        summary = summary_sem_ia(
            [], call_id, "Chamada terminada sem transcrição registada.", call
        )

    ended_at = now_iso()
    await db.calls.update_one(
        {"id": call_id},
        {"$set": {"status": "terminada", "ended_at": ended_at, "summary": summary}},
    )
    return {"id": call_id, "status": "terminada", "ended_at": ended_at, "summary": summary}


@app.post("/api/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    call_id: Optional[str] = Form(None),
    speaker: Speaker = Form("cliente"),
):
    """Recebe um excerto de áudio do browser, transcreve-o e junta à chamada."""
    raw = await audio.read()
    if len(raw) < 800:
        return {"ok": True, "skipped": True, "text": ""}

    suffix = ".webm"
    name = (audio.filename or "").lower()
    for ext in (".ogg", ".mp4", ".m4a", ".wav", ".webm"):
        if name.endswith(ext):
            suffix = ext
            break

    wav = to_wav(raw, suffix)
    text, engine = await transcrever_excerto(wav)
    if not text:
        return {"ok": True, "skipped": True, "text": "", "engine": engine}

    if call_id:
        turn = {"speaker": speaker, "text": text, "at": now_iso()}
        guardado = await db.calls.update_one({"id": call_id}, {"$push": {"transcript": turn}})
        if not guardado.matched_count:
            # A chamada foi apagada no histórico: o ecrã tem de saber para não ficar
            # a gravar falas que nunca ficam guardadas.
            raise HTTPException(status_code=404, detail="Chamada não encontrada.")
        if speaker == "agente":
            await remember_answer(text)
        return {"ok": True, "text": text, "turn": turn, "engine": engine}
    return {"ok": True, "text": text, "engine": engine}
