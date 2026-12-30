import { useCallback, useEffect, useRef, useState } from "react";

const SEGMENT_MS = 7000; // cada excerto enviado para transcrição

function pickMime() {
  const options = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

function extensionFor(type = "") {
  if (type.includes("ogg")) return ".ogg";
  if (type.includes("mp4")) return ".mp4";
  return ".webm";
}

/**
 * Capta dois canais de áudio em separado:
 *  - "agente": microfone do operador
 *  - "cliente": áudio do auscultador / separador partilhado
 * Envia excertos periódicos para /api/transcribe e devolve o texto transcrito.
 */
export function useCallAudio({ callIdRef, onTurn, onError, onChannelEnd }) {
  const [active, setActive] = useState({ agente: false, cliente: false });
  const [level, setLevel] = useState({ agente: 0, cliente: 0 });
  const loops = useRef({});

  const stopChannel = useCallback((kind) => {
    const loop = loops.current[kind];
    if (!loop) return;
    loop.active = false;
    clearTimeout(loop.timer);
    cancelAnimationFrame(loop.raf);
    try {
      if (loop.recorder && loop.recorder.state !== "inactive") loop.recorder.stop();
    } catch {
      /* ignore */
    }
    loop.capture?.getTracks().forEach((track) => track.stop());
    loop.stream?.getTracks().forEach((track) => track.stop());
    loop.ctx?.close().catch(() => {});
    delete loops.current[kind];
    setActive((prev) => ({ ...prev, [kind]: false }));
    setLevel((prev) => ({ ...prev, [kind]: 0 }));
  }, []);

  const stopAll = useCallback(() => {
    stopChannel("agente");
    stopChannel("cliente");
  }, [stopChannel]);

  useEffect(() => stopAll, [stopAll]);

  const upload = useCallback(
    async (kind, blob) => {
      // À escuta, sem chamada aberta, não vale a pena transcrever (nem gastar IA).
      if (!callIdRef.current) return;
      const form = new FormData();
      form.append("audio", blob, `excerto${extensionFor(blob.type)}`);
      if (callIdRef.current) form.append("call_id", callIdRef.current);
      form.append("speaker", kind);
      try {
        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          onError?.(data.detail || "Não foi possível transcrever o áudio.");
          return;
        }
        if (data.text) onTurn?.({ speaker: kind, text: data.text });
      } catch {
        onError?.("Falha de rede ao enviar o áudio para transcrição.");
      }
    },
    [callIdRef, onError, onTurn],
  );

  const runSegment = useCallback(
    (kind) => {
      const loop = loops.current[kind];
      if (!loop?.active) return;
      const mime = pickMime();
      let recorder;
      try {
        recorder = new MediaRecorder(loop.stream, mime ? { mimeType: mime } : undefined);
      } catch {
        onError?.("Este navegador não consegue gravar áudio.");
        stopChannel(kind);
        return;
      }
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        if (loop.active) runSegment(kind); // arranca já o próximo excerto
        if (blob.size > 2000) upload(kind, blob);
      };
      loop.recorder = recorder;
      recorder.start();
      loop.timer = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, SEGMENT_MS);
    },
    [onError, stopChannel, upload],
  );

  const startMeter = useCallback((kind, stream) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const loop = loops.current[kind];
      loop.ctx = ctx;
      const tick = () => {
        if (!loops.current[kind]?.active) return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i];
        const value = Math.min(1, sum / buffer.length / 90);
        setLevel((prev) => (prev[kind] === value ? prev : { ...prev, [kind]: value }));
        loops.current[kind].raf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* medidor é opcional */
    }
  }, []);

  const startChannel = useCallback(
    async (kind) => {
      if (loops.current[kind]) return;
      let capture;
      try {
        if (kind === "agente") {
          capture = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
        } else {
          capture = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          if (!capture.getAudioTracks().length) {
            capture.getTracks().forEach((t) => t.stop());
            throw new Error(
              "Não veio áudio. Ao partilhar, escolhe um separador e liga «Partilhar áudio do separador».",
            );
          }
        }
      } catch (err) {
        onError?.(
          err?.message || "Sem acesso ao áudio. Verifica as permissões do navegador.",
        );
        return;
      }

      // O vídeo da partilha tem de ficar vivo: no Chrome, parar a pista de vídeo
      // termina a captura do separador e leva o áudio com ela. Gravamos e medimos
      // só as pistas de áudio, mas mantemos a captura original a correr.
      const stream = kind === "agente" ? capture : new MediaStream(capture.getAudioTracks());

      loops.current[kind] = { active: true, stream, capture };
      setActive((prev) => ({ ...prev, [kind]: true }));
      startMeter(kind, stream);
      runSegment(kind);

      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        if (!loops.current[kind]?.active) return; // paragem pedida por nós
        stopChannel(kind);
        onChannelEnd?.(kind);
        onError?.("O auscultador desligou-se. Liga outra vez e escolhe o separador com áudio.");
      });
    },
    [onChannelEnd, onError, runSegment, startMeter, stopChannel],
  );

  // Captura original (com vídeo) — usada para ler a imagem do separador partilhado.
  const getCapture = useCallback((kind) => loops.current[kind]?.capture || null, []);

  return { active, level, startChannel, stopChannel, stopAll, getCapture };
}
