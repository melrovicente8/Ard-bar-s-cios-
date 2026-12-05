import React, { useEffect, useMemo, useState } from "react";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import {
  Wallet,
  Plus,
  Trash,
  PencilSimple,
  Check,
  X,
  Storefront,
  ArrowUpRight,
  ArrowDownRight,
  ArrowsLeftRight,
  CalendarBlank,
  Bank,
  CreditCard,
  Eye,
  EyeSlash,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import SocioGastosChart from "./SocioGastosChart";

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const currentMonth = () => todayISO().slice(0, 7);

const isoToBr = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};
const brToIso = (txt) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((txt || "").trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(`${iso}T12:00:00`);
  return !Number.isNaN(dt.getTime()) && dt.getMonth() + 1 === Number(mo) && dt.getDate() === Number(d) ? iso : null;
};
const maskDate = (v) => {
  const d = String(v || "").replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
};

const dayLabel = (d) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("pt-PT", { weekday: "long", day: "2-digit", month: "long" });

const ACCOUNTS = [
  { v: "carteira", l: "Carteira", icon: Wallet },
  { v: "cartao", l: "Cartão", icon: CreditCard },
  { v: "banco", l: "Banco", icon: Bank },
];
const ACCOUNT_LABELS = { carteira: "Carteira", cartao: "Cartão", banco: "Banco" };
const normAccount = (v) => (ACCOUNT_LABELS[v] ? v : "banco");

/**
 * Controlo diário de gastos e receitas do sócio (área reservada ao sócio 88).
 * Cada movimento indica o consumo (descrição), o local e o valor.
 */
export default function SocioDespesas() {
  const [month, setMonth] = useState(currentMonth());
  const [items, setItems] = useState([]);
  const [carryOver, setCarryOver] = useState(0);
  const [accounts, setAccounts] = useState({ carteira: 0, cartao: 0, banco: 0 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [hidden, setHidden] = useState(false);
  const [form, setForm] = useState({
    kind: "gasto",
    account: "carteira",
    from_account: "banco",
    description: "",
    place: "",
    amount: "",
    date: isoToBr(todayISO()),
  });

  const load = async (m = month) => {
    setLoading(true);
    try {
      const { data } = await api.get("/socio/expenses", { params: { month: m } });
      setItems(data.items || []);
      setCarryOver(Number(data.carry_over) || 0);
      setAccounts({
        carteira: Number(data.accounts?.carteira) || 0,
        cartao: Number(data.accounts?.cartao) || 0,
        banco: Number(data.accounts?.banco) || 0,
      });
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
      setItems([]);
      setCarryOver(0);
      setAccounts({ carteira: 0, cartao: 0, banco: 0 });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  const totals = useMemo(
    () =>
      items.reduce(
        (acc, it) => {
          if (it.kind === "transferencia") return acc; // mexe só entre contas
          if (it.kind === "receita") acc.income += Number(it.amount) || 0;
          else acc.expense += Number(it.amount) || 0;
          return acc;
        },
        { income: 0, expense: 0 }
      ),
    [items]
  );

  const groups = useMemo(() => {
    const map = new Map();
    items.forEach((it) => {
      if (!map.has(it.date)) map.set(it.date, []);
      map.get(it.date).push(it);
    });
    return [...map.entries()];
  }, [items]);

  const submit = async (e) => {
    e.preventDefault();
    const isTransfer = form.kind === "transferencia";
    const amount = Number(String(form.amount).replace(",", "."));
    if (!isTransfer && !form.description.trim()) return toast.error("Indica o consumo/descrição");
    if (!amount || amount <= 0) return toast.error("Valor inválido");
    const isoDate = brToIso(form.date);
    if (!isoDate) return toast.error("Data inválida (dd/mm/aaaa)");
    setSaving(true);
    const payload = {
      kind: form.kind,
      account: form.account,
      from_account: isTransfer ? form.from_account : null,
      description: form.description.trim(),
      place: form.place.trim() || null,
      amount,
      date: isoDate,
    };
    try {
      if (editingId) await api.put(`/socio/expenses/${editingId}`, payload);
      else await api.post("/socio/expenses", payload);
      const label = isTransfer ? "Transferência" : form.kind === "receita" ? "Receita" : "Gasto";
      const fem = isTransfer || form.kind === "receita";
      toast.success(editingId ? `${label} ${fem ? "atualizada" : "atualizado"}` : `${label} ${fem ? "registada" : "registado"}`);
      setEditingId(null);
      setForm((f) => ({ ...f, description: "", place: "", amount: "" }));
      if (payload.date.slice(0, 7) !== month) setMonth(payload.date.slice(0, 7));
      else await load();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (it) => {
    setEditingId(it.id);
    setForm({
      kind: it.kind === "receita" || it.kind === "transferencia" ? it.kind : "gasto",
      account: normAccount(it.account),
      from_account: normAccount(it.from_account),
      description: it.description || "",
      place: it.place || "",
      amount: String(it.amount ?? "").replace(".", ","),
      date: isoToBr(it.date || todayISO()),
    });
    const card = document.getElementById("socio-expenses-card");
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm((f) => ({ ...f, description: "", place: "", amount: "" }));
  };

  const startTransfer = (from, to) => {
    setEditingId(null);
    setForm((f) => ({
      ...f,
      kind: "transferencia",
      from_account: from,
      account: to,
      description: "",
      place: "",
      amount: "",
    }));
    const el = document.querySelector('[data-testid="socio-expenses-amount"]');
    if (el) el.focus();
  };

  const remove = async (it) => {
    const what = it.kind === "receita" ? "a receita" : it.kind === "transferencia" ? "a transferência" : "o gasto";
    if (!window.confirm(`Apagar ${what} de ${euro(it.amount)}?`)) return;
    try {
      await api.delete(`/socio/expenses/${it.id}`);
      setItems((list) => list.filter((x) => x.id !== it.id));
      if (editingId === it.id) cancelEdit();
      toast.success("Movimento apagado");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const isReceita = form.kind === "receita";
  const isTransfer = form.kind === "transferencia";
  const incomeTotal = carryOver + totals.income;
  const balance = incomeTotal - totals.expense;

  return (
    <div
      id="socio-expenses-card"
      className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6"
      data-testid="socio-expenses-card"
    >
      <div className={`flex items-center justify-between flex-wrap gap-3 ${hidden ? "" : "mb-4"}`}>
        <div className="flex items-center gap-2">
          <Wallet size={20} weight="duotone" className="text-amber-500" />
          <h3 className="font-outfit text-xl font-semibold">Gastos e receitas</h3>
          <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500">controlo diário</span>
        </div>
        <button
          type="button"
          data-testid="socio-expenses-hide"
          onClick={() => setHidden((h) => !h)}
          title={hidden ? "Mostrar" : "Ocultar"}
          aria-label={hidden ? "Mostrar" : "Ocultar"}
          className="ml-auto p-1.5 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
        >
          {hidden ? <Eye size={14} weight="bold" /> : <EyeSlash size={14} weight="bold" />}
        </button>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <CalendarBlank size={14} weight="duotone" />
          <input
            type="month"
            data-testid="socio-expenses-month"
            value={month}
            onChange={(e) => {
              setEditingId(null);
              setMonth(e.target.value || currentMonth());
            }}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-slate-200 text-xs"
          />
        </label>
      </div>

      {!hidden && (
        <>
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-slate-950 border border-rose-500/20 rounded-lg p-3 text-center">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Gastos</div>
          <div className="font-outfit text-xl font-bold text-rose-300" data-testid="socio-expenses-total-gastos">
            {euro(totals.expense)}
          </div>
        </div>
        <div className="bg-slate-950 border border-emerald-500/20 rounded-lg p-3 text-center">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Receitas</div>
          <div className="font-outfit text-xl font-bold text-emerald-300" data-testid="socio-expenses-total-receitas">
            {euro(incomeTotal)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5" data-testid="socio-expenses-carry-over">
            Transita do mês anterior: {euro(carryOver)}
          </div>
        </div>
        <div className="bg-slate-950 border border-amber-500/30 rounded-lg p-3 text-center">
          <div className="text-[10px] text-amber-400/80 uppercase tracking-wider">Saldo</div>
          <div
            className={`font-outfit text-xl font-bold ${balance < 0 ? "text-rose-300" : "text-amber-300"}`}
            data-testid="socio-expenses-total-saldo"
          >
            {euro(balance)}
          </div>
          <div className="mt-1 space-y-0.5 text-[10px] text-slate-400" data-testid="socio-expenses-saldo-accounts">
            <div>
              Carteira:{" "}
              <span className="font-bold text-slate-200" data-testid="socio-expenses-saldo-carteira">
                {euro(accounts.carteira)}
              </span>
            </div>
            <div>
              Cartão:{" "}
              <span className="font-bold text-slate-200" data-testid="socio-expenses-saldo-cartao">
                {euro(accounts.cartao)}
              </span>
            </div>
            <div>
              Banco:{" "}
              <span className="font-bold text-slate-200" data-testid="socio-expenses-saldo-banco">
                {euro(accounts.banco)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="bg-slate-950/60 border border-slate-800 rounded-lg p-4 mb-4" data-testid="socio-expenses-form">
        {editingId && (
          <div
            className="flex items-center justify-between gap-2 mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2"
            data-testid="socio-expenses-editing"
          >
            <span className="text-xs text-amber-200">A editar movimento</span>
            <button
              type="button"
              onClick={cancelEdit}
              data-testid="socio-expenses-cancel-edit"
              className="text-xs font-bold text-amber-300 flex items-center gap-1 hover:text-amber-200"
            >
              <X size={12} weight="bold" /> Cancelar
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1" data-testid="socio-expenses-kind">
            {[
              { v: "gasto", l: "Gasto", icon: ArrowDownRight, cls: "bg-rose-500 text-slate-950" },
              { v: "receita", l: "Receita", icon: ArrowUpRight, cls: "bg-emerald-500 text-slate-950" },
              { v: "transferencia", l: "Transferência", icon: ArrowsLeftRight, cls: "bg-sky-500 text-slate-950" },
            ].map((opt) => (
              <button
                key={opt.v}
                type="button"
                data-testid={`socio-expenses-kind-${opt.v}`}
                onClick={() => setForm((f) => ({ ...f, kind: opt.v }))}
                className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  form.kind === opt.v ? opt.cls : "text-slate-400 hover:text-white"
                }`}
              >
                <opt.icon size={13} weight="bold" /> {opt.l}
              </button>
            ))}
          </div>
          {isTransfer ? (
            <div className="flex flex-wrap items-center gap-2" data-testid="socio-expenses-direction">
              {[
                { key: "from", label: "De", value: form.from_account },
                { key: "to", label: "Para", value: form.account },
              ].map((sel) => (
                <div
                  key={sel.key}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1"
                >
                  <span className="pl-1.5 pr-0.5 text-[10px] uppercase tracking-wider text-slate-500">{sel.label}</span>
                  {ACCOUNTS.map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      data-testid={`socio-expenses-${sel.key}-${opt.v}`}
                      onClick={() =>
                        setForm((f) => (sel.key === "from" ? { ...f, from_account: opt.v } : { ...f, account: opt.v }))
                      }
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        sel.value === opt.v ? "bg-sky-500 text-slate-950" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <opt.icon size={13} weight="bold" /> {opt.l}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1" data-testid="socio-expenses-account">
              {ACCOUNTS.map((opt) => (
                <button
                  key={opt.v}
                  type="button"
                  data-testid={`socio-expenses-account-${opt.v}`}
                  onClick={() => setForm((f) => ({ ...f, account: opt.v }))}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    form.account === opt.v ? "bg-slate-200 text-slate-950" : "text-slate-400 hover:text-white"
                  }`}
                >
                  <opt.icon size={13} weight="bold" /> {opt.l}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              data-testid="socio-expenses-withdraw"
              onClick={() => startTransfer("banco", "carteira")}
              className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-500/20"
            >
              <Bank size={13} weight="bold" /> Levantar do banco
            </button>
            <button
              type="button"
              data-testid="socio-expenses-deposit"
              onClick={() => startTransfer("carteira", "banco")}
              className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-500/20"
            >
              <Wallet size={13} weight="bold" /> Depositar no banco
            </button>
            <button
              type="button"
              data-testid="socio-expenses-card-topup"
              onClick={() => startTransfer("banco", "cartao")}
              className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-300 text-xs font-bold flex items-center gap-1.5 hover:bg-sky-500/20"
            >
              <CreditCard size={13} weight="bold" /> Carregar cartão
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <input
            data-testid="socio-expenses-description"
            placeholder={isTransfer ? "Nota (opcional)" : isReceita ? "Origem da receita" : "O que consumiste"}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
          {!isTransfer && (
            <div className="relative">
              <Storefront size={14} weight="duotone" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                data-testid="socio-expenses-place"
                placeholder="Local"
                value={form.place}
                onChange={(e) => setForm((f) => ({ ...f, place: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          )}
          <input
            data-testid="socio-expenses-amount"
            placeholder="Valor (€)"
            inputMode="decimal"
            value={form.amount}
            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              placeholder="dd/mm/aaaa"
              data-testid="socio-expenses-date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: maskDate(e.target.value) }))}
              className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
            <button
              type="submit"
              data-testid="socio-expenses-add"
              disabled={saving}
              className={`px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 disabled:opacity-50 ${
                isTransfer
                  ? "bg-sky-500 hover:bg-sky-400 text-slate-950"
                  : isReceita
                    ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
                    : "bg-amber-500 hover:bg-amber-400 text-slate-950"
              }`}
            >
              {editingId ? <Check size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
              {editingId ? "Guardar" : "Adicionar"}
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <div className="text-sm text-slate-500 py-6 text-center">A carregar…</div>
      ) : groups.length === 0 ? (
        <div className="text-sm text-slate-500 py-6 text-center" data-testid="socio-expenses-empty">
          Sem movimentos neste mês.
        </div>
      ) : (
        <div className="space-y-4" data-testid="socio-expenses-list">
          {groups.map(([date, list]) => {
            const gasto = list
              .filter((x) => x.kind !== "receita" && x.kind !== "transferencia")
              .reduce((s, x) => s + Number(x.amount || 0), 0);
            const receita = list.filter((x) => x.kind === "receita").reduce((s, x) => s + Number(x.amount || 0), 0);
            const transferido = list
              .filter((x) => x.kind === "transferencia")
              .reduce((s, x) => s + Number(x.amount || 0), 0);
            return (
              <div key={date} data-testid={`socio-expenses-day-${date}`}>
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.15em] text-slate-500 mb-1.5">
                  <span className="capitalize">{dayLabel(date)}</span>
                  <span>
                    {gasto > 0 && <span className="text-rose-300 normal-case mr-3">−{euro(gasto)}</span>}
                    {receita > 0 && <span className="text-emerald-300 normal-case">+{euro(receita)}</span>}
                    {transferido > 0 && (
                      <span className="text-sky-300 normal-case ml-3">⇄ {euro(transferido)}</span>
                    )}
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {list.map((it) => {
                    const rec = it.kind === "receita";
                    const trans = it.kind === "transferencia";
                    const fromLabel = ACCOUNT_LABELS[normAccount(it.from_account)];
                    const toLabel = ACCOUNT_LABELS[normAccount(it.account)];
                    return (
                      <li
                        key={it.id}
                        data-testid={`socio-expenses-item-${it.id}`}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg border ${
                          trans
                            ? "bg-sky-500/5 border-sky-500/10"
                            : rec
                              ? "bg-emerald-500/5 border-emerald-500/10"
                              : "bg-rose-500/5 border-rose-500/10"
                        } ${editingId === it.id ? "ring-1 ring-amber-500/60" : ""}`}
                      >
                        {trans ? (
                          <ArrowsLeftRight size={15} weight="bold" className="text-sky-400 shrink-0" />
                        ) : rec ? (
                          <ArrowUpRight size={15} weight="bold" className="text-emerald-400 shrink-0" />
                        ) : (
                          <ArrowDownRight size={15} weight="bold" className="text-rose-400 shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-slate-200 truncate">{it.description}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {trans
                              ? `${fromLabel} → ${toLabel}`
                              : `${it.place ? `${it.place} · ` : ""}${ACCOUNT_LABELS[normAccount(it.account)]}`}
                          </div>
                        </div>
                        <div
                          className={`font-bold text-sm ${
                            trans ? "text-sky-300" : rec ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {trans ? euro(it.amount) : `${rec ? "+" : "−"}${euro(it.amount)}`}
                        </div>
                        <button
                          type="button"
                          data-testid={`socio-expenses-edit-${it.id}`}
                          onClick={() => startEdit(it)}
                          title="Editar movimento"
                          className="p-1.5 rounded-md text-slate-500 hover:text-amber-300 hover:bg-amber-500/10"
                        >
                          <PencilSimple size={14} weight="bold" />
                        </button>
                        <button
                          type="button"
                          data-testid={`socio-expenses-del-${it.id}`}
                          onClick={() => remove(it)}
                          title="Apagar movimento"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash size={14} weight="bold" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4">
        <SocioGastosChart items={items} />
      </div>
        </>
      )}
    </div>
  );
}
