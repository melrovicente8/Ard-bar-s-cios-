import React from "react";
import { Headphones, Mic } from "lucide-react";

function Meter({ value, tone }) {
  const bars = 9;
  return (
    <div className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => {
        const on = value * bars > i;
        return (
          <span
            key={i}
            className={`w-[2px] rounded-full transition-all duration-150 ${
              on ? tone : "bg-slate-700"
            }`}
            style={{ height: `${4 + i * 1.1}px` }}
          />
        );
      })}
    </div>
  );
}

function Channel({ icon: Icon, label, on, level, tone, onStart, onStop }) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg border px-2 py-1 transition-colors ${
        on ? "border-emerald-500/40 bg-emerald-500/5" : "border-slate-800 bg-slate-950/40"
      }`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${on ? "text-emerald-400" : "text-slate-500"}`} />
      <span className="text-[11px] font-medium text-slate-200">{label}</span>
      <Meter value={level} tone={tone} />
      <button
        type="button"
        onClick={on ? onStop : onStart}
        className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium transition-colors ${
          on
            ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
            : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
        }`}
      >
        {on ? "Parar" : "Ligar"}
      </button>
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
  listening,
}) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Channel
          icon={Headphones}
          label="Auscultador"
          on={active.cliente}
          level={level.cliente}
          tone="bg-sky-400"
          onStart={() => startChannel("cliente")}
          onStop={() => stopChannel("cliente")}
        />
        <Channel
          icon={Mic}
          label="Microfone"
          on={active.agente}
          level={level.agente}
          tone="bg-emerald-400"
          onStart={() => (hasCall ? startChannel("agente") : onStartCall())}
          onStop={() => stopChannel("agente")}
        />
        <p className="ml-auto text-[10px] text-slate-500">
          {hasCall
            ? "Em chamada"
            : listening
              ? "À escuta — ao ouvir voz faz bip e liga o micro"
              : "Liga o auscultador para começar"}
        </p>
      </div>
    </section>
  );
}
