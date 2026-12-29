import React from "react";
import { Headphones, Mic, Square } from "lucide-react";

function Meter({ value, tone }) {
  const bars = 14;
  return (
    <div className="flex items-end gap-[3px] h-6">
      {Array.from({ length: bars }).map((_, i) => {
        const on = value * bars > i;
        return (
          <span
            key={i}
            className={`w-[3px] rounded-full transition-all duration-150 ${
              on ? tone : "bg-slate-700"
            }`}
            style={{ height: `${6 + i * 1.1}px` }}
          />
        );
      })}
    </div>
  );
}

function Channel({ icon: Icon, title, hint, on, level, tone, onStart, onStop, disabled }) {
  return (
    <div
      className={`rounded-xl border p-3 transition-colors ${
        on ? "border-emerald-500/40 bg-emerald-500/5" : "border-slate-800 bg-slate-900/40"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-4 h-4 shrink-0 ${on ? "text-emerald-400" : "text-slate-500"}`} />
          <span className="text-sm font-medium truncate">{title}</span>
        </div>
        <button
          type="button"
          onClick={on ? onStop : onStart}
          disabled={disabled && !on}
          className={`text-xs px-2.5 py-1 rounded-lg font-medium transition-colors ${
            on
              ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
              : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
          }`}
        >
          {on ? "Parar" : "Ligar"}
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="text-[11px] leading-snug text-slate-500">{hint}</p>
        <Meter value={level} tone={tone} />
      </div>
    </div>
  );
}

export default function AudioSources({
  active,
  level,
  startChannel,
  stopChannel,
  hasCall,
  onStartCall,
}) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-200">Áudio da chamada</h2>
          <p className="text-[11px] text-slate-500">
            Ouve o teu microfone e o áudio de quem está do outro lado.
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Square className={`w-2 h-2 ${hasCall ? "text-red-500 animate-pulse" : "text-slate-600"}`} />
          {hasCall ? "Em chamada" : "Sem chamada"}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <Channel
          icon={Mic}
          title="Microfone (agente)"
          hint="A tua voz"
          on={active.agente}
          level={level.agente}
          tone="bg-emerald-400"
          onStart={() => (hasCall ? startChannel("agente") : onStartCall())}
          onStop={() => stopChannel("agente")}
        />
        <Channel
          icon={Headphones}
          title="Auscultador (cliente)"
          hint="Ao ligar, escolhe o separador e ativa «partilhar áudio»."
          on={active.cliente}
          level={level.cliente}
          tone="bg-sky-400"
          onStart={() => (hasCall ? startChannel("cliente") : onStartCall())}
          onStop={() => stopChannel("cliente")}
          disabled={!hasCall}
        />
      </div>
    </section>
  );
}
