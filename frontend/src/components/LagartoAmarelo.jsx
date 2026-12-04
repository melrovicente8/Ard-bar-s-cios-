import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { X, PaperPlaneTilt, Sparkle, Check, Trash, ArrowRight, Receipt, Package, Tag, User, Coins } from "@phosphor-icons/react";

/**
 * Lagarto Amarelo — assistente de IA da ARDN (Gemini no backend).
 * Responde só a temas do clube (prompt restritivo em backend/server.py).
 * scope="staff" usa /api/ai-assistant · scope="socio" usa /api/socio/ai-assistant
 * "Lagarto Faz a Ponte": os pedidos/ações ficam identificados como feitos via Lagarto.
 */
const GREETING =
  "Olá! Sou o Lagarto Amarelo 🦎 o assistente da ARDN. Pergunta-me o que quiseres sobre o clube — ou pede-me para lançar consumos, baixas de stock e produtos novos.";

const SUGGESTIONS = {
  staff: [
    "Qual é a dívida do sócio 88?",
    "Vende 2 minis ao sócio 84",
    "Regista uma baixa de 1 mini por perda",
  ],
  socio: [
    "Lagarto, tira-me 2 minis e guarda uma bifana",
    "Como funcionam os pontos?",
    "Como pago as minhas cotas?",
  ],
};

const ACTION_LABEL = {
  order: { icon: Receipt, label: "Pedido de consumo" },
  writeoff: { icon: Trash, label: "Baixa de stock" },
  price: { icon: Tag, label: "Alteração de preço" },
  product: { icon: Package, label: "Produto novo" },
  tutor: { icon: User, label: "Correção de ficha" },
  quota: { icon: Coins, label: "Regularização de cotas" },
  quota_bill: { icon: Receipt, label: "Lançamento de cotas" },
};

export default function LagartoAmarelo({ scope = "staff" }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([{ role: "assistant", content: GREETING, greeting: true }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [deciding, setDeciding] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, open, busy]);

  const send = async (text) => {
    const question = (text ?? input).trim();
    if (!question || busy) return;
    const history = messages
      .filter((m) => !m.greeting)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setBusy(true);
    try {
      const { data } = await api.post(scope === "socio" ? "/socio/ai-assistant" : "/ai-assistant", {
        message: question,
        history,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.response,
          action: data.action || null,
          clientLink: data.client_link || null,
          request: data.request || null,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: formatApiErrorDetail(e.response?.data?.detail), error: true },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const decide = async (msgIndex, actionId, decision) => {
    setDeciding(`${actionId}:${decision}`);
    try {
      await api.post(`/lagarto/actions/${actionId}/${decision}`);
      setMessages((prev) =>
        prev.map((m, i) =>
          i === msgIndex && m.action
            ? {
                ...m,
                action: { ...m.action, status: decision === "confirm" ? "confirmed" : "rejected" },
                content:
                  m.content +
                  (decision === "confirm"
                    ? m.action.type === "price"
                      ? "\n\n✅ Confirmado — preço atualizado."
                      : m.action.type === "product"
                        ? "\n\n✅ Confirmado — produto criado."
                        : m.action.type === "tutor"
                          ? "\n\n✅ Confirmado — tutor atualizado na ficha."
                          : m.action.type === "quota"
                            ? "\n\n✅ Confirmado — cotas marcadas como pagas."
                            : m.action.type === "quota_bill"
                              ? "\n\n✅ Confirmado — cotas lançadas na conta corrente."
                              : "\n\n✅ Confirmado — o pedido entrou na fila do balcão."
                    : "\n\n🗑️ Cancelado. Não foi registado nada."),
              }
            : m
        )
      );
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: formatApiErrorDetail(e.response?.data?.detail), error: true },
      ]);
    } finally {
      setDeciding(null);
    }
  };

  const openLink = (href) => {
    setOpen(false);
    navigate(href);
  };

  return (
    <>
      <button
        type="button"
        data-testid="lagarto-fab"
        onClick={() => setOpen((v) => !v)}
        title="Lagarto Amarelo · assistente da ARDN"
        className="fixed bottom-5 right-5 z-40 h-14 w-14 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/30 flex items-center justify-center text-2xl border border-amber-300/50"
      >
        {open ? <X size={22} weight="bold" /> : "🦎"}
      </button>

      {open && (
        <div
          data-testid="lagarto-panel"
          className="fixed bottom-24 right-4 z-40 w-[min(92vw,390px)] h-[min(72vh,560px)] bg-slate-900 border border-amber-500/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2 bg-slate-950/60">
            <span className="text-xl">🦎</span>
            <div className="min-w-0">
              <div className="font-outfit font-bold text-amber-300 leading-tight">Lagarto Amarelo</div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                Assistente IA · pedidos e gestão
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="ml-auto p-1.5 rounded bg-slate-800 text-slate-400">
              <X size={14} weight="bold" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2" data-testid="lagarto-messages">
            {messages.map((m, i) => (
              <div key={i} className={`space-y-1.5 ${m.role === "user" ? "ml-8" : "mr-8"}`}>
                <div
                  className={`text-sm rounded-xl px-3 py-2 whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-amber-500 text-slate-950"
                      : m.error
                        ? "bg-rose-500/10 border border-rose-500/30 text-rose-200"
                        : "bg-slate-800/70 text-slate-200"
                  }`}
                >
                  {m.content}
                </div>

                {m.action && (
                  <div
                    data-testid="lagarto-action-card"
                    className={`rounded-xl border px-3 py-2 text-xs space-y-1.5 ${
                      m.action.status === "confirmed"
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : m.action.status === "rejected"
                          ? "border-slate-700 bg-slate-900/60 opacity-70"
                          : "border-amber-500/40 bg-amber-500/10"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-bold text-amber-200">
                      {(() => {
                        const meta = ACTION_LABEL[m.action.type] || ACTION_LABEL.order;
                        const Icon = meta.icon;
                        return <Icon size={13} weight="duotone" />;
                      })()}
                      {ACTION_LABEL[m.action.type]?.label || "Ação"}
                    </div>
                    <div className="text-slate-200">{m.action.summary}</div>
                    <div className="text-[10px] text-slate-400">
                      via Lagarto, a pedido de {m.action.created_by_name || "staff"} ·{" "}
                      {m.action.status === "confirmed" ? "confirmado" : m.action.status === "rejected" ? "cancelado" : "à espera de confirmação"}
                    </div>
                    {m.action.status === "pending" && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          data-testid="lagarto-action-confirm"
                          disabled={!!deciding}
                          onClick={() => decide(i, m.action.id, "confirm")}
                          className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold flex items-center gap-1 disabled:opacity-40"
                        >
                          <Check size={11} weight="bold" /> Confirmar
                        </button>
                        <button
                          type="button"
                          data-testid="lagarto-action-reject"
                          disabled={!!deciding}
                          onClick={() => decide(i, m.action.id, "reject")}
                          className="px-2.5 py-1 rounded bg-slate-800 text-slate-300 font-bold flex items-center gap-1 disabled:opacity-40"
                        >
                          <X size={11} weight="bold" /> Cancelar
                        </button>
                      </div>
                    )}
                    {m.action.status === "confirmed" && m.action.type === "order" && (
                      <button
                        type="button"
                        onClick={() => openLink("/pedidos")}
                        className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
                      >
                        Abrir a fila do balcão <ArrowRight size={11} weight="bold" />
                      </button>
                    )}
                  </div>
                )}

                {m.clientLink && (
                  <button
                    type="button"
                    data-testid="lagarto-client-link"
                    onClick={() => openLink(`/clientes/${m.clientLink.id}`)}
                    className="w-full text-left rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs text-sky-200 hover:bg-sky-500/15 flex items-center gap-2"
                  >
                    <span className="flex-1">
                      Ficha de {m.clientLink.name}
                      {m.clientLink.member_number ? ` · nº ${m.clientLink.member_number}` : ""} · dívida{" "}
                      {Number(m.clientLink.balance || 0).toFixed(2).replace(".", ",")} €
                    </span>
                    <ArrowRight size={12} weight="bold" />
                  </button>
                )}

                {m.request && (
                  <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
                    Pedido enviado ao balcão · {m.request.total?.toFixed?.(2).replace(".", ",")} €
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div className="text-xs text-slate-500 px-1 animate-pulse">O Lagarto Amarelo está a pensar…</div>
            )}
            <div ref={endRef} />
          </div>

          {messages.length <= 1 && (
            <div className="px-3 pb-2 flex flex-wrap gap-1.5">
              {(SUGGESTIONS[scope] || SUGGESTIONS.staff).map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  disabled={busy}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-amber-500/30 text-amber-200/90 hover:bg-amber-500/10 disabled:opacity-40"
                >
                  <Sparkle size={10} weight="fill" className="inline mr-1" />
                  {s}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
            className="p-2.5 border-t border-slate-800 flex items-center gap-2"
          >
            <input
              data-testid="lagarto-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={scope === "socio" ? "Pede algo ao Lagarto…" : "Pergunta ou pede uma ação…"}
              maxLength={1500}
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
            <button
              type="submit"
              data-testid="lagarto-send"
              disabled={busy || !input.trim()}
              className="h-9 w-9 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 flex items-center justify-center"
              title="Enviar"
            >
              <PaperPlaneTilt size={16} weight="fill" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
