"""Transcrição local com faster-whisper.

Serve de alternativa quando o Gemini não transcreve (quota esgotada, rede ou sem
chave). O modelo corre na própria máquina da API, sem depender da nuvem. É
carregado na primeira utilização e fica em memória.
"""
import asyncio
import io
import logging
import os
import threading
import wave

log = logging.getLogger("transcriber")

WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "small")
WHISPER_THREADS = int(os.environ.get("WHISPER_THREADS", "4"))
# Contexto para o modelo escrever em português de Portugal e com os termos da casa.
INITIAL_PROMPT = (
    "Chamada de apoio ao cliente em português de Portugal: encomenda, ponto de entrega, "
    "titular do contrato, reagendamento, PIFE, POPR."
)

_model = None
_model_lock = threading.Lock()


def disponivel() -> bool:
    """O motor local só existe se o faster-whisper estiver instalado."""
    try:
        import faster_whisper  # noqa: F401
    except Exception as exc:  # pragma: no cover - depende da imagem
        log.warning("faster-whisper indisponível: %s", exc)
        return False
    return True


def _load():
    global _model
    with _model_lock:
        if _model is None:
            from faster_whisper import WhisperModel

            log.info("A carregar o modelo local de transcrição (%s)…", WHISPER_MODEL)
            _model = WhisperModel(
                WHISPER_MODEL,
                device="cpu",
                compute_type="int8",
                cpu_threads=WHISPER_THREADS,
            )
            log.info("Modelo local de transcrição pronto.")
        return _model


def preparar() -> None:
    """Carrega o modelo em segundo plano para o primeiro excerto não esperar."""
    if disponivel():
        threading.Thread(target=_load, daemon=True).start()


def _pcm(wav: bytes):
    """WAV 16 kHz mono (o que o `to_wav` produz) → amostras float32."""
    import numpy as np

    with wave.open(io.BytesIO(wav), "rb") as fh:
        frames = fh.readframes(fh.getnframes())
        bits = fh.getsampwidth()
    if bits != 2:
        raise ValueError("WAV não está em 16 bits.")
    return np.frombuffer(frames, dtype=np.int16).astype("float32") / 32768.0


def _run(wav: bytes) -> str:
    model = _load()
    segments, _info = model.transcribe(
        _pcm(wav),
        language="pt",
        initial_prompt=INITIAL_PROMPT,
        beam_size=1,
        vad_filter=True,
        condition_on_previous_text=False,
    )
    partes = []
    for segment in segments:
        texto = (segment.text or "").strip()
        # Excertos sem fala geram alucinações ("Obrigado.") — descartam-se.
        if texto and segment.no_speech_prob < 0.6:
            partes.append(texto)
    return " ".join(partes).strip()


async def transcrever(wav: bytes) -> str:
    return await asyncio.to_thread(_run, wav)
