import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import EditableText from "../components/EditableText";
import BlockBoard, { Block } from "../components/BlockBoard";
import PaymentModal from "../components/PaymentModal";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import { Wallet, ArrowRight, Medal, MagnifyingGlass, ArrowsDownUp, Lightning } from "@phosphor-icons/react";

const SORT_OPTIONS = [
  { v: "value-desc", label: "Dívida · maior primeiro" },
  { v: "value-asc", label: "Dívida · menor primeiro" },
  { v: "date-desc", label: "Data · mais recente" },
  { v: "date-asc", label: "Data · mais antiga" },
  { v: "name", label: "Nome · A–Z" },
];

export default function DividasHoje() {
  const [debtors, setDebtors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("value-desc");
  const [paying, setPaying] = useState(null); // {client, debt, unpaidSales}

  const load = async () => {
    try {
      const { data } = await api.get("/clients-with-debt");
      setDebtors(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    const rows = q
      ? debtors.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.member_number || "").toLowerCase().includes(q)
        )
      : [...debtors];
    const ts = (c) => (c.debt_since ? new Date(c.debt_since).getTime() : 0);
    rows.sort((a, b) => {
      if (sort === "value-asc") return (a.balance || 0) - (b.balance || 0);
      if (sort === "date-desc") return ts(b) - ts(a);
      if (sort === "date-asc") return ts(a) - ts(b);
      if (sort === "name") return (a.name || "").localeCompare(b.name || "", "pt");
      return (b.balance || 0) - (a.balance || 0);
    });
    return rows;
  }, [debtors, q, sort]);

  const totalDebt = debtors.reduce((s, c) => s + Math.max(c.balance || 0, 0), 0);
  const totalSocios = debtors.filter((c) => c.is_member).length;

  const openQuickPay = async (row) => {
    try {
      const { data } = await api.get(`/clients/${row.id}`);
      const openIds = new Set((data.debts || []).map((d) => d.sale_id));
      setPaying({
        client: data.client,
        debt: Math.max(Number(data.client?.balance) || 0, 0),
        unpaidSales: (data.sales || []).filter((s) => openIds.has(s.id)),
      });
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  return (
    <div className="p-6 md:p-10 animate-in" data-testid="dividas-page">
      <div className="mb-6">
        <div className="text-xs font-bold uppercase tracking-[0.25em] text-slate-500">
          A receber
        </div>
        <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight mt-1 flex items-center gap-3">
          <Wallet size={32} weight="duotone" className="text-amber-400" /> <EditableText k="page.dividas.title">Dívidas em aberto</EditableText>
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Lista de sócios e clientes com saldo por pagar — regista o pagamento aqui ou abre a ficha.
        </p>
      </div>

      <BlockBoard page="/dividas" layout="stack">
      <Block id="dividas.kpis" label="Resumo das dívidas">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <Stat label="Total em dívida" value={euro(totalDebt)} accent="text-rose-300" />
        <Stat label="Pessoas em dívida" value={debtors.length} />
        <Stat label="Dos quais sócios" value={totalSocios} accent="text-green-300" />
      </div>
      </Block>

      <Block id="dividas.list" label="Lista de dívidas">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <MagnifyingGlass size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            data-testid="dividas-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Procurar..."
            className="w-full bg-slate-900/80 border border-slate-800 rounded-lg pl-11 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-400">
          <ArrowsDownUp size={15} weight="bold" className="text-amber-400" />
          <span className="sr-only">Ordenar</span>
          <select
            data-testid="dividas-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>{o.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-500">A carregar...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Wallet size={40} className="mx-auto text-slate-700 mb-3" weight="duotone" />
            <p className="text-slate-400">Sem dívidas em aberto. 🎉</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-slate-500 text-xs uppercase tracking-wider bg-slate-950/40">
                  <th className="px-5 py-3 font-medium">Nome</th>
                  <th className="px-5 py-3 font-medium">Estatuto</th>
                  <th className="px-5 py-3 font-medium">Data da dívida</th>
                  <th className="px-5 py-3 font-medium text-right">Dívida</th>
                  <th className="px-5 py-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.id} data-testid={`debtor-row-${c.id}`} className="border-t border-slate-800/60 hover:bg-slate-900/60">
                    <td className="px-5 py-3">
                      <Link to={`/clientes/${c.id}`} className="font-medium text-slate-100 hover:text-amber-400 flex items-center gap-2">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      {c.is_member ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-500/15 text-green-300 border border-green-500/30 inline-flex items-center gap-1">
                          <Medal size={10} weight="fill" /> Sócio {c.member_number ? `nº ${c.member_number}` : ""}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-400 text-xs" data-testid={`debtor-since-${c.id}`}>
                      {c.debt_since ? new Date(c.debt_since).toLocaleDateString("pt-PT") : "—"}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span className="font-outfit text-lg font-bold text-rose-400">{euro(c.balance)}</span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end items-center gap-2">
                        <button
                          type="button"
                          data-testid={`debtor-quick-pay-${c.id}`}
                          onClick={() => openQuickPay(c)}
                          title="Registar pagamento sem abrir a ficha"
                          className="px-3 py-1.5 rounded-md text-xs font-bold bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 flex items-center gap-1.5"
                        >
                          <Lightning size={12} weight="fill" /> Pagamento
                        </button>
                        <Link
                          data-testid={`debtor-ficha-${c.id}`}
                          to={`/clientes/${c.id}`}
                          className="px-3 py-1.5 rounded-md text-xs font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 flex items-center gap-1.5"
                        >
                          Ficha <ArrowRight size={12} weight="bold" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </Block>
      </BlockBoard>

      {paying && (
        <PaymentModal
          client={paying.client}
          debt={paying.debt}
          unpaidSales={paying.unpaidSales}
          canEditSale={false}
          canCancelSale={false}
          onClose={() => setPaying(null)}
          onDone={() => {
            setPaying(null);
            toast.success("Pagamento registado");
            load();
          }}
        />
      )}
    </div>
  );
}

const Stat = ({ label, value, accent = "text-slate-200" }) => (
  <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-4">
    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">{label}</div>
    <div className={`mt-2 font-outfit text-2xl font-bold ${accent}`}>{value}</div>
  </div>
);
