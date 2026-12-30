"""Leitura da imagem do que está partilhado (Nexus e app da Talkdesk).

O browser não deixa a app ler o conteúdo de outro separador; a partilha só dá
vídeo e áudio. Por isso a app tira uma fotografia ao que está partilhado e lê o
texto dessa imagem com o tesseract (OCR), procurando o nome, o PN e a morada do
Nexus e o número de quem está a ligar na Talkdesk. Com o ecrã inteiro partilhado
a mesma fotografia tem as duas aplicações.
"""
import os
import re
import subprocess
import tempfile

# Rótulos usados na página do cliente no Nexus.
LABEL_NOME = re.compile(r"^(nome|nome do cliente|titular|cliente)\b[:\s]*(.*)$", re.I)
LABEL_MORADA = re.compile(
    r"^(morada|endere[cç]o|local de entrega|local de consumo)\b[:\s]*(.*)$", re.I
)
# O OCR troca dígitos por letras parecidas, por isso aceitam-se letras e depois
# só se guardam os dígitos (ver `_pn`).
PN = re.compile(r"\bPT[0-9A-Za-z| \t]{10,40}")
CODIGO_POSTAL = re.compile(r"\b\d{4}-\d{3}\b")
OUTROS_LABELS = re.compile(
    r"^(pn|nipc|nif|telefone|contacto|contrato|email|e-mail|tarifa|cliente|titular)\b",
    re.I,
)
# Número de quem liga, como a Talkdesk o mostra: 9 dígitos (2xx ou 9xx), com ou
# sem indicativo e separadores.
TELEFONE = re.compile(
    r"(?:\+?351[\s.\-]?)?(?<![\d])(?:"
    r"([29]\d{2})[\s.\-]?(\d{3})[\s.\-]?(\d{3})"  # 912 345 678
    r"|([29]\d)[\s.\-]?(\d{3})[\s.\-]?(\d{2})[\s.\-]?(\d{2})"  # 91 234 56 78
    r")(?![\d])"
)


def ler(imagem: bytes) -> str:
    """Devolve o texto reconhecido na imagem (português + inglês)."""
    src = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    src.write(imagem)
    src.close()
    try:
        # `--psm 3` (automático) é o que se porta melhor com o ecrã inteiro
        # partilhado, onde há várias janelas e blocos de texto.
        result = subprocess.run(
            ["tesseract", src.name, "stdout", "-l", "por", "--psm", "3"],
            capture_output=True,
            timeout=60,
        )
        if result.returncode != 0:
            raise RuntimeError(result.stderr.decode(errors="ignore")[:200])
        return result.stdout.decode(errors="ignore")
    finally:
        try:
            os.remove(src.name)
        except OSError:
            pass


# O OCR troca letras por números (O→0, I→1, S→5, Z→2, B→8). Num PN só há dígitos,
# por isso essas trocas corrigem-se sem risco.
TROCAS_PN = str.maketrans("OoQDIlLi|SsZzB", "00001111155228")


def _pn(valor: str) -> str:
    """Deixa o PN como PT + dígitos, corrigindo as trocas habituais do OCR."""
    bruto = re.sub(r"\s+", "", valor or "")
    if not bruto.lower().startswith("pt"):
        return ""
    digitos = re.sub(r"\D", "", bruto[2:].translate(TROCAS_PN))
    return f"PT{digitos}" if len(digitos) >= 10 else ""


def _valor_depois_de(linhas, padrao) -> str:
    """Valor à frente do rótulo ou, se estiver vazio, a linha seguinte."""
    for i, linha in enumerate(linhas):
        achado = padrao.match(linha)
        if not achado:
            continue
        valor = (achado.group(2) or "").strip(" :.-")
        if valor:
            return valor
        if i + 1 < len(linhas) and not OUTROS_LABELS.match(linhas[i + 1]):
            return linhas[i + 1]
    return ""


def _numero(linhas) -> str:
    """Número de quem liga, só quando há um único candidato no ecrã."""
    achados = set()
    for linha in linhas:
        # O PN e os códigos postais têm dígitos parecidos: não contam como número.
        if PN.search(linha) or CODIGO_POSTAL.search(linha):
            continue
        for achado in TELEFONE.finditer(linha):
            achados.add("".join(parte for parte in achado.groups() if parte))
    # Com o ecrã inteiro à vista é fácil apanhar outro número: só se for inequívoco.
    return next(iter(achados)) if len(achados) == 1 else ""


def campos(texto: str) -> dict:
    """Separa nome, PN, morada e número do texto reconhecido, sem inventar valores."""
    linhas = [linha.strip() for linha in (texto or "").splitlines() if linha.strip()]
    pn = ""
    for linha in linhas:  # linha a linha: juntar tudo apanharia números da morada
        achado = PN.search(linha)
        if achado:
            pn = _pn(achado.group(0))
            if pn:
                break
    morada = _valor_depois_de(linhas, LABEL_MORADA)
    # A morada pode continuar na linha do código postal.
    if morada and not CODIGO_POSTAL.search(morada):
        for linha in linhas:
            if CODIGO_POSTAL.search(linha) and linha not in morada:
                morada = f"{morada}, {linha}"
                break
    return {
        "cliente_nome": _valor_depois_de(linhas, LABEL_NOME),
        "cliente_pn": pn,
        "cliente_morada": morada,
        "numero_contacto": _numero(linhas),
    }
