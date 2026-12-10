import React, { useEffect, useMemo, useState } from "react";
import {
  Flask,
  Play,
  Stop,
  FastForward,
  Broom,
  CheckCircle,
  XCircle,
  Warning,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import api, { euro, formatApiErrorDetail } from "../lib/api";

/** Data dd/mm/aaaa → aaaa-mm-dd (o backend guarda sempre ISO). */
const brToIso = (value) => {
  const m = String(value || "").trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
};

const isoToBr = (value) => {
  const m = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

const maskDate = (value) => {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  return parts.join("/");
};

const endOfYear = () => {
  const now = new Date();
  return `31/12/${now.getFullYear()}`;
};

/**
 * Modo Piloto (admin): gera sozinho, dia a dia até ao fim do ano, pedidos pela app,
 * vendas ao balcão e pagamentos de vários tipos, e analisa os erros antes de a app
 * passar a produção.
 */
export default function Piloto() {
  const [status, setStatus] = useState(null);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    end_date: endOfYear(),
    orders_per_day: 4,
    sales_per_day: 6,
    payments_per_day: 5,
  });

  const load = async () => {
    const [s, r] = await Promise.all([
      api.get("/pilot").catch(() => ({ data: null })),
      api.get("/pilot/report").catch(() => ({ data: null })),
    ]);
    setStatus(s.data);
    setReport(r.data);
    if (s.data?.settings?.end_date) {
      setForm((f) => ({ ...f, end_date: isoToBr(s.data.settings.end_date) || f.end_date }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!status?.settings?.active) return undefined;
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [status?.settings?.active]);

  const call = async (fn, okMessage) => {
    setBusy(true);
    try {
      await fn();
      if (okMessage) toast.success(okMessage);
      await load();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const start = () => {
    const iso = brToIso(form.end_date);
    if (!iso) return toast.error("Indica a data final no formato dd/mm/aaaa");
    return call(
      () =>
        api.post("/pilot/start", {
          end_date: iso,
          orders_per_day: Number(form.orders_per_day) || 0,
          sales_per_day: Number(form.sales_per_day) || 0,
          payments_per_day: Number(form.payments_per_day) || 0,
        }),
      "Piloto automático ligado"
    );
  };

  const runDays = (days, message) =>
    call(async () => {
      const res = await api.post("/pilot/run", { days });
      if (!res.data?.count) toast.info("Não havia dias por gerar (ou o piloto está ocupado)");
      return res;
    }, message);

  const reset = () => {
    if (!window.confirm("Remover toda a atividade do piloto e repor saldos e stock?")) return;
    return call(() => api.post("/pilot/reset"), "Dados do piloto removidos");
  };

  const settings = status?.settings || {};
  const progress = status?.progress || { done: 0, total: 0, pending: 0 };
  const totals = status?.totals || {};
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  const days = useMemo(() => [...(status?.days || [])].reverse(), [status]);

  return (
    <div className="p-4 sm:p-6 space-y-5 text-slate-200">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
          <Flask size={22} className="text-amber-300" />
        </div>
        <div className="flex-1 min-w-[220px]">
          <h1 className="text-xl font-semibold">Modo Piloto</h1>
          <p className="text-sm text-slate-400">
            Sócios simulados fazem pedidos na app e ao balcão, com pagamentos de vários tipos, até ao
            fim do ano. Os pedidos são aprovados e entregues automaticamente (autorização da direção
            em fase de teste) — e no fim analisa-se se existem erros.
          </p>
        </div>
        <span
          data-testid="pilot-state"
          className={`px-3 py-1 rounded-full text-xs font-medium border ${
            settings.active
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
              : "bg-slate-500/15 text-slate-300 border-slate-500/30"
          }`}
        >
          {settings.active ? "Ativo" : "Parado"}
        </span>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-400">
            Até
            <input
              data-testid="pilot-end-date"
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: maskDate(e.target.value) })}
              placeholder="31/12/2026"
              className="mt-1 block w-32 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-sm text-slate-100"
            />
          </label>
          {[
            ["orders_per_day", "Pedidos app / dia"],
            ["sales_per_day", "Vendas balcão / dia"],
            ["payments_per_day", "Pagamentos / dia"],
          ].map(([key, label]) => (
            <label key={key} className="text-xs text-slate-400">
              {label}
              <input
                type="number"
                min="0"
                max="30"
                data-testid={`pilot-${key}`}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="mt-1 block w-24 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-sm text-slate-100"
              />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="pilot-start"
              disabled={busy}
              onClick={start}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              <Play size={16} /> {settings.active ? "Guardar" : "Iniciar piloto"}
            </button>
            <button
              type="button"
              data-testid="pilot-stop"
              disabled={busy || !settings.active}
              onClick={() => call(() => api.post("/pilot/stop"), "Piloto parado")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              <Stop size={16} /> Parar
            </button>
            <button
              type="button"
              data-testid="pilot-run"
              disabled={busy || !settings.active}
              onClick={() => runDays(1, "Dia gerado")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              <ArrowClockwise size={16} /> Gerar dia
            </button>
            <button
              type="button"
              data-testid="pilot-accelerate"
              disabled={busy || !settings.active}
              onClick={() => runDays(40, "Dias em falta gerados")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
            >
              <FastForward size={16} /> Gerar tudo até ao fim
            </button>
            <button
              type="button"
              data-testid="pilot-reset"
              disabled={busy}
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10 disabled:opacity-40"
            >
              <Broom size={16} /> Limpar
            </button>
          </div>
        </div>

        <div data-testid="pilot-progress" className="space-y-1">
          <div className="flex justify-between text-xs text-slate-400">
            <span>
              {progress.done} de {progress.total} dias gerados
              {progress.pending ? ` · ${progress.pending} por gerar` : ""}
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
          </div>
          {settings.active && !settings.accelerated && (
            <p className="text-[11px] text-slate-500">
              Gera automaticamente a atividade de cada dia até 31/12. “Gerar tudo até ao fim” adianta
              os dias em falta para veres já o relatório.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["Pedidos na app", totals.orders || 0, euro(totals.amount_orders || 0)],
          ["Vendas ao balcão", totals.sales || 0, euro(totals.amount_sales || 0)],
          ["Pagamentos", totals.payments || 0, euro(totals.amount_payments || 0)],
          ["Erros detetados", totals.errors || 0, `${totals.warnings || 0} avisos de regras`],
        ].map(([label, value, sub], i) => (
          <div
            key={label}
            data-testid={`pilot-card-${i}`}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3"
          >
            <p className="text-xs text-slate-400">{label}</p>
            <p className="text-2xl font-semibold text-slate-100">{value}</p>
            <p className="text-[11px] text-slate-500">{sub}</p>
          </div>
        ))}
      </div>

      <div data-testid="pilot-checks" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-slate-200">Relatório de integridade</h2>
          {report && (
            <span
              className={`text-xs px-2 py-0.5 rounded-full border ${
                report.all_ok
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-rose-500/15 text-rose-300 border-rose-500/30"
              }`}
            >
              {report.all_ok ? "Tudo certo" : "Requer atenção"}
            </span>
          )}
        </div>
        {!report?.checks?.length ? (
          <p className="text-xs text-slate-500">Ainda não há movimentos do piloto para analisar.</p>
        ) : (
          <ul className="space-y-1.5">
            {report.checks.map((c) => (
              <li key={c.id} data-testid={`pilot-check-${c.id}`} className="flex items-start gap-2 text-sm">
                {c.ok ? (
                  <CheckCircle size={16} className="text-emerald-400 mt-0.5 shrink-0" />
                ) : (
                  <XCircle size={16} className="text-rose-400 mt-0.5 shrink-0" />
                )}
                <span className="text-slate-300">
                  {c.label}
                  <span className="text-slate-500"> · {c.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(report?.errors?.length > 0 || report?.warnings?.length > 0) && (
        <div data-testid="pilot-errors" className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
          <h2 className="text-sm font-semibold text-slate-200">Ocorrências</h2>
          {[...(report.errors || []), ...(report.warnings || [])].slice(0, 40).map((e, i) => (
            <div key={`${e.day}-${i}`} className="flex items-start gap-2 text-xs">
              <Warning size={14} className={e.status && e.status < 500 ? "text-amber-400 mt-0.5" : "text-rose-400 mt-0.5"} />
              <span className="text-slate-400">
                <span className="text-slate-500">{isoToBr(e.day)} · {e.kind}</span> — {e.detail}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-200">Dias simulados</h2>
          <span className="text-xs text-slate-500">
            Caixa {euro(report?.balances?.cash || 0)} · Banco {euro(report?.balances?.bank || 0)}
          </span>
        </div>
        {!days.length ? (
          <p className="p-4 text-xs text-slate-500">Sem dias gerados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 bg-slate-950/40">
                <tr>
                  <th className="text-left px-3 py-2">Dia</th>
                  <th className="text-right px-3 py-2">Pedidos app</th>
                  <th className="text-right px-3 py-2">Vendas balcão</th>
                  <th className="text-right px-3 py-2">Pagamentos</th>
                  <th className="text-right px-3 py-2">Movimentado</th>
                  <th className="text-right px-3 py-2">Erros</th>
                </tr>
              </thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.day} data-testid={`pilot-day-${d.day}`} className="border-t border-slate-800/70">
                    <td className="px-3 py-2 text-slate-300">{isoToBr(d.day)}</td>
                    <td className="px-3 py-2 text-right">{d.orders}</td>
                    <td className="px-3 py-2 text-right">{d.sales}</td>
                    <td className="px-3 py-2 text-right">{d.payments}</td>
                    <td className="px-3 py-2 text-right text-slate-300">
                      {euro((d.amount_orders || 0) + (d.amount_sales || 0) + (d.amount_payments || 0))}
                    </td>
                    <td className={`px-3 py-2 text-right ${d.errors ? "text-rose-300" : "text-slate-500"}`}>
                      {d.errors}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
