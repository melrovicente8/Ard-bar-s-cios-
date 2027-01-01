FROM python:3.12-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg curl tesseract-ocr tesseract-ocr-por \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Modelo de transcrição local (alternativa ao Gemini) já descarregado na imagem,
# para a API não ter de o ir buscar na primeira chamada. WHISPER_MODEL escolhe o
# tamanho (tiny, base, small, medium); sem ele usa-se "small".
ENV WHISPER_MODEL=small
ENV HF_HOME=/opt/whisper
RUN python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['WHISPER_MODEL'], device='cpu', compute_type='int8')"
