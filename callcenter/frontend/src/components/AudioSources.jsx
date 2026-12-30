import React from "react";
import { Headphones, Mic } from "lucide-react";

function Meter({ value, tone }) {
  const bars = 7;
  return (
    <div className="flex items-end gap-[2px] h-3" aria-hidden="true">
      {Array.from({ length: bars }).map((_, i) => {
        const on = value * bars > i;
        return (
          <span
            key={i}
            className={`w-[2px] rounded-full transition-all duration-150 ${
              on ? tone : "bg-slate-700"
            }`}
            style={{ height: `${3 + i * 1.1}px` }}
          />
        );
      })}
    </div>
  );
}

function Toggle({ icon: Icon, label, on, level, tone, onClick, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={on}
      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
        on
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
          : "border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
      }`}
    >
      <Icon className={`w-3.5 h-3.5 shrink-0 ${on ? "text-emerald-400" : "text-slate-500"}`} />
      <span className="hidden sm:inline">{label}</span>
      <Meter value={level} tone={tone} />
      <span className={`text-[10px] ${on ? "text-slate-400" : "text-emerald-300"}`}>
        {on ? "Parar" : "Ligar"}
      </span>
    </button>
  );
}

export default function AudioSources({
  active,
  level,
  startChannel,
  stopChannel,
  stopAuscultador,
  hasCall,
  onStartCall,
  listening,
}) {
  return (
    <>
      <Toggle
        icon={Headphones}
        label="Auscultador"
        on={active.cliente}
        level={level.cliente}
        tone="bg-sky-400"
        onClick={() =>
          active.cliente ? (stopAuscultador || stopChannel)("cliente") : startChannel("cliente")
        }
        title={
          active.cliente
            ? listening
              ? "Auscultador à escuta — ao ouvir voz faz bip e liga o micro"
              : "Auscultador ligado"
            : "Ligar o auscultador: escolhe Ecrã inteiro (ou a janela da Talkdesk) com «Partilhar áudio do sistema» — um separador só dá o áudio dele"
        }
      />
      <Toggle
        icon={Mic}
        label="Microfone"
        on={active.agente}
        level={level.agente}
        tone="bg-emerald-400"
        onClick={() =>
          active.agente
            ? stopChannel("agente")
            : hasCall
              ? startChannel("agente")
              : onStartCall()
        }
        title={active.agente ? "Microfone ligado" : "Ligar o microfone"}
      />
    </>
  );
}
