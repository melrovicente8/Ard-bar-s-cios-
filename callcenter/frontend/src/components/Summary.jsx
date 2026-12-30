import React, { useState } from "react";
import { Check, ClipboardCopy, FileText } from "lucide-react";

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

// Campos da ficha de contacto, na ordem usada na app de registo de atendimento.
// O nome do interlocutor e a relação com o TT aparecem em destaque, acima da ficha.
const FIELDS = [
  { key: "id", label: "ID", text: true },
  { key: "validacao_dados", label: "Validação dados/Legitimidade" },
  { key: "bd_actualizada", label: "BD" },
  { key: "custos", label: "Custos" },
  { key: "siga", label: "Siga" },
  { key: "reagendamento_17h", label: "Pos. Reagendamento até 17h" },
  { key: "satisfacao", label: "I.Satisfação" },
  { key: "contacto", label: "Contacto", text: true },
  { key: "motivo", label: "Motivo do contacto", text: true },
];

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

export default function Summary({ summary, call }) {
  const [copied, setCopied] = useState(false);
  if (!summary) return null;

  const ficha = summary.ficha || {};
  // O interlocutor pode não ser o titular do contrato (TT): nome e relação sempre em destaque.
  const nome = ficha.nome_interlocutor || ficha.nome_relacionamento || "";
  const relacao = ficha.relacao_tt || "";
  const rows = FIELDS.map((field) => ({
    ...field,
    value: field.key === "id" ? call?.id || ficha.id || "" : ficha[field.key] || "",
  }));

  const plain = ficha.id
    ? [
        `Cliente/interlocutor: ${nome || "—"}${relacao ? ` (${relacao})` : ""}`,
        ...rows.map((row) => `${row.label}: ${row.value}`),
      ].join("\n")
    : [
        summary.resumo,
        summary.pontos_chave?.length ? `\nPontos-chave:\n- ${summary.pontos_chave.join("\n- ")}` : "",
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
            {nome || "Não identificado"}
          </p>
          <p className="text-[11px] text-sky-200 mt-0.5">
            <span className="text-sky-300/70">Relação com o TT:</span>{" "}
            {relacao || "não referida"}
          </p>
        </div>
      )}

      {ficha.id ? (
        <dl className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-950/50">
          {rows.map((row) => (
            <div key={row.key} className="flex items-start justify-between gap-3 px-3 py-1.5">
              <dt className="text-[11px] text-slate-400 shrink-0 pt-0.5">{row.label}</dt>
              <dd className="text-right min-w-0">
                <FichaValue field={row} value={row.value} />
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
          <p className="text-[10px] uppercase tracking-wide text-slate-500 mb-0.5">
            Notas da chamada
          </p>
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
