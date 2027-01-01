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

# Rótulos usados na página do cliente no Nexus. Os mais longos vêm primeiro para
# «nome do cliente» não ficar como rótulo «nome» e valor «do cliente».
LABEL_NOME = re.compile(
    r"^(nome do cliente|nome completo|nome|titular do contrato|titular|cliente)"
    r"\s*[:\-–]?\s*(.*)$",
    re.I,
)
LABEL_MORADA = re.compile(
    r"^(morada de entrega|morada|endere[cç]o|local de entrega|local de consumo)"
    r"\s*[:\-–]?\s*(.*)$",
    re.I,
)
# Pedaços do próprio rótulo e siglas ("TT", "PN") não são dados.
PEDACO_DO_ROTULO = re.compile(r"^(do|da|de)\b", re.I)
# O PN está visível no Nexus; o NIF é que aparece mascarado. O OCR troca dígitos
# por letras parecidas e às vezes separa o «PT», por isso aceitam-se letras,
# espaços e pontos e depois só se guardam os dígitos (ver `_pn`).
PN = re.compile(r"\bP\s*[.·]?\s*[T7]\s*[.·]?\s*[0-9A-Za-z|.\s]{10,40}", re.I)
# Campo «PN» / «Número P. N.» / «CPE» no Nexus: o valor pode vir sem o «PT».
# «Número P. N.» é o mesmo PN que deve preencher o campo «PN» do cliente.
LABEL_PN = re.compile(
    r"^(pn|p\.?\s*n\.?|n[uú]mero\s+(?:p\.?\s*n\.?|pn)|cpe|"
    r"ponto de entrega|c[oó]digo do ponto de entrega|ponto de liga[cç][aã]o)"
    r"\s*[:\-–]?\s*(.*)$",
    re.I,
)
# Valores mascarados («123******», «••••») nunca são dados a guardar.
MASCARADO = re.compile(r"[*•]{2,}|\bx{3,}\b", re.I)
CODIGO_POSTAL = re.compile(r"\b\d{4}-\d{3}\b")
LABEL_NIF = re.compile(r"\b(nif|nipc|contribuinte)\b", re.I)
# Rótulos com que a Talkdesk (e o Nexus) identificam o telefone de quem liga.
LABEL_TELEFONE = re.compile(
    r"\b(contacto|telefone|tel\.?|telem[oó]vel|n[uú]mero|caller|from|phone|mobile)\b",
    re.I,
)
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
# ID que a Talkdesk dá à chamada: aparece junto ao rótulo «Call ID»,
# «ID da chamada» ou «Interaction ID», na mesma linha ou na seguinte.
LABEL_ID = re.compile(
    r"\b(call\s*id|interaction\s*id|id\s+da\s+chamada|id\s+da\s+intera[cç][aã]o|"
    r"id\s+da\s+chamada\s+talkdesk|talkdesk\s*id)\b\s*[:#\-–]?\s*([A-Za-z0-9\-]{6,40})",
    re.I,
)
SO_ID = re.compile(
    r"^(call\s*id|interaction\s*id|id\s+da\s+chamada|id\s+da\s+intera[cç][aã]o)"
    r"\s*[:#\-–]?$",
    re.I,
)


# O agente costuma escrever o nome do cliente no bloco de notas, sem rótulo. Um
# nome é uma linha de 2 a 5 palavras começadas por maiúscula; os menus do ecrã
# também têm palavras assim, por isso as palavras do sistema ficam de fora.
PALAVRAS_DO_ECRA = {
    "nexus", "edp", "eredes", "e", "redes", "talkdesk", "cliente", "clientes",
    "nome", "morada", "endereco", "endereço", "contrato", "titular", "contacto",
    "contactos", "telefone", "numero", "número", "dados", "conta", "detalhe",
    "detalhes", "area", "área", "resumo", "historico", "histórico", "chamada",
    "chamadas", "agente", "utilizador", "sessao", "sessão", "sair", "inicio",
    "início", "pagina", "página", "pesquisar", "guardar", "cancelar", "fechar",
    "sim", "nao", "não", "novo", "nova", "notas", "bloco", "p15", "cpe", "pn",
    "nif", "nipc", "portugal", "ponto", "entrega", "consumo", "ligacao", "ligação",
    "perfil", "menu", "leitura", "leituras", "fatura", "faturas", "pagamento",
    "pagamentos", "documento", "documentos", "gestao", "gestão", "opcoes",
    "opções", "ajuda", "suporte", "pesquisa", "resultado", "resultados", "ficha",
    "registo", "home", "geral", "principal", "contratante", "instalacao",
    "instalação", "fornecimento", "bem", "vindo", "bem-vindo", "ola", "olá",
    "bom", "dia", "tarde", "noite",
}
NOME_ESCRITO = re.compile(r"^[A-ZÀ-Ú][\wÀ-ú'’-]*(?:\s+[A-ZÀ-Ú][\wÀ-ú'’-]*){1,4}$")


def _nome_sem_rotulo(linhas) -> str:
    """Nome escrito à mão (bloco de notas), sem rótulo «Nome» à frente."""
    for linha in linhas:
        valor = linha.strip(" -•*")
        if not (5 <= len(valor) <= 60) or not NOME_ESCRITO.match(valor):
            continue
        if any(caractere.isdigit() for caractere in valor):
            continue
        palavras = [palavra.strip("'-").lower() for palavra in valor.split()]
        if any(palavra in PALAVRAS_DO_ECRA for palavra in palavras):
            continue
        if any(padrao.match(valor) for padrao in (LABEL_NOME, LABEL_MORADA, LABEL_PN)):
            continue
        return valor
    return ""


def _nif_valido(numero: str) -> bool:
    """NIF português (9 dígitos com dígito de controlo) não é número de telefone."""
    if len(numero) != 9 or numero[0] not in "1235689":
        return False
    total = sum(int(digito) * (9 - i) for i, digito in enumerate(numero[:8]))
    resto = total % 11
    controlo = 0 if resto < 2 else 11 - resto
    return controlo == int(numero[8])


def _id_util(valor: str) -> bool:
    """Um ID de chamada tem letras e dígitos (ou só dígitos) e não é uma palavra."""
    valor = (valor or "").strip()
    if len(valor) < 6 or not re.fullmatch(r"[A-Za-z0-9\-]+", valor):
        return False
    return len(re.sub(r"\D", "", valor)) >= 3


# Um ecrã inteiro a 4K tem milhões de píxeis: o tesseract levava mais de um minuto
# e o pedido acabava em erro (sem número nem ID). Lê-se uma cópia mais pequena.
MAX_LARGURA = 2200
TEMPO_OCR = 30


# O Nexus/EDP Contact marca os dados do cliente com fundo amarelo (sobre branco) e,
# noutra vista, o bloco «P15-» tem fundo cinzento/azul claro. Ler cada um desses
# blocos à parte dá muito melhor texto do que ler o ecrã inteiro, onde há várias
# janelas: um campo amarelo isolado tem poucas linhas e o tesseract acerta mais.
LARGURA_CORES = 480  # largura usada só para procurar as cores (rápido e chega)
AREA_BLOCO = 300  # px² de um bloco marcado, na imagem de deteção
MAX_BLOCOS = 6


def _marcado(r: int, g: int, b: int) -> bool:
    """Píxel de um bloco de dados: amarelo do Nexus ou cinzento/azul claro do «P15-»."""
    # Amarelo do Nexus/EDP Contact: o branco da página não tem diferença entre R e B.
    amarelo = r >= 170 and g >= 160 and b <= 215 and r - b >= 40 and g - b >= 30
    azul = b >= 160 and b - r >= 8 and r >= 130
    return amarelo or azul


def _blocos(origem: str) -> list:
    """Zonas marcadas a cor, como frações da imagem para o `crop` do ffmpeg."""
    try:
        resultado = subprocess.run(
            [
                "ffmpeg", "-v", "error", "-i", origem,
                "-vf", f"scale={LARGURA_CORES}:-1", "-f", "rawvideo",
                "-pix_fmt", "rgb24", "-",
            ],
            capture_output=True,
            timeout=20,
        )
        cru = resultado.stdout
    except (subprocess.SubprocessError, OSError):
        return []
    largura = LARGURA_CORES
    if not cru or len(cru) < largura * 3 * 10:
        return []
    altura = len(cru) // (largura * 3)

    # Faixas horizontais: uma linha com poucos píxeis marcados não é um bloco.
    faixas = []
    atual = None
    for y in range(altura):
        base = y * largura * 3
        colunas = [
            x for x in range(largura) if _marcado(cru[base + x * 3], cru[base + x * 3 + 1], cru[base + x * 3 + 2])
        ]
        if len(colunas) < 6:
            continue
        if atual and y - atual[1] <= 2:
            atual[1] = y
            atual[2] = min(atual[2], colunas[0])
            atual[3] = max(atual[3], colunas[-1])
            atual[4] += len(colunas)
        else:
            if atual:
                faixas.append(atual)
            atual = [y, y, colunas[0], colunas[-1], len(colunas)]
    if atual:
        faixas.append(atual)

    validas = [
        faixa
        for faixa in faixas
        if faixa[1] - faixa[0] >= 6 and faixa[3] - faixa[2] >= 30 and faixa[4] >= AREA_BLOCO
    ]
    validas.sort(key=lambda faixa: -faixa[4])
    validas = sorted(validas[:MAX_BLOCOS], key=lambda faixa: faixa[0])

    blocos = []
    for y0, y1, x0, x1, _ in validas:
        margem_x = max(4, (x1 - x0) // 12)
        margem_y = max(2, (y1 - y0) // 3)
        esquerda = max(0, x0 - margem_x)
        topo = max(0, y0 - margem_y)
        blocos.append(
            (
                esquerda / largura,
                topo / altura,
                (min(largura, x1 + margem_x + 1) - esquerda) / largura,
                (min(altura, y1 + margem_y + 1) - topo) / altura,
            )
        )
    return blocos


def _reduzir(origem: str) -> str:
    """Cópia reduzida e a cinzento da imagem, para o OCR ser rápido."""
    destino = f"{origem}.ocr.png"
    try:
        subprocess.run(
            [
                "ffmpeg", "-y", "-v", "error", "-i", origem,
                "-vf", f"scale='min({MAX_LARGURA},iw)':-1,format=gray", destino,
            ],
            capture_output=True,
            timeout=20,
        )
        if os.path.getsize(destino) > 0:
            return destino
    except (subprocess.SubprocessError, OSError):
        pass
    return origem


def _ocr(caminho: str, psm: int = 3) -> str:
    """Texto de um ficheiro de imagem. `--oem 1` usa só o motor LSTM (mais rápido)."""
    result = subprocess.run(
        ["tesseract", caminho, "stdout", "-l", "por", "--psm", str(psm), "--oem", "1"],
        capture_output=True,
        timeout=TEMPO_OCR,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.decode(errors="ignore")[:200])
    return result.stdout.decode(errors="ignore")


def _ler_bloco(origem: str, bloco) -> str:
    """Lê um bloco marcado a cor, ampliado: um campo do Nexus/EDP Contact de perto."""
    esquerda, topo, largura, altura = bloco
    destino = f"{origem}.bloco.png"
    filtro = (
        f"crop=iw*{largura:.4f}:ih*{altura:.4f}:iw*{esquerda:.4f}:ih*{topo:.4f},"
        f"scale='min(1600,iw*3)':-1,format=gray"
    )
    try:
        subprocess.run(
            ["ffmpeg", "-y", "-v", "error", "-i", origem, "-vf", filtro, destino],
            capture_output=True,
            timeout=20,
        )
        if not os.path.getsize(destino):
            return ""
        # `--psm 6` (bloco único) é o certo para um campo isolado.
        return _ocr(destino, 6)
    except (subprocess.SubprocessError, OSError):
        return ""
    finally:
        try:
            os.remove(destino)
        except OSError:
            pass


def ler(imagem: bytes) -> str:
    """Devolve o texto reconhecido na imagem (português + inglês).

    O ecrã inteiro é lido como sempre e, à frente, cada bloco marcado a cor
    (amarelo do Nexus/EDP Contact, cinzento/azul do «P15-») é lido de perto, para
    o nome, o PN e a morada saírem certos mesmo com outras janelas à vista.
    """
    src = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    src.write(imagem)
    src.close()
    caminho = _reduzir(src.name)
    try:
        textos = []
        for bloco in _blocos(src.name):
            texto = _ler_bloco(src.name, bloco)
            if texto.strip():
                textos.append(texto)
        # `--psm 3` (automático) é o que se porta melhor com o ecrã inteiro
        # partilhado, onde há várias janelas e blocos de texto.
        textos.append(_ocr(caminho))
        return "\n".join(textos)
    finally:
        for ficheiro in {src.name, caminho}:
            try:
                os.remove(ficheiro)
            except OSError:
                pass


# O OCR troca letras por números (O→0, I→1, S→5, Z→2, B→8). Num PN só há dígitos,
# por isso essas trocas corrigem-se sem risco.
TROCAS_PN = str.maketrans("OoQDIlLi|SsZzB", "00001111155228")


def _pn(valor: str) -> str:
    """Deixa o PN como PT + dígitos, corrigindo as trocas habituais do OCR."""
    bruto = re.sub(r"[\s.·|]+", "", valor or "")
    if not re.match(r"^[Pp][T7t]", bruto):
        return ""
    digitos = re.sub(r"\D", "", bruto[2:].translate(TROCAS_PN))
    return f"PT{digitos}" if len(digitos) >= 10 else ""


def pn_valido(valor: str) -> str:
    """PN normalizado (PT + dígitos) ou '' se o valor não for um PN.

    O NIF do Nexus aparece mascarado (com asteriscos) e não pode passar por PN.
    """
    valor = (valor or "").strip()
    if not valor or MASCARADO.search(valor):
        return ""
    achado = PN.search(valor)
    if achado:
        return _pn(achado.group(0))
    return ""


def _pn_rotulado(linhas) -> str:
    """PN lido do campo «PN»/«CPE» do Nexus, mesmo que venha sem o prefixo PT."""
    for i, linha in enumerate(linhas):
        achado = LABEL_PN.match(linha)
        if not achado:
            continue
        valores = [achado.group(2) or ""]
        if i + 1 < len(linhas) and not OUTROS_LABELS.match(linhas[i + 1]):
            valores.append(linhas[i + 1])
        for valor in valores:
            valor = valor.strip(" :.-")
            if not valor or MASCARADO.search(valor):
                continue
            pn = pn_valido(valor)
            if pn:
                return pn
            # O campo mostra o código sem «PT» (só dígitos): o rótulo garante o resto.
            digitos = re.sub(r"\D", "", valor.translate(TROCAS_PN))
            if 14 <= len(digitos) <= 24 and len(valor) <= 30:
                return f"PT{digitos}"
    return ""


def _util(valor: str) -> bool:
    """Parece mesmo um dado e não um pedaço do rótulo nem uma sigla."""
    if not valor:
        return False
    if PEDACO_DO_ROTULO.match(valor):
        return False
    if len(valor) <= 3 and valor.isupper():  # «TT», «PN», «NIF»
        return False
    if MASCARADO.search(valor):  # NIF mascarado não é nome nem morada
        return False
    return True


def _valor_depois_de(linhas, padrao) -> str:
    """Valor à frente do rótulo ou, se estiver vazio, a linha seguinte."""
    for i, linha in enumerate(linhas):
        achado = padrao.match(linha)
        if not achado:
            continue
        valor = (achado.group(2) or "").strip(" :.-")
        if _util(valor):
            return valor
        if (
            i + 1 < len(linhas)
            and not OUTROS_LABELS.match(linhas[i + 1])
            and _util(linhas[i + 1])
        ):
            return linhas[i + 1]
    return ""


def _numero(linhas) -> str:
    """Número de quem liga, distinguindo-o dos NIF e de outros números do ecrã."""
    pontos = {}
    for i, linha in enumerate(linhas):
        # O PN, os códigos postais e o NIF têm dígitos parecidos: não contam.
        # O NIF aparece mascarado (asteriscos) e também não é telefone.
        if (
            PN.search(linha)
            or CODIGO_POSTAL.search(linha)
            or LABEL_NIF.search(linha)
            or MASCARADO.search(linha)
        ):
            continue
        # O número de quem liga aparece junto ao rótulo «Contacto», «Telefone»,
        # «Caller» ou «From» (na mesma linha ou na de cima).
        rotulado = bool(LABEL_TELEFONE.search(linha)) or (
            i > 0 and bool(LABEL_TELEFONE.search(linhas[i - 1]))
        )
        for achado in TELEFONE.finditer(linha):
            numero = "".join(parte for parte in achado.groups() if parte)
            # Um NIF válido (9 dígitos com dígito de controlo) não é telefone.
            if _nif_valido(numero):
                continue
            # Um telefone aparece com indicativo ou separadores; um NIF aparece
            # como um bloco de 9 dígitos. Repetir-se no ecrã também conta.
            pontos[numero] = pontos.get(numero, 0) + (
                2 if rotulado or re.search(r"[^\d]", achado.group(0)) else 1
            )
    ordenado = sorted(pontos.items(), key=lambda par: -par[1])
    if not ordenado:
        return ""
    # Com o ecrã inteiro à vista aparecem vários números: fica o inequívoco.
    if ordenado[0][1] >= 2 and (len(ordenado) == 1 or ordenado[0][1] > ordenado[1][1]):
        return ordenado[0][0]
    # Só há um número no ecrã: é o de quem liga, mesmo que a Talkdesk o mostre
    # de seguida e sem indicativo («912345678»).
    if len(ordenado) == 1 and ordenado[0][0].startswith("9"):
        return ordenado[0][0]
    return ""


def _id_chamada(linhas) -> str:
    """ID que a Talkdesk deu a esta chamada (junto ao rótulo «Call ID»)."""
    for i, linha in enumerate(linhas):
        achado = LABEL_ID.search(linha)
        if achado and _id_util(achado.group(2)):
            return achado.group(2).strip(" :.-")
        # Rótulo sozinho na linha: o ID fica na linha seguinte.
        if SO_ID.match(linha.strip()) and i + 1 < len(linhas) and _id_util(linhas[i + 1]):
            return linhas[i + 1].strip()
    return ""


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
    # O PN está visível no Nexus, mas o OCR pode perder o «PT»: o campo «PN»/«CPE»
    # identifica-o na mesma.
    if not pn:
        pn = _pn_rotulado(linhas)
    morada = _valor_depois_de(linhas, LABEL_MORADA)
    # A morada pode continuar na linha do código postal.
    if morada and not CODIGO_POSTAL.search(morada):
        for linha in linhas:
            if CODIGO_POSTAL.search(linha) and linha not in morada:
                morada = f"{morada}, {linha}"
                break
    nome = _valor_depois_de(linhas, LABEL_NOME)
    # Sem rótulo no ecrã, o nome está escrito à mão no bloco de notas do agente.
    if not nome:
        nome = _nome_sem_rotulo(linhas)
    return {
        "cliente_nome": nome,
        "cliente_pn": pn,
        "cliente_morada": morada,
        "numero_contacto": _numero(linhas),
        "talkdesk_call_id": _id_chamada(linhas),
    }
