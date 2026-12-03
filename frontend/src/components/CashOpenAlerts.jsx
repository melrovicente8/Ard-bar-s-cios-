/** Alertas de diferença na abertura de caixa — com a análise dos movimentos do dia. */
import React, { useEffect, useState } from "react";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import { WarningCircle, CheckCircle } from "@phosphor-icons/react";
import { toast } from "sonner";

const KIND_LABEL = {
  bank_deposit: "Depósito no banco",
  credit_refund: "Devolução de crédito",
  expense_cash: "Despesa em caixa",
  cash_reset: "Acerto de caixa",
  transfer_bank_cash: "Banco → Caixa",
  deposit_in: "Depósito de valores",
};

export default function CashOpenAlerts({ canAck = false }) {
  const [alerts, setAlerts] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.get("/cash-alerts").then(({ data }) => setAlerts(data || [])).catch(() => setAlerts([]));

  useEffect(() => { load(); }, []);

  const ack = async (id) => {
    setBusy(true);
    try {
      await api.post(`/cash-alerts/${id}/ack`);
      toast.success("Alerta marcado como visto");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  if (!alerts.length) return null;
  const pending = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="bg-rose-500/5 border border-rose-500/30 rounded-xl p-6" data-testid="banco-cash-alerts">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <WarningCircle size={20} weight="duotone" className="text-rose-400" />
          <h3 className="font-outfit text-lg font-semibold">Alertas de abertura de caixa</h3>
        </div>
        <span className="text-xs text-slate-400">{pending} por ver · {alerts.length} no total</span>
      </div>

      <div className="mt-4 space-y-3">
        {alerts.map((a) => {
          const side = a.difference > 0 ? "a mais" : "a menos";
          const movements = a.breakdown?.recent_movements || [];
          return (
            <div
              key={a.id}
              data-testid={`cash-alert-${a.id}`}
              className={`rounded-lg border p-4 ${a.acknowledged ? "border-slate-800 bg-slate-900/30" : "border-rose-500/30 bg-slate-900/50"}`}
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-sm font-bold text-rose-300">
                    {euro(Math.abs(a.difference))} {side} na gaveta
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {new Date(a.created_at).toLocaleString("pt-PT")} · aberto por {a.user_email || "—"}
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-400">
                  <div>Declarado <strong className="text-slate-200">{euro(a.declared)}</strong></div>
                  <div>App tinha <strong className="text-slate-200">{euro(a.expected)}</strong></div>
                </div>
              </div>

              <ul className="mt-2 space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                {(a.analysis || []).map((line, i) => <li key={i}>{line}</li>)}
              </ul>

              {movements.length > 0 && (
                <div className="mt-2 text-[11px] text-slate-400" data-testid={`cash-alert-movements-${a.id}`}>
                  <span className="font-bold uppercase tracking-[0.15em] text-[9px] text-slate-500">Movimentos de hoje</span>
                  <div className="mt-1 space-y-0.5">
                    {movements.slice(0, 6).map((m, i) => (
                      <div key={i} className="flex justify-between gap-3">
                        <span className="truncate">
                          {new Date(m.created_at).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}
                          {" · "}
                          {KIND_LABEL[m.kind] || m.kind}
                          {m.note ? ` · ${m.note}` : ""}
                        </span>
                        <span className="shrink-0 tabular-nums">{euro(m.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center justify-between gap-2">
                {a.acknowledged ? (
                  <span className="text-[11px] text-emerald-300 flex items-center gap-1">
                    <CheckCircle size={13} weight="fill" /> Visto{a.acknowledged_by ? ` por ${a.acknowledged_by}` : ""}
                  </span>
                ) : (
                  <span className="text-[11px] text-rose-300">Por analisar pela administração</span>
                )}
                {canAck && !a.acknowledged && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => ack(a.id)}
                    data-testid={`cash-alert-ack-${a.id}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold disabled:opacity-50"
                  >
                    Marcar como visto
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
