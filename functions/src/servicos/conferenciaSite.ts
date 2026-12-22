/* =========================================================
   INNIGER - CONFERÊNCIA COM O SITE DO FORNECEDOR

   Somente leitura. Compara o preço e a disponibilidade
   publicados no site da Miess com o cadastro da loja.

   Nunca altera estoque nem preço automaticamente: o
   resultado é apenas exibido ao administrador.

   Quantidades informadas pela Miess não são usadas: a
   API devolve valores fixos (ex.: 99999, 100, 10) que não
   representam estoque real. Só disponibilidade e preço.
========================================================= */

const HOST_MIESS = "www.miess.com.br";
const TIMEOUT_MS = 8000;
const LIMITE_BYTES = 2 * 1024 * 1024;

export interface SituacaoSiteFornecedor {
  readonly nome: string;
  readonly precoCentavos: number;
  readonly disponivel: boolean;
}

export interface SituacaoLojaParaComparacao {
  readonly precoCentavos: number;
  readonly precoPromocionalCentavos: number | null;
  readonly controlaEstoque: boolean;
  readonly estoqueDisponivel: number;
}

export interface ResultadoComparacao {
  readonly site: SituacaoSiteFornecedor;
  readonly loja: {
    readonly precoVendaCentavos: number;
    readonly controlaEstoque: boolean;
    readonly disponivel: boolean;
  };
  readonly diferencas: {
    readonly preco: boolean;
    readonly disponibilidade: boolean;
  };
}

export type ConsultaSiteFornecedor =
  | { readonly situacao: "ok"; readonly site: SituacaoSiteFornecedor }
  | { readonly situacao: "nao_encontrado" }
  | { readonly situacao: "indisponivel" };

/* =========================================================
   LINK DE ORIGEM

   Aceita somente https://(www.)miess.com.br/<slug>/p,
   sem credenciais, porta, busca ou fragmento.
========================================================= */

export function extrairSlugMiess(link: string): string | null {
  let url: URL;

  try {
    url = new URL(link);
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== "" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    return null;
  }

  const host = url.hostname.toLowerCase();

  if (host !== "miess.com.br" && host !== HOST_MIESS) {
    return null;
  }

  const correspondencia = url.pathname
    .replace(/\/+$/, "")
    .match(/^\/([a-z0-9-]{3,200})\/p$/i);

  return correspondencia?.[1]?.toLowerCase() ?? null;
}

/* =========================================================
   INTERPRETAR CATÁLOGO (resposta da API pública)
========================================================= */

function registro(valor: unknown): Record<string, unknown> | null {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor)
    ? (valor as Record<string, unknown>)
    : null;
}

export function interpretarCatalogoMiess(
  corpo: string,
  slug: string,
): SituacaoSiteFornecedor | null {
  let dados: unknown;

  try {
    dados = JSON.parse(corpo);
  } catch {
    return null;
  }

  if (!Array.isArray(dados)) {
    return null;
  }

  const produto = dados
    .map(registro)
    .find(
      (p) =>
        p !== null &&
        typeof p.linkText === "string" &&
        p.linkText.toLowerCase() === slug,
    );

  if (!produto || typeof produto.productName !== "string") {
    return null;
  }

  const itens = Array.isArray(produto.items)
    ? produto.items.map(registro).filter((i): i is Record<string, unknown> => i !== null)
    : [];

  const ofertas = itens.flatMap((item) =>
    Array.isArray(item.sellers)
      ? item.sellers
          .map(registro)
          .filter((v): v is Record<string, unknown> => v !== null)
          .map((v) => registro(v.commertialOffer))
          .filter((o): o is Record<string, unknown> => o !== null)
      : [],
  );

  if (ofertas.length === 0) {
    return null;
  }

  const oferta =
    ofertas.find((o) => typeof o.Price === "number" && o.Price > 0) ?? null;

  const precoCentavos =
    oferta && typeof oferta.Price === "number"
      ? Math.round(oferta.Price * 100)
      : 0;

  return {
    nome: produto.productName,
    precoCentavos,
    disponivel: ofertas.some((o) => o.IsAvailable === true),
  };
}

/* =========================================================
   CONSULTAR O SITE (somente leitura, host fixo)
========================================================= */

export async function consultarSiteMiess(
  slug: string,
): Promise<ConsultaSiteFornecedor> {
  const url =
    `https://${HOST_MIESS}/api/catalog_system/pub/products/search/` +
    `${encodeURIComponent(slug)}/p`;

  let resposta: Response;

  try {
    resposta = await fetch(url, {
      method: "GET",

      headers: {
        Accept: "application/json",
        "User-Agent": "InnigerConferencia/1.0",
      },

      redirect: "error",

      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { situacao: "indisponivel" };
  }

  // A API pública responde 200 ou 206 (conteúdo parcial).
  if (resposta.status !== 200 && resposta.status !== 206) {
    return { situacao: "indisponivel" };
  }

  let corpo: string;

  try {
    corpo = await resposta.text();
  } catch {
    return { situacao: "indisponivel" };
  }

  if (Buffer.byteLength(corpo, "utf8") > LIMITE_BYTES) {
    return { situacao: "indisponivel" };
  }

  const site = interpretarCatalogoMiess(corpo, slug);

  return site
    ? { situacao: "ok", site }
    : { situacao: "nao_encontrado" };
}

/* =========================================================
   COMPARAR (função pura)
========================================================= */

export function compararComSite(
  loja: SituacaoLojaParaComparacao,
  site: SituacaoSiteFornecedor,
): ResultadoComparacao {
  const precoVenda = loja.precoPromocionalCentavos ?? loja.precoCentavos;

  // Produto sem controle de estoque (dropshipping) fica disponível para venda.
  const disponivelLoja = !loja.controlaEstoque || loja.estoqueDisponivel > 0;

  return {
    site,

    loja: {
      precoVendaCentavos: precoVenda,
      controlaEstoque: loja.controlaEstoque,
      disponivel: disponivelLoja,
    },

    diferencas: {
      preco: precoVenda !== site.precoCentavos,
      disponibilidade: disponivelLoja !== site.disponivel,
    },
  };
}
