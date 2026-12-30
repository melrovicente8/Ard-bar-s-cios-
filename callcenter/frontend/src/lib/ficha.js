import { mascararNumero } from "./numero";

// Campos da ficha de contacto, na ordem usada na app de registo de atendimento.
// O nome do interlocutor e a relação com o TT aparecem em destaque, acima da ficha.
export const FIELDS = [
  { key: "id", label: "ID", text: true },
  { key: "numero_contacto", label: "Nº de contacto", text: true },
  { key: "talkdesk_call_id", label: "ID chamada (Talkdesk)", text: true },
  { key: "validacao_dados", label: "Validação dados/Legitimidade" },
  { key: "bd_actualizada", label: "BD" },
  { key: "custos", label: "Custos" },
  { key: "siga", label: "Siga" },
  { key: "reagendamento_17h", label: "Pos. Reagendamento até 17h" },
  { key: "satisfacao", label: "I.Satisfação" },
  { key: "contacto", label: "Contacto", text: true },
  { key: "motivo", label: "Motivo do contacto", text: true },
];

// Linhas da ficha prontas a colar na app de registo.
export function fichaRows(summary, call) {
  const ficha = summary?.ficha || {};
  return FIELDS.map((field) => {
    let value = ficha[field.key] || "";
    if (field.key === "id") value = call?.id || ficha.id || "";
    // O número vem da Talkdesk e fica sempre mascarado na ficha.
    if (field.key === "numero_contacto") value = mascararNumero(call?.numero_contacto);
    if (field.key === "talkdesk_call_id") value = call?.talkdesk_call_id || "";
    return { ...field, value };
  });
}

// Texto da ficha (com o interlocutor e a relação com o TT) para copiar.
export function fichaText(summary, call) {
  const ficha = summary?.ficha || {};
  if (!ficha.id) return "";
  const nome = ficha.nome_interlocutor || ficha.nome_relacionamento || "";
  const relacao = ficha.relacao_tt || "";
  return [
    `Cliente/interlocutor: ${nome || "—"}${relacao ? ` (${relacao})` : ""}`,
    ...fichaRows(summary, call).map((row) => `${row.label}: ${row.value}`),
  ].join("\n");
}
