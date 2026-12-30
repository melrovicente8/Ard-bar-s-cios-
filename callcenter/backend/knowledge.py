"""Base de conhecimento de atendimento.

Lê `knowledge/atendimento.md` (secções `## título`) e devolve as secções mais
relevantes para uma pergunta ou para a transcrição de uma chamada.
"""
import re
from pathlib import Path

KB_PATH = Path(__file__).parent / "knowledge" / "atendimento.md"

_WORD = re.compile(r"[a-záàâãéêíóôõúüç0-9]+")


def _load() -> list:
    try:
        text = KB_PATH.read_text(encoding="utf-8")
    except OSError:
        return []
    sections = []
    for block in re.split(r"\n(?=## )", text):
        block = block.strip()
        if not block.startswith("## "):
            continue
        title, _, body = block[3:].partition("\n")
        sections.append({"titulo": title.strip(), "texto": body.strip()})
    return sections


SECTIONS = _load()


def tokens(text: str) -> set:
    """Palavras significativas do texto (para comparações)."""
    return {w for w in _WORD.findall((text or "").lower()) if len(w) > 2}


def titles() -> list:
    return [section["titulo"] for section in SECTIONS]


def search(query: str, limit: int = 3) -> list:
    words = tokens(query)
    if not words or not SECTIONS:
        return []
    scored = []
    for section in SECTIONS:
        score = len(words & tokens(f"{section['titulo']} {section['texto']}"))
        if score:
            scored.append((score, section))
    scored.sort(key=lambda item: -item[0])
    return [section for _, section in scored[:limit]]


def context(query: str, limit: int = 3, chars: int = 2200) -> str:
    """Texto das secções relevantes, para juntar ao prompt da IA."""
    hits = search(query, limit)
    if not hits:
        return ""
    return "\n\n".join(f"### {s['titulo']}\n{s['texto']}" for s in hits)[:chars]
