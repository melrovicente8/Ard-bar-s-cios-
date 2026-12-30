import React, { useState } from "react";
import { Check, Copy, Lightbulb, RefreshCw, Sparkles } from "lucide-react";

const sentimentStyle = {
  positivo: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  neutro: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  negativo: "bg-red-500/15 text-red-300 border-red-500/30",
};

function SuggestionCard({ suggestion, index }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(suggestion.texto);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard pode estar bloqueado */
    }
  };

  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 hover:border-emerald-500/30 transition-colors">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] text-slate-100 leading-snug">{suggestion.texto}</p>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:text-emerald-300 hover:bg-slate-800"
          aria-label={`Copiar sugestão ${index + 1}`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
      {suggestion.porque && (
        <p className="mt-1.5 text-[11px] text-slate-500">↳ {suggestion.porque}</p>
      )}
    </div>
  );
}

export default function Suggestions({ data, loading, onRefresh, disabled }) {
  const sentiment = data?.sentimento || "neutro";
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-200">Sugestões de resposta</h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={disabled || loading}
          className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          {loading ? "A pensar…" : "Atualizar"}
        </button>
      </div>

      {!data && (
        <div className="rounded-xl border border-dashed border-slate-800 px-3 py-6 text-center">
          <Lightbulb className="w-6 h-6 text-slate-700 mx-auto mb-2" />
          <p className="text-[12px] text-slate-500">
            {disabled
              ? "Inicia uma chamada para receber sugestões."
              : "Assim que houver falas, aparecem aqui 3 respostas prontas a dizer."}
          </p>
        </div>
      )}

      {data && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full border ${
                sentimentStyle[sentiment] || sentimentStyle.neutro
              }`}
            >
              Cliente: {sentiment}
            </span>
            {data.alerta ? (
              <span className="text-[10px] text-amber-300/90 truncate" title={data.alerta}>
                ⚠ {data.alerta}
              </span>
            ) : null}
          </div>

          {data.sugestoes?.map((suggestion, index) => (
            <SuggestionCard key={index} suggestion={suggestion} index={index} />
          ))}

          {data.proximo_passo && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2">
              <p className="text-[10px] uppercase tracking-wide text-amber-400/80 mb-0.5">
                Próximo passo
              </p>
              <p className="text-[12px] text-amber-100">{data.proximo_passo}</p>
            </div>
          )}

          {data.referencias?.length > 0 && (
            <p
              className="text-[10px] text-slate-500 leading-snug"
              title={data.referencias.join(" · ")}
            >
              Base: {data.referencias.join(" · ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
