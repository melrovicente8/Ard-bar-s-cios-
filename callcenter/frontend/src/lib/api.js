const BASE = "/api";

function errorMessage(data, status) {
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d) => d?.msg || "").join(" ");
  return `Erro ${status}`;
}

// Um pedido que fica pendente (por exemplo durante um reinício da API) não pode
// deixar o ecrã bloqueado à espera para sempre.
const PRAZO = 30000;

async function req(path, options = {}) {
  const { timeout = PRAZO, ...rest } = options;
  const headers =
    rest.body instanceof FormData ? {} : { "Content-Type": "application/json" };
  const controlo = new AbortController();
  const relogio = setTimeout(() => controlo.abort(), timeout);
  try {
    const res = await fetch(BASE + path, { headers, ...rest, signal: controlo.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const erro = new Error(errorMessage(data, res.status));
      // O ecrã distingue «a chamada já não existe» (404) dos outros erros.
      erro.status = res.status;
      throw erro;
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("O servidor não respondeu a tempo. Tenta outra vez.");
    }
    throw err;
  } finally {
    clearTimeout(relogio);
  }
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
  // `ia=auto` usa as regras do OCR e só chama a IA quando elas não chegam.
  lerEcra: (imagem, ia = "auto") => {
    const form = new FormData();
    form.append("imagem", imagem, "separador.jpg");
    // O OCR de um ecrã inteiro pode demorar: mais folga do que os outros pedidos.
    return req(`/cliente/ecra?ia=${ia}`, {
      method: "POST",
      body: form,
      timeout: 60000,
    });
  },
  addTurn: (id, turn) =>
    req(`/calls/${id}/turns`, { method: "POST", body: JSON.stringify(turn) }),
  suggest: (id) => req(`/calls/${id}/suggest`, { method: "POST" }),
  searchKnowledge: (q) => req(`/knowledge?q=${encodeURIComponent(q)}`),
  draftFicha: (id) => req(`/calls/${id}/ficha`, { method: "POST" }),
  endCall: (id) => req(`/calls/${id}/end`, { method: "POST" }),
  deleteCall: (id) => req(`/calls/${id}`, { method: "DELETE" }),
};
