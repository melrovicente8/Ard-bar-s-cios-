import { mascararNumero } from "./numero";
import { eAgente } from "./agente";

// Campos da ficha de contacto, na ordem usada na app de registo de atendimento.
// O nome do interlocutor e a relação com o TT aparecem em destaque, acima da ficha.
export const FIELDS = [
  { key: "talkdesk_call_id", label: "ID", text: true },
  { key: "validacao_dados", label: "Validação dados/Legitimidade" },
  { key: "bd_actualizada", label: "BD" },
  { key: "custos", label: "Custos" },
  { key: "siga", label: "Siga" },
  { key: "reagendamento_17h", label: "Pos. Reagendamento até 17h" },
  { key: "satisfacao", label: "I.Satisfação" },
  { key: "contacto", label: "Contacto", text: true },
  { key: "motivo", label: "Motivo do contacto", text: true },
];

// Em Plano de Contingência a ficha leva estes valores fixos.
const CONTINGENCIA = {
  talkdesk_call_id: "P/C",
  validacao_dados: "S",
  bd_actualizada: "P/C",
  custos: "NA",
  siga: "P/C",
  reagendamento_17h: "NA",
  satisfacao: "P/C",
};

// Linhas da ficha prontas a colar na app de registo.
export function fichaRows(summary, call, { contingencia = false } = {}) {
  const ficha = summary?.ficha || {};
  return FIELDS.map((field) => {
    let value = ficha[field.key] || "";
    // O ID é o da chamada na Talkdesk; o número de entrada fica no Contacto.
    if (field.key === "talkdesk_call_id") value = call?.talkdesk_call_id || "";
    if (field.key === "contacto") {
      value = mascararNumero(call?.numero_contacto) || ficha.contacto || "";
    }
    if (contingencia && CONTINGENCIA[field.key]) value = CONTINGENCIA[field.key];
    return { ...field, value };
  });
}

// Texto da ficha (com o interlocutor e a relação com o TT) para copiar.
export function fichaText(summary, call, options) {
  const ficha = summary?.ficha || {};
  if (!ficha.id) return "";
  // Nunca fica «Não identificado»: se a chamada não der o nome, usa-se o titular do Nexus.
  const nomeChamada = ficha.nome_interlocutor || ficha.nome_relacionamento || "";
  const nomeNexus = eAgente(call?.cliente_nome) ? "" : call?.cliente_nome || "";
  const nome = nomeChamada || nomeNexus;
  const relacao =
    ficha.relacao_tt || (!nomeChamada && nome ? "Titular do contrato (TT)" : "");
  return [
    `Nome e relacionamento: ${nome}${relacao ? ` - ${relacao}` : ""}`,
    ...fichaRows(summary, call, options).map((row) => `${row.label}: ${row.value}`),
  ].join("\n");
}
