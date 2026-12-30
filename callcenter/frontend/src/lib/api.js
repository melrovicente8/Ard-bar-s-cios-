const BASE = "/api";

function errorMessage(data, status) {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d) => d?.msg || "").join(" ");
  return `Erro ${status}`;
}

async function req(path, options = {}) {
  const headers =
    options.body instanceof FormData ? {} : { "Content-Type": "application/json" };
  const res = await fetch(BASE + path, { headers, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorMessage(data, res.status));
  return data;
}

export const api = {
  health: () => req("/health"),
  listCalls: () => req("/calls"),
  getCall: (id) => req(`/calls/${id}`),
  startCall: (payload) =>
    req("/calls", { method: "POST", body: JSON.stringify(payload) }),
  setIdentificacao: (id, payload) =>
    req(`/calls/${id}/identificacao`, { method: "PATCH", body: JSON.stringify(payload) }),
  setCliente: (id, payload) =>
    req(`/calls/${id}/cliente`, { method: "PATCH", body: JSON.stringify(payload) }),
  extrairCliente: (texto) =>
    req("/cliente/extrair", { method: "POST", body: JSON.stringify({ texto }) }),
  lerEcra: (imagem, ia = true) => {
    const form = new FormData();
    form.append("imagem", imagem, "separador.jpg");
    return req(`/cliente/ecra?ia=${ia ? 1 : 0}`, { method: "POST", body: form });
  },
  addTurn: (id, turn) =>
    req(`/calls/${id}/turns`, { method: "POST", body: JSON.stringify(turn) }),
  suggest: (id) => req(`/calls/${id}/suggest`, { method: "POST" }),
  searchKnowledge: (q) => req(`/knowledge?q=${encodeURIComponent(q)}`),
  draftFicha: (id) => req(`/calls/${id}/ficha`, { method: "POST" }),
  endCall: (id) => req(`/calls/${id}/end`, { method: "POST" }),
  deleteCall: (id) => req(`/calls/${id}`, { method: "DELETE" }),
};
