import { useCallback, useEffect, useRef, useState } from "react";

const SEGMENT_MS = 7000; // cada excerto enviado para transcrição
const INTENT_KEY = "cc_auscultador"; // quer o auscultador ligado, mesmo depois de recarregar

function lerIntencao() {
  try {
    return localStorage.getItem(INTENT_KEY) === "1";
  } catch {
    return false;
  }
}

function guardarIntencao(ligado) {
  try {
    if (ligado) localStorage.setItem(INTENT_KEY, "1");
    else localStorage.removeItem(INTENT_KEY);
  } catch {
    /* sem armazenamento: fica só a sessão */
  }
}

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
export function useCallAudio({ callIdRef, onTurn, onError, onChannelEnd, onCallGone }) {
  const [active, setActive] = useState({ agente: false, cliente: false });
  const [level, setLevel] = useState({ agente: 0, cliente: 0 });
  // O nível também fica fora do estado: o detector de voz lê-o a cada 100 ms
  // sem depender de um novo render.
  const levelRef = useRef({ agente: 0, cliente: 0 });
  // Auscultador que queremos ligado mas o navegador ainda não devolveu.
  const [aReligar, setAReligar] = useState({ cliente: false });
  // O que está partilhado: "browser" (separador), "window" ou "monitor" (ecrã).
  const [surface, setSurface] = useState(null);
  const loops = useRef({});
  const arrancar = useRef({}); // pedido de captura a decorrer
  const queria = useRef({}); // o canal estava ligado quando caiu
  const religar = useRef({}); // à espera do próximo clique para voltar a ligar

  const cancelarReligar = useCallback((kind) => {
    const handler = religar.current[kind];
    if (!handler) return;
    ["pointerdown", "mousedown", "keydown", "touchend"].forEach((evento) =>
      window.removeEventListener(evento, handler, true),
    );
    delete religar.current[kind];
    setAReligar((prev) => (prev[kind] ? { ...prev, [kind]: false } : prev));
  }, []);

  const startRef = useRef(null);

  // A partilha do separador pode terminar sozinha (o Chrome fecha a captura).
  // Para o auscultador ficar sempre à escuta, volta a ser pedida no próximo clique.
  const armarReligar = useCallback(
    (kind) => {
      cancelarReligar(kind);
      const handler = () => {
        cancelarReligar(kind);
        // No fim do gesto: se o clique foi no próprio botão do auscultador, é
        // ele que liga e este pedido já não faz nada — sem isto o botão ligava
        // e desligava de seguida.
        setTimeout(() => startRef.current?.(kind), 0);
      };
      religar.current[kind] = handler;
      ["pointerdown", "mousedown", "keydown", "touchend"].forEach((evento) =>
        window.addEventListener(evento, handler, true),
      );
      setAReligar((prev) => (prev[kind] ? prev : { ...prev, [kind]: true }));
    },
    [cancelarReligar],
  );

  const stopChannel = useCallback((kind) => {
    const loop = loops.current[kind];
    queria.current[kind] = false;
    cancelarReligar(kind);
    if (!loop) return;
    loop.active = false;
    clearTimeout(loop.timer);
    clearInterval(loop.meterTimer);
    if (loop.tap) {
      loop.tap.onaudioprocess = null;
      loop.tap.disconnect();
    }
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
    levelRef.current[kind] = 0;
    setLevel((prev) => ({ ...prev, [kind]: 0 }));
    if (kind === "cliente") setSurface(null);
  }, [cancelarReligar]);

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
          // A chamada já não existe: não vale a pena continuar a enviar excertos.
          if (res.status === 404) {
            onCallGone?.();
            return;
          }
          onError?.(data.detail || "Não foi possível transcrever o áudio.");
          return;
        }
        if (data.text) onTurn?.({ speaker: kind, text: data.text });
      } catch {
        onError?.("Falha de rede ao enviar o áudio para transcrição.");
      }
    },
    [callIdRef, onCallGone, onError, onTurn],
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

  // O medidor é também o detector de voz que arranca a chamada, por isso tem de
  // continuar a amostrar com a app noutro separador (o agente trabalha na Talkdesk
  // ou no Nexus). O `requestAnimationFrame` é parado nos separadores escondidos;
  // a amostragem vem do áudio, que continua a correr.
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
      const amostrar = () => {
        if (!loops.current[kind]?.active) return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i];
        const value = Math.min(1, sum / buffer.length / 90);
        levelRef.current[kind] = value;
        setLevel((prev) => (prev[kind] === value ? prev : { ...prev, [kind]: value }));
      };
      // Duas fontes para o mesmo medidor: o relógio de parede (o navegador
      // abranda-o em segundo plano, mas não o pára) e a amostragem no fio do
      // áudio, que se mantém certa com o separador escondido.
      loop.meterTimer = setInterval(amostrar, 100);
      try {
        const tap = ctx.createScriptProcessor(2048, 1, 1);
        const silencio = ctx.createGain();
        silencio.gain.value = 0; // o nó tem de chegar à saída, mas sem som
        analyser.connect(tap);
        tap.connect(silencio);
        silencio.connect(ctx.destination);
        loop.tap = tap;
        tap.onaudioprocess = () => {
          if (ctx.state === "suspended") ctx.resume().catch(() => {});
          amostrar();
        };
      } catch {
        /* sem amostragem no fio do áudio: fica o relógio de parede */
      }
      ctx.resume().catch(() => {});
    } catch {
      /* medidor é opcional */
    }
  }, []);

  const startChannel = useCallback(
    async (kind) => {
      if (loops.current[kind] || arrancar.current[kind]) return;
      arrancar.current[kind] = true;
      let capture;
      try {
        if (kind === "agente") {
          capture = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true },
          });
        } else {
          // Captura o mais estável que o navegador permite: `surfaceSwitching`
          // deixa trocar de separador sem terminar a partilha e o
          // CaptureController impede que o Chrome salte para o separador
          // partilhado (perder o foco faz cair a captura).
          const controller =
            typeof CaptureController !== "undefined" ? new CaptureController() : null;
          const opcoes = {
            video: true,
            audio: true,
            systemAudio: "include",
            surfaceSwitching: "include",
            selfBrowserSurface: "exclude",
            monitorTypeSurfaces: "include",
          };
          if (controller) opcoes.controller = controller;
          capture = await navigator.mediaDevices.getDisplayMedia(opcoes);
          try {
            controller?.setFocusBehavior?.("no-focus-change");
          } catch {
            /* nem todos os navegadores deixam escolher o comportamento do foco */
          }
          if (!capture.getAudioTracks().length) {
            capture.getTracks().forEach((t) => t.stop());
            throw new Error(
              "Não veio áudio. Ao partilhar, escolhe um separador e liga «Partilhar áudio do separador».",
            );
          }
        }
      } catch (err) {
        arrancar.current[kind] = false;
        queria.current[kind] = false;
        cancelarReligar(kind);
        // Cancelar o seletor não é um erro a repetir em cada clique: o aviso do
        // auscultador já diz para clicar em qualquer sítio.
        const recusou = err?.name === "NotAllowedError" || err?.name === "AbortError";
        if (!(kind === "cliente" && recusou)) {
          onError?.(
            err?.message || "Sem acesso ao áudio. Verifica as permissões do navegador.",
          );
        }
        // Já esteve ligado: o auscultador volta a ser pedido no clique seguinte,
        // mesmo que este pedido tenha sido cancelado ou recusado.
        if (kind === "cliente" && lerIntencao()) armarReligar("cliente");
        return;
      }
      arrancar.current[kind] = false;
      queria.current[kind] = true;
      cancelarReligar(kind);
      if (kind === "cliente") guardarIntencao(true);

      // O vídeo da partilha tem de ficar vivo: no Chrome, parar a pista de vídeo
      // termina a captura do separador e leva o áudio com ela. Gravamos e medimos
      // só as pistas de áudio, mas mantemos a captura original a correr.
      const stream = kind === "agente" ? capture : new MediaStream(capture.getAudioTracks());

      loops.current[kind] = { active: true, stream, capture };
      setActive((prev) => ({ ...prev, [kind]: true }));
      if (kind === "cliente") {
        // Um separador partilhado só dá o áudio desse separador; o ecrã/janela
        // dá o som do sistema (onde está a chamada da Talkdesk).
        setSurface(capture.getVideoTracks()[0]?.getSettings?.().displaySurface || null);
      }
      startMeter(kind, stream);
      runSegment(kind);

      // A captura pode acabar pela pista de áudio ou pela de vídeo (fechar o
      // separador partilhado): em qualquer dos casos o auscultador volta a ser
      // pedido no clique seguinte, sem ter de procurar o botão.
      const perdeu = () => {
        if (!loops.current[kind]?.active) return; // paragem pedida por nós
        const eraAuscultador = kind === "cliente" && queria.current[kind];
        stopChannel(kind);
        onChannelEnd?.(kind);
        if (eraAuscultador) {
          // Ficou à escuta: volta a pedir a partilha no próximo clique, sem ter
          // de procurar o botão.
          armarReligar("cliente");
          onError?.("O auscultador desligou-se. Clica em qualquer sítio para voltar a ligá-lo.");
          return;
        }
        onError?.("O auscultador desligou-se. Liga outra vez e escolhe o separador com áudio.");
      };
      stream.getAudioTracks()[0]?.addEventListener("ended", perdeu);
      if (kind === "cliente") {
        capture.getVideoTracks()[0]?.addEventListener("ended", perdeu);
      }
    },
    [armarReligar, cancelarReligar, onChannelEnd, onError, runSegment, startMeter, stopChannel],
  );

  useEffect(() => {
    startRef.current = startChannel;
  }, [startChannel]);

  // Se a página recarregar, a partilha cai com o documento. Ficamos com o
  // pedido em fila: o primeiro clique em qualquer sítio volta a pedir o
  // separador, sem ter de procurar o botão do auscultador.
  useEffect(() => {
    if (!lerIntencao()) return;
    queria.current.cliente = true;
    armarReligar("cliente");
  }, [armarReligar]);

  // Desligar de propósito esquece o pedido; uma queda não.
  const stopAuscultador = useCallback(() => {
    guardarIntencao(false);
    stopChannel("cliente");
  }, [stopChannel]);

  // Captura original (com vídeo) — usada para ler a imagem do separador partilhado.
  const getCapture = useCallback((kind) => loops.current[kind]?.capture || null, []);

  return {
    active,
    level,
    levelRef,
    aReligar,
    surface,
    startChannel,
    stopChannel,
    stopAuscultador,
    stopAll,
    getCapture,
  };
}
