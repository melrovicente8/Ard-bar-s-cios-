import React, { useState } from "react";
import { Check, ClipboardCopy, Eye, EyeOff, FileText } from "lucide-react";
import { fichaText, fichaRows } from "../lib/ficha";
import { copyText } from "../lib/clipboard";
import { eAgente } from "../lib/agente";

const sentimentStyle = {
  positivo: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  neutro: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  negativo: "bg-red-500/15 text-red-300 border-red-500/30",
};

const answerStyle = {
  Sim: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  "Não": "bg-red-500/15 text-red-300 border-red-500/30",
  "Não aplicável": "bg-slate-500/15 text-slate-400 border-slate-600/40",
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

function FichaValue({ field, value }) {
  if (field.text) {
    return (
      <span className={`text-[12px] ${value ? "text-slate-200" : "text-slate-600"}`}>
        {value || "—"}
      </span>
    );
  }
  return (
    <span
      className={`inline-block text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full border ${
        answerStyle[value] || answerStyle["Não aplicável"]
      }`}
    >
      {value || "Não aplicável"}
    </span>
  );
}

export default function Summary({ summary, call, contingencia, onContingencia }) {
  const [copied, setCopied] = useState(false);
  const [notesCopied, setNotesCopied] = useState(false);
  const [showNumber, setShowNumber] = useState(false);
  if (!summary) return null;

  const ficha = summary.ficha || {};
  // O interlocutor pode não ser o titular do contrato (TT): nome e relação sempre em destaque.
  // Nunca fica «Não identificado»: se a chamada não der o nome, usa-se o titular do Nexus.
  const nomeChamada = ficha.nome_interlocutor || ficha.nome_relacionamento || "";
  // O nome do agente (cabeçalho do Nexus/Talkdesk) nunca é o nome do cliente.
  const nomeNexus = eAgente(call?.cliente_nome) ? "" : (call?.cliente_nome || "").trim();
  const nome = nomeChamada || nomeNexus;
  const mesmoNome =
    Boolean(nomeChamada) &&
    Boolean(nomeNexus) &&
    nomeChamada.trim().toLowerCase() === nomeNexus.toLowerCase();
  const relacao =
    ficha.relacao_tt || (nomeNexus && !nomeChamada ? "Titular do contrato (TT)" : "");
  const rows = fichaRows(summary, call, { contingencia });

  const plain = ficha.id
    ? fichaText(summary, call, { contingencia })
    : [
        summary.resumo,
        summary.pontos_chave?.length ? `\nPontos-chave:\n- ${summary.pontos_chave.join("\n- ")}` : "",
        summary.acoes?.length ? `\nAções:\n- ${summary.acoes.join("\n- ")}` : "",
        summary.proximos_passos ? `\nPróximos passos: ${summary.proximos_passos}` : "",
      ]
        .filter(Boolean)
        .join("\n");

  const copy = async () => {
    if (await copyText(plain)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const copyNotes = async () => {
    if (await copyText(summary.resumo)) {
      setNotesCopied(true);
      setTimeout(() => setNotesCopied(false), 1500);
    }
  };

  return (
    <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3">
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-100">Ficha de contacto</h2>
          {summary.sentimento && (
            <span
              className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full border ${
                sentimentStyle[summary.sentimento] || sentimentStyle.neutro
              }`}
            >
              {summary.sentimento}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 shrink-0"
        >
          {copied ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
          {copied ? "Copiado" : "Copiar ficha"}
        </button>
      </div>

      <label className="mb-2 flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={Boolean(contingencia)}
          onChange={(event) => onContingencia?.(event.target.checked)}
          className="w-3 h-3 accent-emerald-500"
        />
        Plano de Contingência (P/C)
      </label>

      {ficha.id && (
        <div className="mb-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-sky-300/80">
            Cliente / interlocutor
          </p>
          <p
            className={`text-[15px] font-semibold leading-tight ${
              nome ? "text-slate-50" : "text-slate-500"
            }`}
          >
            {nome || "—"}
          </p>
          <p className="text-[11px] text-sky-200 mt-0.5">
            <span className="text-sky-300/70">Relação com o TT:</span>{" "}
            {relacao || "não referida"}
          </p>
          {/* Dados lidos do Nexus: completam a ficha com o titular, o PN e a morada. */}
          {((nomeNexus && !mesmoNome) || call?.cliente_pn || call?.cliente_morada) && (
            <div className="mt-1.5 space-y-0.5 text-[11px] text-sky-200/90">
              {nomeNexus && !mesmoNome && (
                <p>
                  <span className="text-sky-300/70">Titular:</span> {nomeNexus}
                </p>
              )}
              {call?.cliente_pn && (
                <p>
                  <span className="text-sky-300/70">PN:</span>{" "}
                  <span className="font-mono">{call.cliente_pn}</span>
                </p>
              )}
              {call?.cliente_morada && <p className="truncate">{call.cliente_morada}</p>}
            </div>
          )}
        </div>
      )}

      {ficha.id ? (
        <dl className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/50">
          {rows.map((row) => (
            <div key={row.key} className="flex items-start justify-between gap-3 px-3 py-1.5">
              <dt className="text-[11px] text-slate-400 shrink-0 pt-0.5">{row.label}</dt>
              <dd className="text-right min-w-0">
                {row.key === "contacto" && call?.numero_contacto ? (
                  <span className="inline-flex items-center gap-1">
                    <span className="font-mono text-[12px] text-slate-200">
                      {showNumber ? call.numero_contacto : row.value}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNumber((value) => !value)}
                      title={showNumber ? "Esconder o número" : "Ver o número completo"}
                      aria-label={showNumber ? "Esconder o número" : "Ver o número completo"}
                      className="rounded p-0.5 text-slate-500 hover:text-slate-200"
                    >
                      {showNumber ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    </button>
                  </span>
                ) : (
                  <FichaValue field={row} value={row.value} />
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <p className="text-sm text-slate-200 leading-relaxed">{summary.resumo}</p>
          <div className="mt-3 space-y-3">
            <List title="Pontos-chave" items={summary.pontos_chave} />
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
        </>
      )}

      {ficha.id && summary.resumo && (
        <div className="mt-3 rounded-xl bg-slate-950/60 border border-slate-800 px-3 py-2">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-500">
              Notas da chamada
            </p>
            <button
              type="button"
              onClick={copyNotes}
              title="Copiar as notas da chamada"
              aria-label="Copiar as notas da chamada"
              className="rounded p-0.5 text-slate-500 hover:text-slate-200"
            >
              {notesCopied ? <Check className="w-3 h-3" /> : <ClipboardCopy className="w-3 h-3" />}
            </button>
          </div>
          <p className="text-[12px] text-slate-200 leading-relaxed">{summary.resumo}</p>
        </div>
      )}

      {summary.referencias?.length > 0 && (
        <p className="mt-2 text-[10px] text-slate-500 leading-snug" title={summary.referencias.join(" · ")}>
          Bibliografia: {summary.referencias.join(" · ")}
        </p>
      )}
    </section>
  );
}
