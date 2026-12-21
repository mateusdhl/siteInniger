/* =========================================================
   UTILITÁRIOS DE TEXTO (slug, busca, máscaras)
========================================================= */

export function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function gerarSlug(valor: string): string {
  return normalizarTexto(valor).replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}

const PALAVRAS_IGNORADAS = new Set(["de", "da", "do", "das", "dos", "e", "com", "para", "em", "a", "o", "as", "os", "um", "uma"]);

/** Tokens únicos usados na busca do catálogo (índice compacto). */
export function termosBusca(...partes: (string | null | undefined)[]): string[] {
  const termos = new Set<string>();
  for (const parte of partes) {
    if (!parte) continue;
    for (const token of normalizarTexto(parte).split(/[\s-]+/)) {
      if (token.length >= 2 && !PALAVRAS_IGNORADAS.has(token)) termos.add(token);
    }
  }
  return [...termos].slice(0, 60);
}

export function mascararEmail(email: string | null | undefined): string {
  if (!email) return "";
  const [usuario, dominio] = email.split("@");
  if (!dominio) return "***";
  return `${usuario.slice(0, 2)}***@${dominio}`;
}

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

/** Valida CPF pelos dígitos verificadores. */
export function cpfValido(valor: string): boolean {
  const cpf = somenteDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (base: number) => {
    let soma = 0;
    for (let i = 0; i < base; i++) soma += Number(cpf[i]) * (base + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function maiorDeIdade(dataNascimentoIso: string, hoje = new Date()): boolean {
  const data = new Date(`${dataNascimentoIso}T12:00:00Z`);
  if (Number.isNaN(data.getTime())) return false;
  const limite = new Date(Date.UTC(hoje.getUTCFullYear() - 18, hoje.getUTCMonth(), hoje.getUTCDate(), 23, 59, 59));
  return data <= limite && data.getUTCFullYear() > 1900;
}

export function formatarCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Escapa texto para uso seguro em HTML (templates de e-mail). */
export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
