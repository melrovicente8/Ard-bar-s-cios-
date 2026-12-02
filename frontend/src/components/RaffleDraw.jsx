import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { X, Trophy, VideoCamera, CircleNotch } from "@phosphor-icons/react";

/**
 * Ecrã de sorteio (ideal para a TV do balcão): animação tipo tômbola,
 * grava o vídeo do sorteio e guarda-o para os sócios verem.
 */
export default function RaffleDraw({ raffle, onClose, onDrawn }) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const [phase, setPhase] = useState("idle"); // idle | rolling | winner
  const [winner, setWinner] = useState(null);
  const [recording, setRecording] = useState(false);
  const [savingVideo, setSavingVideo] = useState(false);

  const soldNumbers = (raffle?.numbers || []).map((n) => Number(n.number)).filter(Boolean);

  const paint = (numberText, sub, highlight = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#020617");
    grad.addColorStop(0.5, "#0f172a");
    grad.addColorStop(1, "#1c1917");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(251,191,36,0.35)";
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.textAlign = "center";
    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 26px Outfit, system-ui, sans-serif";
    ctx.fillText("ARD NESPEREIRA · RIFA DIGITAL", w / 2, 62);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 18px system-ui, sans-serif";
    ctx.fillText(raffle?.name || "", w / 2, 94);

    ctx.fillStyle = highlight ? "#fde68a" : "#f8fafc";
    ctx.font = `800 ${numberText.length > 4 ? 120 : 168}px Outfit, system-ui, sans-serif`;
    ctx.fillText(numberText, w / 2, h / 2 + 40);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.fillText(sub || "", w / 2, h - 58);
    ctx.fillStyle = "#64748b";
    ctx.font = "400 16px system-ui, sans-serif";
    ctx.fillText(raffle?.prize ? `Prémio: ${raffle.prize}` : "", w / 2, h - 26);
  };

  useEffect(() => {
    paint("?", "A preparar o sorteio…");
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state === "recording") {
        try { recorderRef.current.stop(); } catch { /* ignore */ }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uploadVideo = (blob) => {
    setSavingVideo(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        await api.post(`/raffles/${raffle.id}/video`, { video_data: reader.result });
        toast.success("Vídeo do sorteio guardado para os sócios");
      } catch (e) {
        toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Não foi possível guardar o vídeo");
      } finally {
        setSavingVideo(false);
      }
    };
    reader.readAsDataURL(blob);
  };

  const start = async () => {
    if (phase !== "idle") return;
    if (!soldNumbers.length) return toast.error("Ainda não há números vendidos");
    setPhase("rolling");

    // 1. grava o ecrã do sorteio (se o browser permitir)
    try {
      const canvas = canvasRef.current;
      if (canvas && window.MediaRecorder && canvas.captureStream) {
        const stream = canvas.captureStream(24);
        const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(
          (m) => window.MediaRecorder.isTypeSupported?.(m)
        );
        const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 1_200_000 } : undefined);
        chunksRef.current = [];
        rec.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunksRef.current.push(ev.data); };
        rec.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: "video/webm" });
          if (blob.size > 0) uploadVideo(blob);
          setRecording(false);
        };
        rec.start();
        recorderRef.current = rec;
        setRecording(true);
      }
    } catch {
      // sem gravação — o sorteio continua normalmente
    }

    // 2. animação
    const startAt = performance.now();
    const spin = () => {
      const elapsed = performance.now() - startAt;
      const n = soldNumbers[Math.floor(Math.random() * soldNumbers.length)];
      paint(String(n).padStart(2, "0"), "A rodar…");
      if (elapsed < 4200) {
        rafRef.current = requestAnimationFrame(spin);
      } else {
        resolveWinner();
      }
    };
    rafRef.current = requestAnimationFrame(spin);
  };

  const resolveWinner = async () => {
    try {
      const { data } = await api.post(`/raffles/${raffle.id}/draw`);
      setWinner(data.winner);
      setPhase("winner");
      paint(String(data.winner?.number ?? "?"), `${data.winner?.display || ""} · PARABÉNS!`, true);
      onDrawn?.(data);
      // deixa o vencedor no ecrã antes de fechar a gravação
      setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === "recording") {
          try { recorderRef.current.stop(); } catch { /* ignore */ }
        }
      }, 1800);
    } catch (e) {
      setPhase("idle");
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/95 p-4" data-testid="raffle-draw-modal">
      <div className="w-full max-w-4xl">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-bold uppercase tracking-[0.25em] text-amber-400/80 flex items-center gap-2">
            <Trophy size={14} weight="duotone" /> Sorteio ao vivo
            {recording && (
              <span className="inline-flex items-center gap-1 text-rose-400 normal-case tracking-normal text-[11px]">
                <VideoCamera size={13} weight="fill" /> a gravar
              </span>
            )}
            {savingVideo && (
              <span className="inline-flex items-center gap-1 text-slate-400 normal-case tracking-normal text-[11px]">
                <CircleNotch size={13} className="animate-spin" /> a guardar vídeo
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-2 rounded bg-slate-800 text-slate-300"><X size={16} weight="bold" /></button>
        </div>

        <canvas ref={canvasRef} width={960} height={540} className="w-full rounded-2xl border border-amber-500/30 shadow-2xl" data-testid="raffle-draw-canvas" />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-slate-400">
            {phase === "idle" && `${soldNumbers.length} número(s) em jogo · o vídeo fica disponível para os sócios`}
            {phase === "rolling" && "A rodar os números vendidos…"}
            {phase === "winner" && winner && (
              <span className="text-emerald-300 font-bold">
                Vencedor: nº {winner.number} · {winner.display}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {phase === "idle" && (
              <button
                type="button"
                data-testid="raffle-draw-start"
                onClick={start}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
              >
                Sortear agora
              </button>
            )}
            {phase === "winner" && (
              <button
                type="button"
                data-testid="raffle-draw-close"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold"
              >
                Fechar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
