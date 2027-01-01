import React from "react";
import { Clock, History as HistoryIcon, Trash2 } from "lucide-react";
import { eAgente } from "../lib/agente";

function duration(call) {
  if (!call.ended_at) return "em curso";
  const ms = new Date(call.ended_at) - new Date(call.started_at);
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.round((ms % 60000) / 1000);
  return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
}

export default function History({ calls, activeId, onOpen, onDelete }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="flex items-center gap-2 mb-3">
        <HistoryIcon className="w-4 h-4 text-slate-400" />
        <h2 className="text-sm font-semibold text-slate-200">Chamadas anteriores</h2>
      </div>

      {calls.length === 0 ? (
        <p className="text-[12px] text-slate-500">Ainda não há chamadas guardadas.</p>
      ) : (
        <ul className="space-y-1.5 max-h-[260px] overflow-y-auto pr-1">
          {calls.map((call) => (
            <li key={call.id}>
              <div
                className={`group flex items-start gap-2 rounded-xl border px-2.5 py-2 cursor-pointer transition-colors ${
                  call.id === activeId
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-slate-800 bg-slate-950/40 hover:border-slate-700"
                }`}
                onClick={() => onOpen(call)}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium text-slate-100 truncate">
                    {call.summary?.ficha?.nome_interlocutor ||
                      call.summary?.ficha?.nome_relacionamento ||
                      (eAgente(call.cliente_nome) ? "" : call.cliente_nome) ||
                      "—"}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-300">
                      {new Date(call.started_at).toLocaleString("pt-PT", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="flex items-center gap-1 text-[10px] text-slate-600">
                      <Clock className="w-2.5 h-2.5" />
                      {duration(call)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {call.summary?.resumo || "Sem resumo"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete(call);
                  }}
                  className="opacity-0 group-hover:opacity-100 rounded-lg p-1 text-slate-600 hover:text-red-400"
                  aria-label="Eliminar chamada"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
