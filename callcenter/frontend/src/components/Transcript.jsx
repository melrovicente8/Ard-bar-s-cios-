import React, { useEffect, useRef, useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";

const timeOf = (iso) =>
  new Date(iso).toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });

export default function Transcript({ turns, onAddTurn, disabled, customerName, agentName }) {
  const [text, setText] = useState("");
  const [speaker, setSpeaker] = useState("cliente");
  const [sending, setSending] = useState(false);
  const scroller = useRef(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns.length]);

  const submit = async (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || disabled || sending) return;
    setSending(true);
    await onAddTurn({ speaker, text: value });
    setText("");
    setSending(false);
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 flex flex-col h-[55vh] min-h-[220px] lg:h-[calc(100vh-250px)]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
        <h2 className="text-sm font-semibold text-slate-200">Transcrição em direto</h2>
        <span className="text-[11px] text-slate-500">{turns.length} falas</span>
      </div>

      <div ref={scroller} className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {turns.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center py-10">
            <MessageSquarePlus className="w-8 h-8 text-slate-700 mb-2" />
            <p className="text-sm text-slate-400">A transcrição aparece aqui.</p>
            <p className="text-[11px] text-slate-600 mt-1 max-w-[240px]">
              Liga o auscultador: ao detetar voz, a chamada arranca sozinha.
            </p>
          </div>
        )}
        {turns.map((turn, index) => {
          const isAgent = turn.speaker === "agente";
          return (
            <div key={`${turn.at}-${index}`} className={`flex ${isAgent ? "justify-end" : "justify-start"}`}>
              <div className="max-w-[85%]">
                <div className="flex items-center gap-1.5 mb-0.5 px-1">
                  <span className={`text-[10px] font-semibold uppercase tracking-wide ${isAgent ? "text-emerald-400" : "text-sky-400"}`}>
                    {isAgent ? agentName || "Agente" : customerName || "Cliente"}
                  </span>
                  <span className="text-[10px] text-slate-600">{timeOf(turn.at)}</span>
                </div>
                <div
                  className={`rounded-xl px-2.5 py-1.5 text-[13px] leading-snug ${
                    isAgent
                      ? "bg-emerald-500/15 text-emerald-50 rounded-br-sm"
                      : "bg-slate-800 text-slate-100 rounded-bl-sm"
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={submit} className="border-t border-slate-800 p-2 space-y-1.5">
        <div className="flex gap-1.5">
          {[
            { id: "cliente", label: "Cliente" },
            { id: "agente", label: "Agente" },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setSpeaker(option.id)}
              className={`text-[11px] px-2.5 py-1 rounded-lg font-medium transition-colors ${
                speaker === option.id
                  ? "bg-slate-700 text-white"
                  : "bg-slate-900 text-slate-400 hover:text-slate-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={disabled ? "Inicia uma chamada para escrever falas" : "Escreve o que foi dito…"}
            disabled={disabled}
            className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-[13px] placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/50 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={disabled || !text.trim() || sending}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-2.5 text-slate-200"
            aria-label="Adicionar fala"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
