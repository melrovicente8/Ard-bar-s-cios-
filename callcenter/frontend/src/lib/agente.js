// Nome do próprio agente. Aparece no cabeçalho do Nexus e da Talkdesk (utilizador com
// sessão iniciada) e por isso não pode ser confundido com o cliente da chamada.
const CHAVE = "cc_agente";

export function lerAgente() {
  try {
    return (localStorage.getItem(CHAVE) || "").trim();
  } catch {
    return "";
  }
}

export function guardarAgente(nome) {
  try {
    localStorage.setItem(CHAVE, (nome || "").trim());
  } catch {
    /* sem armazenamento: o nome fica só nesta sessão */
  }
}

function palavras(valor) {
  return (valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

// «David Vicente» e «DAVID ALEXANDRE VICENTE. AFONSO. MARQUES.» são a mesma pessoa.
// Um nome com uma só palavra («David») não chega para o dar como o agente.
export function mesmoNome(a, b) {
  const x = palavras(a);
  const y = palavras(b);
  if (x.length < 2 || y.length < 2) return false;
  const menor = x.length <= y.length ? x : y;
  const maior = menor === x ? y : x;
  return menor.every((palavra) => maior.includes(palavra));
}

export function eAgente(nome) {
  const agente = lerAgente();
  return Boolean(agente) && mesmoNome(nome, agente);
}
