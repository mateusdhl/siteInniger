/* =========================================================
   INNIGER - SKU AUTOMÁTICO

   Regras puras (sem acesso ao Firestore):

   - Cada categoria tem um código de 3 caracteres (A-Z, 0-9).
   - O SKU do produto é CÓDIGO-000001, CÓDIGO-000002...
   - Produtos sem categoria usam o código GER.
   - Variações recebem o SKU do produto mais os atributos.

   A reserva do número sequencial e a verificação de
   duplicidade acontecem dentro da transação do Firestore
   (ver servicos/skuAutomatico.ts).
========================================================= */

export const CODIGO_CATEGORIA_PADRAO = "GER";

export const TAMANHO_CODIGO_CATEGORIA = 3;

export const NUMERO_SKU_MAXIMO = 999999;

const REGEX_CODIGO_CATEGORIA = /^[A-Z0-9]{3}$/;

const VOGAIS = new Set(["A", "E", "I", "O", "U"]);

/** Remove acentos e tudo que não for letra A-Z, em maiúsculas. */
function letrasMaiusculas(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export function codigoCategoriaValido(valor: string): boolean {
  return REGEX_CODIGO_CATEGORIA.test(valor) && valor !== CODIGO_CATEGORIA_PADRAO;
}

/**
 * Gera um código de 3 letras a partir do nome da categoria,
 * evitando os códigos já ocupados.
 *
 * Ordem de tentativas: primeiras letras; primeiras consoantes;
 * iniciais das palavras; qualquer sequência de 3 letras; por fim,
 * duas letras e um dígito. Retorna null se nada couber.
 */
export function gerarCodigoCategoria(
  nome: string,
  ocupados: ReadonlySet<string>,
): string | null {
  const letras = letrasMaiusculas(nome);

  if (letras.length < 2) return null;

  const candidatos: string[] = [];

  if (letras.length >= 3) candidatos.push(letras.slice(0, 3));

  const consoantes = [...letras].filter((l) => !VOGAIS.has(l)).join("");
  if (consoantes.length >= 3) candidatos.push(consoantes.slice(0, 3));

  const iniciais = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .map((p) => p.replace(/[^A-Z]/g, "")[0])
    .filter((l): l is string => Boolean(l))
    .join("");
  if (iniciais.length >= 3) candidatos.push(iniciais.slice(0, 3));

  for (let i = 0; i + 3 <= letras.length; i++) candidatos.push(letras.slice(i, i + 3));

  for (const candidato of candidatos) {
    if (codigoCategoriaValido(candidato) && !ocupados.has(candidato)) return candidato;
  }

  const base = letras.slice(0, 2).padEnd(2, "X");
  for (let digito = 1; digito <= 9; digito++) {
    const candidato = `${base}${digito}`;
    if (!ocupados.has(candidato)) return candidato;
  }

  return null;
}

/**
 * Escolhe a categoria que define o SKU: a primeira subcategoria
 * selecionada; se não houver, a primeira categoria selecionada.
 * Ignora ids que não existem na lista de categorias.
 */
export function escolherCategoriaParaSku(
  categorias: readonly { id: string; paiId: string | null }[],
  idsSelecionados: readonly string[],
): string | null {
  const existentes = idsSelecionados
    .map((id) => categorias.find((c) => c.id === id))
    .filter((c): c is { id: string; paiId: string | null } => c !== undefined);

  const subcategoria = existentes.find((c) => c.paiId !== null);

  return (subcategoria ?? existentes[0])?.id ?? null;
}

/** CÓDIGO-000001 */
export function formatarSku(codigo: string, numero: number): string {
  if (!Number.isInteger(numero) || numero < 1 || numero > NUMERO_SKU_MAXIMO) {
    throw new Error("Número de SKU fora do intervalo permitido.");
  }

  return `${codigo}-${String(numero).padStart(6, "0")}`;
}

/** Trecho de um atributo para o SKU: "Azul claro" → "AZULCLARO" (até 10 caracteres). */
function trechoAtributo(valor: string): string {
  return letrasMaiusculas(valor).slice(0, 10) || "X";
}

/**
 * SKU de uma variação: SKU do produto + valores dos atributos,
 * na ordem das chaves. Se o resultado já estiver ocupado,
 * acrescenta -2, -3...
 */
export function gerarSkuVariacao(
  skuProduto: string,
  atributos: Readonly<Record<string, string>>,
  ocupados: ReadonlySet<string>,
): string {
  const trechos = Object.values(atributos).map(trechoAtributo);
  const base = [skuProduto, ...(trechos.length > 0 ? trechos : ["1"])].join("-").slice(0, 60);

  if (!ocupados.has(base)) return base;

  for (let n = 2; n < 1000; n++) {
    const candidato = `${base.slice(0, 60 - String(n).length - 1)}-${n}`;
    if (!ocupados.has(candidato)) return candidato;
  }

  throw new Error("Não foi possível gerar um SKU único para a variação.");
}
