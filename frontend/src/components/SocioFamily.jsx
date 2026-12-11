import React, { useEffect, useState } from "react";
import { Users, Plus, CalendarBlank, Warning, User, Check, ShieldCheck } from "@phosphor-icons/react";
import { toast } from "sonner";
import api, { euro, formatApiErrorDetail } from "../lib/api";

const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const LIMITS_PT = [2, 5, 10, 15, 20, 30];

/**
 * Agregado familiar do titular — dependentes, inscrição e pagamento de quotas por MBWay.
 * Endpoints: GET/POST /api/socio/family · POST /api/socio/family/quotas/pay
 */
export default function SocioFamily({ titular, onClose }) {
  const [deps, setDeps] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", contact: "", birthday: "" });
  const [sel, setSel] = useState({}); // { depId: [months] }
  const [phones, setPhones] = useState({}); // { depId: nº MBWay }
  const [requests, setRequests] = useState([]);

  const load = async () => {
    try {
      const { data } = await api.get("/socio/family");
      setDeps(data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
    try {
      const { data } = await api.get("/socio/family/requests");
      setRequests((data || []).filter((r) => r.status === "pending"));
    } catch {
      setRequests([]);
    }
  };

  useEffect(() => { load(); }, []);

  const addDependent = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error("Indica o nome do dependente");
    try {
      await api.post("/socio/family", {
        name: form.name,
        contact: form.contact || null,
        birthday: form.birthday || null,
      });
      toast.success("Pedido enviado — aguarda aprovação da direção");
      setForm({ name: "", contact: "", birthday: "" });
      setAdding(false);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const toggleMonth = (depId, month, unpaid) => {
    if (!unpaid) return;
    setSel((s) => {
      const cur = s[depId] || [];
      return { ...s, [depId]: cur.includes(month) ? cur.filter((m) => m !== month) : [...cur, month] };
    });
  };

  const saveLimit = async (dep, value) => {
    try {
      const { data } = await api.post("/socio/family/limit", { dependent_id: dep.id, consumption_limit: value });
      toast.success(
        value
          ? `Limite de consumo de ${dep.name}: ${euro(value)}/mês (usado: ${euro(data.used_this_month)})`
          : `Limite de ${dep.name} removido — sem limite`
      );
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const payDebt = async (dep, payAtCounter) => {
    const amount = Math.round(Number(dep.balance || 0) * 100) / 100;
    if (amount <= 0) return toast.error("Sem despesas por pagar");
    const phone = payAtCounter ? "" : (phones[dep.id] ?? titular.contact ?? "").trim();
    if (!payAtCounter && !phone) return toast.error("Indica o nº MBWay para pagar");
    try {
      await api.post("/socio/family/consumption/pay", {
        dependent_id: dep.id,
        amount,
        mbway_phone: phone,
        pay_at_counter: !!payAtCounter,
      });
      toast.success(
        payAtCounter
          ? `Pedido enviado — paga ao balcão as despesas de ${dep.name}`
          : `Pedido MBWay enviado para as despesas de ${dep.name}`
      );
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const payQuotas = async (dep) => {
    const months = sel[dep.id] || [];
    if (!months.length) return toast.error("Seleciona pelo menos um mês");
    try {
      await api.post("/socio/family/quotas/pay", {
        dependent_id: dep.id,
        year: new Date().getFullYear(),
        months,
        mbway_phone: titular.contact || "",
      });
      toast.success(`Pedido MBWay enviado para as cotas de ${dep.name}`);
      setSel((s) => ({ ...s, [dep.id]: [] }));
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
      onClick={onClose}
      data-testid="socio-family-modal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center gap-2 mb-1">
          <Users size={22} weight="duotone" className="text-teal-400" />
          <h3 className="font-outfit text-xl font-semibold">Agregado Familiar</h3>
          {!adding && (
            <button
              data-testid="socio-family-add-toggle"
              onClick={() => setAdding(true)}
              className="ml-auto text-xs px-3 py-1.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 hover:bg-teal-500/25 flex items-center gap-1.5"
            >
              <Plus size={13} weight="bold" /> Inscrever dependente
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 mb-4">Filha(o)s e agregados que consomem na tua conta. Pagas as cotas e as despesas deles pelo teu MBWay.</p>

        {adding && (
          <form onSubmit={addDependent} className="bg-slate-950/60 border border-slate-800 rounded-lg p-3 space-y-2 mb-4">
            <input
              data-testid="socio-family-name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nome do dependente *"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                data-testid="socio-family-contact"
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="Telemóvel"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white text-sm"
              />
              <input
                data-testid="socio-family-bday"
                type="date"
                value={form.birthday}
                onChange={(e) => setForm({ ...form, birthday: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setAdding(false)} className="flex-1 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Cancelar</button>
              <button data-testid="socio-family-add-submit" type="submit" className="flex-1 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm">Inscrever</button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {requests.length > 0 && (
            <div className="bg-amber-500/5 border border-amber-500/30 rounded-lg p-3" data-testid="socio-family-pending">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">Pedidos a aguardar aprovação</div>
              {requests.map((r) => (
                <div key={r.id} className="text-xs text-slate-300">
                  {r.name} · {new Date(r.created_at).toLocaleString("pt-PT")}
                </div>
              ))}
            </div>
          )}
          {deps === null && <div className="text-center text-slate-500 py-8 text-sm">A carregar...</div>}
          {deps && deps.length === 0 && (
            <div className="text-center text-slate-500 py-8 text-sm">Ainda sem dependentes inscritos.</div>
          )}
          {(deps || []).map((d) => {
            const year = new Date().getFullYear();
            const quotas = (d.quotas || []).filter((q) => q.year === year);
            const unpaid = quotas.filter((q) => q.status !== "paid");
            const months = sel[d.id] || [];
            return (
              <div key={d.id} data-testid={`socio-family-dep-${d.id}`} className="bg-slate-950/60 border border-slate-800 rounded-lg p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-teal-500/15 text-teal-300 flex items-center justify-center shrink-0">
                    <User size={18} weight="duotone" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-200 truncate">{d.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {d.birthday ? `Nascimento: ${new Date(d.birthday).toLocaleDateString("pt-PT")} · ` : ""}
                      {d.contact || "sem contacto"}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Cotas {year}</div>
                    <div className={`text-sm font-bold ${unpaid.length ? "text-amber-300" : "text-emerald-300"}`}>
                      {quotas.filter((q) => q.status === "paid").length}/{quotas.length || 12}
                    </div>
                  </div>
                </div>
                {/* Limite de consumo mensal — definido pelo titular */}
                <div className="mt-3 pt-3 border-t border-slate-800" data-testid={`socio-family-limit-${d.id}`}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                    <ShieldCheck size={11} weight="duotone" className="text-teal-400" /> Limite de consumo mensal — definido pelo titular
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-slate-400">
                      Usado este mês: <span className="text-amber-300 font-bold">{euro(d.used_this_month || 0)}</span>
                      {d.consumption_limit ? <> / <span className="text-teal-300 font-bold">{euro(d.consumption_limit)}</span></> : " · sem limite"}
                    </span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {LIMITS_PT.map((v) => (
                        <button
                          key={v}
                          type="button"
                          data-testid={`socio-family-limit-${d.id}-${v}`}
                          onClick={() => saveLimit(d, v)}
                          className={`text-[10px] px-1.5 py-1 rounded border font-bold transition-colors ${
                            Number(d.consumption_limit) === v
                              ? "bg-teal-500 text-slate-950 border-teal-500"
                              : "bg-slate-900 text-slate-300 border-slate-800 hover:border-teal-500/50"
                          }`}
                        >
                          {v} €
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => saveLimit(d, null)}
                        className={`text-[10px] px-1.5 py-1 rounded border font-bold transition-colors ${
                          !d.consumption_limit
                            ? "bg-slate-700 text-white border-slate-600"
                            : "bg-slate-900 text-slate-400 border-slate-800 hover:border-slate-600"
                        }`}
                      >
                        Sem limite
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-600 mt-1.5">
                    Menor tutelado: só pode pedir bebidas não alcoólicas, comida de cozinha ou snacks e gomas/doces.
                  </div>
                </div>
                {/* Despesas por pagar — o tutor liquida o consumo do tutelado */}
                <div className="mt-3 pt-3 border-t border-slate-800" data-testid={`socio-family-debt-${d.id}`}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Despesas por pagar</div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      data-testid={`socio-family-debt-value-${d.id}`}
                      className={`text-sm font-bold ${(d.balance || 0) > 0.004 ? "text-amber-300" : "text-emerald-300"}`}
                    >
                      {euro(d.balance || 0)}
                    </span>
                    {(d.balance || 0) > 0.004 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid={`socio-family-debt-mbway-${d.id}`}
                          onClick={() => payDebt(d, false)}
                          className="text-xs px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                        >
                          Pagar por MBWay
                        </button>
                        <button
                          type="button"
                          data-testid={`socio-family-debt-counter-${d.id}`}
                          onClick={() => payDebt(d, true)}
                          className="text-xs px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold"
                        >
                          Pagar ao balcão
                        </button>
                      </div>
                    )}
                  </div>
                  {(d.balance || 0) > 0.004 && !titular?.contact && (
                    <input
                      data-testid={`socio-family-phone-${d.id}`}
                      value={phones[d.id] ?? ""}
                      onChange={(e) => setPhones((p) => ({ ...p, [d.id]: e.target.value }))}
                      placeholder="Nº MBWay para pagar"
                      className="mt-2 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-white text-xs"
                    />
                  )}
                </div>
                <div className="mt-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    Pagar quotas {year} (MBWay {titular.contact || "—"})
                  </div>
                  <div className="grid grid-cols-6 gap-1.5 mb-2">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                      const q = quotas.find((x) => x.month === m);
                      const paid = q && q.status === "paid";
                      const isSel = months.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          data-testid={`socio-family-m-${d.id}-${m}`}
                          onClick={() => toggleMonth(d.id, m, !paid)}
                          className={`text-[10px] px-1 py-1.5 rounded border font-bold ${
                            paid
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 cursor-default"
                              : isSel
                              ? "bg-amber-500 text-slate-950 border-amber-500"
                              : "bg-slate-900 text-slate-300 border-slate-800 hover:border-amber-500/40"
                          }`}
                        >
                          {MONTHS_PT[m - 1]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {months.length} mês(es) · {euro(months.length * (quotas[0]?.amount || 1))}
                    </span>
                    <button
                      data-testid={`socio-family-pay-${d.id}`}
                      onClick={() => payQuotas(d)}
                      disabled={!months.length}
                      className="text-xs px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold flex items-center gap-1.5"
                    >
                      <CalendarBlank size={12} weight="bold" /> Pagar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button onClick={onClose} className="mt-4 w-full px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">
          Fechar
        </button>
      </div>
    </div>
  );
}
