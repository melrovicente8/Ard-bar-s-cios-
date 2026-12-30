// Número de contacto mascarado: só os primeiros 3 e os últimos 2 dígitos ficam visíveis.
// O número completo continua guardado na chamada e pode ser visto a pedido.
export function mascararNumero(valor) {
  const texto = (valor || "").trim();
  if (!texto) return "";
  const prefixo = texto.startsWith("+") ? "+" : "";
  const digitos = texto.replace(/\D/g, "");
  if (digitos.length <= 5) return prefixo + digitos;
  return `${prefixo}${digitos.slice(0, 3)}${"•".repeat(digitos.length - 5)}${digitos.slice(-2)}`;
}
