import React, { useState } from "react";
import { Check, ClipboardCopy, FileText } from "lucide-react";

const sentimentStyle = {
  positivo: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  neutro: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  negativo: "bg-red-500/15 text-red-300 border-red-500/30",
};

function List({ title, items, tone = "text-slate-300" }) {
  if (!items?.length) return null;
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-slate-500 mb-1">{title}</p>
      <ul className={`space-y-1 text-[12px] ${tone}`}>
        {items.map((item, index) => (
          <li key={index} className="flex gap-1.5">
            <span className="text-slate-600">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Summary({ summary, call }) {
  const [copied, setCopied] = useState(false);
  if (!summary) return null;

  const plain = [
    `Resumo da chamada — ${call?.started_at ? new Date(call.started_at).toLocaleString("pt-PT") : ""}`,
    "",
    summary.resumo,
    summary.pontos_chave?.length ? `\nPontos-chave:\n- ${summary.pontos_chave.join("\n- ")}` : "",
    summary.pedidos?.length ? `\nPedidos:\n- ${summary.pedidos.join("\n- ")}` : "",
    summary.acoes?.length ? `\nAções:\n- ${summary.acoes.join("\n- ")}` : "",
    summary.proximos_passos ? `\nPróximos passos: ${summary.proximos_passos}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">Resumo da chamada</h2>
        </div>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
        >
          {copied ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>

      <p className="text-sm text-slate-200 leading-relaxed">{summary.resumo}</p>

      <div className="mt-3 flex items-center gap-2">
        {summary.sentimento && (
          <span
            className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full border ${
              sentimentStyle[summary.sentimento] || sentimentStyle.neutro
            }`}
          >
            Cliente: {summary.sentimento}
          </span>
        )}
        {typeof summary.resolvido === "boolean" && (
          <span
            className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full border ${
              summary.resolvido
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
            }`}
          >
            {summary.resolvido ? "Resolvido" : "Pendente"}
          </span>
        )}
      </div>

      <div className="mt-3 space-y-3">
        <List title="Pontos-chave" items={summary.pontos_chave} />
        <List title="Pedidos do cliente" items={summary.pedidos} />
        <List title="Ações" items={summary.acoes} tone="text-amber-100" />
        {summary.proximos_passos && (
          <div className="rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wide text-slate-500 mb-0.5">
              Próximos passos
            </p>
            <p className="text-[12px] text-slate-200">{summary.proximos_passos}</p>
          </div>
        )}
      </div>
    </section>
  );
}
