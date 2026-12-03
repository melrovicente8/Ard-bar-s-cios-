import React, { useEffect, useState } from "react";
import api, { euro } from "../lib/api";
import { Ticket } from "@phosphor-icons/react";
import RaffleSellModal from "./RaffleSellModal";

/** Cartão de venda rápida de rifas no POS (aba Vender). */
export default function RafflePosCard({ client = null, refreshKey = 0 }) {
  const [raffles, setRaffles] = useState([]);
  const [selling, setSelling] = useState(null);

  const load = () => {
    api.get("/raffles").then(({ data }) => setRaffles((data || []).filter((r) => r.status === "open" && r.active !== false))).catch(() => setRaffles([]));
  };

  useEffect(() => { load(); }, [refreshKey]);

  if (!raffles.length) return null;

  return (
    <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-5" data-testid="raffle-pos-card">
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-400">
          <Ticket size={20} weight="duotone" />
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-500">Sorteios</div>
          <h3 className="font-outfit text-lg font-semibold leading-tight">Rifas &amp; Sorteios</h3>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {raffles.map((r) => (
          <button
            key={r.id}
            type="button"
            data-testid={`raffle-pos-sell-${r.id}`}
            onClick={() => setSelling(r)}
            className="text-left rounded-lg border border-amber-500/25 bg-amber-500/5 hover:border-amber-400/60 px-3 py-2"
          >
            <div className="font-medium text-slate-100 truncate">{r.name}</div>
            <div className="text-[10px] text-slate-500 truncate">
              {euro(r.price)}/nº · {r.available_count} livres
              {client ? ` · ${client.name}` : ""}
            </div>
          </button>
        ))}
      </div>
      {selling && (
        <RaffleSellModal
          raffle={selling}
          client={client}
          onClose={() => setSelling(null)}
          onDone={() => load()}
        />
      )}
    </div>
  );
}
