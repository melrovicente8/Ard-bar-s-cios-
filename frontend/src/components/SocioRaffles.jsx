import React, { useEffect, useState } from "react";
import api, { euro, formatApiErrorDetail, API } from "../lib/api";
import { toast } from "sonner";
import { Ticket, Trophy, VideoCamera, X } from "@phosphor-icons/react";

/**
 * 🎟️ Rifas & Sorteios — grelha em tempo real no portal do sócio.
 * Verde = livre · cinzento = vendido (com o nome/iniciais) · amarelo = meu.
 */
export default function SocioRaffles() {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState({}); // raffleId -> [numbers]
  const [payment, setPayment] = useState({}); // raffleId -> "account" | "points"
  const [busy, setBusy] = useState(false);
  const [videoId, setVideoId] = useState(null);

  const load = () => {
    api.get("/socio/raffles")
      .then(({ data: d }) => setData(d))
      .catch(() => setData({ open: [], history: [], points: 0 }));
  };

  useEffect(() => { load(); }, []);

  const toggle = (raffle, n) => {
    setPicked((prev) => {
      const cur = prev[raffle.id] || [];
      return { ...prev, [raffle.id]: cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n] };
    });
  };

  const buy = async (raffle) => {
    const numbers = picked[raffle.id] || [];
    if (!numbers.length) return toast.error("Escolhe pelo menos um número");
    setBusy(true);
    try {
      const method = payment[raffle.id] || "account";
      await api.post(`/socio/raffles/${raffle.id}/buy`, { numbers, payment: method });
      toast.success(
        method === "points"
          ? `Números comprados com ${numbers.length * raffle.points_price} pontos`
          : `Números comprados · ${euro(numbers.length * raffle.price)} na conta`
      );
      setPicked((prev) => ({ ...prev, [raffle.id]: [] }));
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;
  if (!(data.open || []).length && !(data.history || []).length) return null;

  return (
    <div className="md:col-span-3 bg-slate-950/60 border border-amber-500/30 rounded-xl p-5" data-testid="socio-raffles">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center gap-1.5">
          <Ticket size={12} weight="duotone" /> Rifas &amp; Sorteios
        </div>
        <span className="text-[10px] text-slate-500">{data.points} pontos disponíveis</span>
      </div>

      {(data.open || []).length === 0 && (
        <div className="text-[12px] text-slate-500 mt-2">Sem rifas abertas neste momento.</div>
      )}

      {(data.open || []).map((r) => {
        const chosen = picked[r.id] || [];
        const method = payment[r.id] || "account";
        const unit = method === "points" ? r.points_price : r.price;
        const numbers = Array.from({ length: r.total_numbers }, (_, i) => i + 1);
        const byNumber = new Map((r.numbers || []).map((n) => [Number(n.number), n]));
        return (
          <div key={r.id} className="mt-4 rounded-xl border border-slate-800 bg-slate-900/50 p-3" data-testid={`socio-raffle-${r.id}`}>
            <div className="flex items-start gap-3">
              {r.prize_image ? (
                <img src={r.prize_image} alt={r.prize || r.name} className="h-14 w-14 rounded-lg object-cover border border-slate-800 shrink-0" />
              ) : (
                <div className="h-14 w-14 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <Ticket size={22} weight="duotone" className="text-amber-400" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-outfit font-bold text-amber-200 truncate">{r.name}</div>
                <div className="text-[11px] text-slate-400 truncate">{r.prize || "Prémio a anunciar"}</div>
                <div className="text-[10px] text-slate-500">
                  {euro(r.price)}/nº{r.points_price > 0 ? ` ou ${r.points_price} pontos` : ""} ·{" "}
                  {r.available_count} livres de {r.total_numbers}
                </div>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(38px,1fr))] gap-1.5" data-testid={`socio-raffle-grid-${r.id}`}>
              {numbers.map((n) => {
                const sold = byNumber.get(n);
                const mine = sold?.mine;
                const on = chosen.includes(n);
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={!!sold}
                    data-testid={`socio-raffle-number-${r.id}-${n}`}
                    onClick={() => toggle(r, n)}
                    title={sold ? `${n} · Vendido${mine ? " (teu)" : ` a ${sold.display || "outro sócio"}`}` : `Escolher o número ${n}`}
                    className={`min-h-10 rounded-md border px-0.5 py-1 flex flex-col items-center justify-center leading-none ${
                      mine
                        ? "bg-amber-400 border-amber-300 text-slate-950"
                        : sold
                          ? "bg-slate-800/70 border-slate-800 text-slate-400"
                          : on
                            ? "bg-amber-400 border-amber-300 text-slate-950"
                            : "bg-emerald-500/10 border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20"
                    }`}
                  >
                    <span className="text-[13px] font-bold tabular-nums">{n}</span>
                    {sold && (
                      <span className="mt-0.5 text-[8px] font-medium truncate max-w-full opacity-80">
                        {mine ? "meu" : sold.display?.split(" ")[0]?.slice(0, 7) || "vendido"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {r.points_price > 0 && (
                <select
                  value={method}
                  onChange={(e) => setPayment((p) => ({ ...p, [r.id]: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[11px] text-white"
                  data-testid={`socio-raffle-payment-${r.id}`}
                >
                  <option value="account">Pagar na conta</option>
                  <option value="points">Pagar com pontos</option>
                </select>
              )}
              <span className="text-[11px] text-slate-400">
                {chosen.length} número(s) ·{" "}
                <strong className="text-amber-300">
                  {method === "points" ? `${chosen.length * r.points_price} pontos` : euro(chosen.length * unit)}
                </strong>
              </span>
              <button
                type="button"
                data-testid={`socio-raffle-buy-${r.id}`}
                disabled={busy || !chosen.length}
                onClick={() => buy(r)}
                className="ml-auto px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-[11px] font-bold"
              >
                Comprar números
              </button>
            </div>
          </div>
        );
      })}

      {(data.history || []).length > 0 && (
        <div className="mt-4" data-testid="socio-raffles-history">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center gap-1.5 mb-1">
            <Trophy size={11} weight="duotone" /> Sorteios anteriores
          </div>
          <div className="space-y-1.5">
            {(data.history || []).map((r) => (
              <div key={r.id} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-[11px]">
                <span className="min-w-0 flex-1 truncate">
                  <strong className="text-slate-200">{r.name}</strong>
                  {r.winner && (
                    <span className="text-emerald-300"> · nº {r.winner.number} ({r.winner.display})</span>
                  )}
                </span>
                {r.has_video && (
                  <button
                    type="button"
                    data-testid={`socio-raffle-video-${r.id}`}
                    onClick={() => setVideoId(videoId === r.id ? null : r.id)}
                    className="text-sky-300 hover:text-sky-200 font-bold flex items-center gap-1 shrink-0"
                  >
                    <VideoCamera size={12} weight="fill" /> Vídeo
                  </button>
                )}
              </div>
            ))}
          </div>
          {videoId && (
            <div className="mt-2 relative">
              <button
                type="button"
                onClick={() => setVideoId(null)}
                className="absolute right-2 top-2 z-10 p-1 rounded bg-slate-950/80 text-slate-300"
              >
                <X size={14} weight="bold" />
              </button>
              <video controls autoPlay src={`${API}/raffles/${videoId}/video`} className="w-full rounded-lg bg-black" data-testid="socio-raffle-video-player" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
