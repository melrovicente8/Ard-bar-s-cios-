import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { X, Ticket, MagnifyingGlass, Check } from "@phosphor-icons/react";

/**
 * Venda de números de uma rifa ao balcão (staff).
 * Aceita sócio, cliente ocasional ou "não cliente" (ficha temporária).
 */
export default function RaffleSellModal({ raffle, client = null, onClose, onDone }) {
  const [clients, setClients] = useState(client ? [client] : []);
  const [search, setSearch] = useState("");
  const [clientId, setClientId] = useState(client?.id || "");
  const [picked, setPicked] = useState([]);
  const [payment, setPayment] = useState("account");
  const [tempName, setTempName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (client) return;
    api.get("/clients").then(({ data }) => setClients(data || [])).catch(() => setClients([]));
  }, [client]);

  const soldSet = useMemo(
    () => new Set((raffle?.numbers || []).map((n) => Number(n.number))),
    [raffle]
  );
  const selectedClient = clients.find((c) => c.id === clientId) || client;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? clients.filter((c) => (c.name || "").toLowerCase().includes(q) || String(c.member_number || "").includes(q))
      : clients;
    return list.slice(0, 40);
  }, [clients, search]);

  const toggle = (n) => {
    if (soldSet.has(n)) return;
    setPicked((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]));
  };

  const price = Number(raffle?.price || 0);
  const pointsPrice = Number(raffle?.points_price || 0);
  const total = picked.length * (payment === "points" ? pointsPrice : price);

  const submit = async () => {
    if (!clientId) return toast.error("Escolhe o cliente/sócio");
    if (!picked.length) return toast.error("Escolhe pelo menos um número");
    setBusy(true);
    try {
      const { data } = await api.post(`/raffles/${raffle.id}/sell`, {
        client_id: clientId,
        numbers: picked,
        payment,
        temp_name: tempName.trim() || null,
      });
      toast.success(
        `${picked.length} número(s) vendido(s)` +
          (payment === "points" ? ` · ${total} pontos` : ` · ${euro(total)} na conta`)
      );
      onDone?.(data);
      onClose?.();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setBusy(false);
    }
  };

  const numbers = Array.from({ length: raffle?.total_numbers || 0 }, (_, i) => i + 1);

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4" onClick={onClose} data-testid="raffle-sell-modal">
      <div className="bg-slate-900 border border-amber-500/30 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400/80">Venda ao balcão</div>
            <h3 className="font-outfit text-xl font-bold text-amber-200 flex items-center gap-2">
              <Ticket size={20} weight="duotone" /> {raffle?.name}
            </h3>
            <div className="text-[11px] text-slate-500">
              {raffle?.prize || "—"} · {euro(price)}/número
              {pointsPrice > 0 ? ` ou ${pointsPrice} pontos` : ""}
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded bg-slate-800 text-slate-400"><X size={16} weight="bold" /></button>
        </div>

        {!client && (
          <div className="mb-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 mb-1">Cliente / sócio</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <MagnifyingGlass size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  data-testid="raffle-sell-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Procurar nome / nº sócio…"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500"
                />
              </div>
              <select
                data-testid="raffle-sell-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
              >
                <option value="">— Escolhe o cliente —</option>
                {filtered.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.member_number ? ` · nº ${c.member_number}` : ""}{c.is_temp ? " · ocasional" : ""}
                  </option>
                ))}
              </select>
            </div>
            {selectedClient?.is_temp && (
              <input
                data-testid="raffle-sell-temp-name"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                placeholder="Nome/alcunha a escrever no número (opcional)"
                className="mt-2 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500"
              />
            )}
          </div>
        )}

        <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
          <span>{picked.length} selecionado(s)</span>
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-emerald-500/60" /> Livre</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-amber-400" /> Escolhido</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-slate-700" /> Vendido</span>
          </span>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5 mb-4" data-testid="raffle-sell-grid">
          {numbers.map((n) => {
            const sold = soldSet.has(n);
            const on = picked.includes(n);
            return (
              <button
                key={n}
                type="button"
                disabled={sold}
                data-testid={`raffle-sell-number-${n}`}
                onClick={() => toggle(n)}
                title={sold ? "Já vendido" : `Escolher o número ${n}`}
                className={`h-9 rounded-md text-xs font-bold border transition-colors ${
                  sold
                    ? "bg-slate-800/60 border-slate-800 text-slate-600 cursor-not-allowed"
                    : on
                      ? "bg-amber-400 border-amber-300 text-slate-950"
                      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            data-testid="raffle-sell-payment"
            value={payment}
            onChange={(e) => setPayment(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="account">Conta corrente (fiado)</option>
            {pointsPrice > 0 && <option value="points">Pontos do sócio</option>}
          </select>
          <div className="text-sm text-slate-300">
            Total: <strong className="text-amber-300">{payment === "points" ? `${total} pontos` : euro(total)}</strong>
          </div>
          <button
            type="button"
            data-testid="raffle-sell-confirm"
            disabled={busy || !clientId || !picked.length}
            onClick={submit}
            className="ml-auto px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-sm font-bold flex items-center gap-1.5"
          >
            <Check size={14} weight="bold" /> Vender {picked.length || ""}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
