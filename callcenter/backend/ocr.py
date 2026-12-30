"""Leitura da imagem do separador partilhado (Nexus).

O browser não deixa a app ler o conteúdo de outro separador; a partilha só dá
vídeo e áudio. Por isso a app tira uma fotografia ao separador partilhado e lê o
texto dessa imagem com o tesseract (OCR), procurando o nome, o PN e a morada.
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


def ler(imagem: bytes) -> str:
    """Devolve o texto reconhecido na imagem (português + inglês)."""
    src = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    src.write(imagem)
    src.close()
    try:
        result = subprocess.run(
            ["tesseract", src.name, "stdout", "-l", "por", "--psm", "6"],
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


def campos(texto: str) -> dict:
    """Separa nome, PN e morada do texto reconhecido, sem inventar valores."""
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
    }
