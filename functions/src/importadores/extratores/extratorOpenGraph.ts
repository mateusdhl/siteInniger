/* =========================================================
   INNIGER — EXTRATOR OPEN GRAPH

   Extrator genérico de metadados HTML.

   Responsabilidades:
   - Extrair propriedades Open Graph.
   - Extrair metadados comerciais de produtos.
   - Identificar imagens.
   - Identificar URL canônica.
   - Extrair metadados SEO complementares.
   - Limitar o processamento de conteúdo externo.

   Não realiza:
   - Requisições HTTP.
   - Execução de JavaScript.
   - Download de imagens.
   - Gravações no Firestore.
   - Cadastro automático de produtos.
========================================================= */

/* =========================================================
   LIMITES DE SEGURANÇA
========================================================= */

const LIMITES_OPEN_GRAPH = Object.freeze({
  maximoBytesHtml: 2 * 1024 * 1024,

  maximoTags: 1000,

  maximoMetadados: 300,

  maximoAtributosPorTag: 30,

  maximoCaracteresTag: 32000,

  maximoValoresPorPropriedade: 30,

  maximoImagens: 30,

  maximoTexto: 20000,

  maximoTitulo: 500,

  maximoUrl: 2048,

  maximoPalavrasChave: 50,
});

/* =========================================================
   TIPOS PÚBLICOS
========================================================= */

export interface ImagemOpenGraph {
  readonly url: string;

  readonly urlSegura: string | null;

  readonly descricao: string | null;

  readonly tipoConteudo: string | null;

  readonly largura: number | null;

  readonly altura: number | null;
}

export interface PrecoOpenGraph {
  readonly valor: string | null;

  readonly moeda: string | null;
}

export interface ProdutoOpenGraph {
  readonly titulo: string | null;

  readonly descricao: string | null;

  readonly nomeSite: string | null;

  readonly tipo: string | null;

  readonly idioma: string | null;

  readonly url: string | null;

  readonly urlCanonica: string | null;

  readonly marca: string | null;

  readonly fabricante: string | null;

  readonly categoria: string | null;

  readonly sku: string | null;

  readonly gtin: string | null;

  readonly disponibilidade: string | null;

  readonly condicao: string | null;

  readonly material: string | null;

  readonly cor: string | null;

  readonly tamanho: string | null;

  readonly preco: PrecoOpenGraph;

  readonly precoOriginal: PrecoOpenGraph;

  readonly precoPromocional: PrecoOpenGraph;

  readonly imagens: readonly ImagemOpenGraph[];

  readonly palavrasChave: readonly string[];

  readonly tituloSeo: string | null;

  readonly descricaoSeo: string | null;
}

export interface ResultadoExtracaoOpenGraph {
  readonly produto: ProdutoOpenGraph | null;

  readonly metadadosEncontrados: number;

  readonly propriedadesEncontradas: number;

  readonly possuiOpenGraph: boolean;

  readonly possuiMetadadosProduto: boolean;

  readonly limiteAtingido: boolean;

  readonly avisos: readonly string[];
}

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface ImagemEmConstrucao {
  url: string;

  urlSegura: string | null;

  descricao: string | null;

  tipoConteudo: string | null;

  largura: number | null;

  altura: number | null;
}

interface ControleExtracao {
  tagsProcessadas: number;

  metadadosEncontrados: number;

  limiteAtingido: boolean;
}

interface MetadadoHtml {
  propriedade: string;

  conteudo: string;
}

/* =========================================================
   ENTIDADES HTML SUPORTADAS
========================================================= */

const ENTIDADES_HTML: Readonly<
  Record<string, string>
> = Object.freeze({
  amp: "&",
  quot: "\"",
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
  cent: "¢",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  deg: "°",
  times: "×",
  bull: "•",

  aacute: "á",
  agrave: "à",
  acirc: "â",
  atilde: "ã",
  auml: "ä",

  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",

  iacute: "í",
  igrave: "ì",
  icirc: "î",
  iuml: "ï",

  oacute: "ó",
  ograve: "ò",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",

  uacute: "ú",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",

  ccedil: "ç",
  ntilde: "ñ",

  Aacute: "Á",
  Agrave: "À",
  Acirc: "Â",
  Atilde: "Ã",
  Auml: "Ä",

  Eacute: "É",
  Egrave: "È",
  Ecirc: "Ê",
  Euml: "Ë",

  Iacute: "Í",
  Igrave: "Ì",
  Icirc: "Î",
  Iuml: "Ï",

  Oacute: "Ó",
  Ograve: "Ò",
  Ocirc: "Ô",
  Otilde: "Õ",
  Ouml: "Ö",

  Uacute: "Ú",
  Ugrave: "Ù",
  Ucirc: "Û",
  Uuml: "Ü",

  Ccedil: "Ç",
  Ntilde: "Ñ",
});

/* =========================================================
   DECODIFICAR ENTIDADES HTML

   O resultado continua sendo conteúdo não confiável.

   Deve ser renderizado como texto, nunca como
   HTML executável.
========================================================= */

function decodificarEntidadesHtml(
  texto: string,
): string {
  return texto.replace(
    /&(#x[0-9a-fA-F]{1,8}|#\d{1,8}|[a-zA-Z][a-zA-Z0-9]{0,31});/g,

    (original: string, entidade: string) => {
      if (entidade.startsWith("#")) {
        const hexadecimal =
          entidade.startsWith("#x");

        const codigo = Number.parseInt(
          entidade.slice(
            hexadecimal ? 2 : 1,
          ),

          hexadecimal ? 16 : 10,
        );

        if (
          !Number.isInteger(codigo) ||
          codigo <= 0 ||
          codigo > 0x10FFFF ||
          (
            codigo >= 0xD800 &&
            codigo <= 0xDFFF
          )
        ) {
          return original;
        }

        return String.fromCodePoint(codigo);
      }

      if (
        Object.prototype.hasOwnProperty.call(
          ENTIDADES_HTML,

          entidade,
        )
      ) {
        return ENTIDADES_HTML[entidade];
      }

      return original;
    },
  );
}

/* =========================================================
   NORMALIZAR TEXTO
========================================================= */

function normalizarTexto(
  valor: unknown,

  limite: number =
    LIMITES_OPEN_GRAPH.maximoTexto,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const texto = decodificarEntidadesHtml(
    valor.slice(0, limite * 2),
  )
    .replace(
      // eslint-disable-next-line no-control-regex -- Remove caracteres de controle durante a sanitização.
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,

      "",
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limite);

  return texto || null;
}

/* =========================================================
   NORMALIZIZAR PROPRIEDADE
========================================================= */

function normalizarPropriedade(
  valor: string,
): string | null {
  const propriedade = valor
    .trim()
    .toLowerCase();

  if (
    propriedade.length === 0 ||
    propriedade.length > 150 ||
    !/^[a-z0-9_:.-]+$/.test(propriedade)
  ) {
    return null;
  }

  return propriedade;
}

/* =========================================================
   NORMALIZAR URL

   Validação exclusivamente sintática.

   Não representa autorização para acessar
   ou baixar o conteúdo dessa URL.
========================================================= */

function normalizarUrl(
  valor: string | null,

  urlBase: string,
): string | null {
  if (
    !valor ||
    valor.length >
      LIMITES_OPEN_GRAPH.maximoUrl
  ) {
    return null;
  }

  // eslint-disable-next-line no-control-regex -- Rejeita URLs com caracteres de controle e espaços.
  if (/[\u0000-\u0020\u007F]/.test(valor)) {
    return null;
  }

  try {
    const url = new URL(
      valor,

      urlBase,
    );

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      (url.port && url.port !== "443")
    ) {
      return null;
    }

    url.hash = "";

    if (
      url.href.length >
        LIMITES_OPEN_GRAPH.maximoUrl
    ) {
      return null;
    }

    return url.href;

  } catch {
    return null;
  }
}

/* =========================================================
   NORMALIZAR PREÇO

   Preserva o valor decimal como texto.

   Não considera automaticamente o preço
   anunciado como custo de aquisição.
========================================================= */

function normalizarPreco(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  const preco = valor
    .trim()
    .replace(",", ".");

  if (
    preco.length > 30 ||
    !/^\d+(?:\.\d+)?$/.test(preco)
  ) {
    return null;
  }

  return preco;
}

/* =========================================================
   NORMALIZAR MOEDA
========================================================= */

function normalizarMoeda(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  const moeda = valor
    .trim()
    .toUpperCase();

  return /^[A-Z]{3}$/.test(moeda)
    ? moeda
    : null;
}

/* =========================================================
   NORMALIZAR NÚMERO INTEIRO POSITIVO
========================================================= */

function normalizarInteiroPositivo(
  valor: string | null,
): number | null {
  if (
    !valor ||
    !/^\d{1,10}$/.test(valor)
  ) {
    return null;
  }

  const numero = Number(valor);

  if (
    !Number.isSafeInteger(numero) ||
    numero <= 0
  ) {
    return null;
  }

  return numero;
}

/* =========================================================
   NORMALIZAR GTIN
========================================================= */

function normalizarGtin(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  return /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/
    .test(valor)

    ? valor

    : null;
}

/* =========================================================
   NORMALIZAR TIPO DE IMAGEM
========================================================= */

function normalizarTipoImagem(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  const tipo = valor
    .trim()
    .toLowerCase();

  const tiposPermitidos = new Set([
    "image/jpeg",

    "image/png",

    "image/webp",

    "image/avif",

    "image/gif",
  ]);

  return tiposPermitidos.has(tipo)
    ? tipo
    : null;
}

/* =========================================================
   EXTRAIR ATRIBUTOS HTML

   Utiliza Map para evitar propriedades especiais
   de objetos provenientes de conteúdo externo.
========================================================= */

function extrairAtributos(
  conteudo: string,
): Map<string, string> {
  const atributos =
    new Map<string, string>();

  if (
    conteudo.length >
      LIMITES_OPEN_GRAPH.maximoCaracteresTag
  ) {
    return atributos;
  }

  const expressao =
    /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let processados = 0;

  for (
    const correspondencia of conteudo.matchAll(
      expressao,
    )
  ) {
    processados++;

    if (
      processados >
        LIMITES_OPEN_GRAPH.maximoAtributosPorTag
    ) {
      break;
    }

    const nome =
      correspondencia[1].toLowerCase();

    if (atributos.has(nome)) {
      continue;
    }

    const valor =
      correspondencia[2] ??
      correspondencia[3] ??
      correspondencia[4] ??
      "";

    atributos.set(nome, valor);
  }

  return atributos;
}

/* =========================================================
   REMOVER BLOCOS NÃO RELEVANTES

   Não executa nenhum conteúdo.

   Evita interpretar metatags presentes dentro
   de comentários, scripts e estilos.
========================================================= */

function prepararHtml(
  html: string,
): string {
  return html
    .replace(
      /<!--[\s\S]*?(?:-->|$)/g,

      "",
    )
    .replace(
      /<(script|style|template|textarea|noscript)\b(?:"[^"]*"|'[^']*'|[^"'<>])*>[\s\S]*?(?:<\/\1\s*>|$)/gi,

      "",
    );
}

/* =========================================================
   OBTER CABEÇALHO HTML
========================================================= */

function obterCabecalhoHtml(
  html: string,
): string {
  const preparado = prepararHtml(html);

  const cabecalho = preparado.match(
    /<head\b[^>]*>([\s\S]*?)<\/head\s*>/i,
  );

  if (cabecalho?.[1] !== undefined) {
    return cabecalho[1];
  }

  return preparado;
}

/* =========================================================
   EXTRAIR METADADOS HTML
========================================================= */

function extrairMetadados(
  html: string,

  controle: ControleExtracao,
): MetadadoHtml[] {
  const metadados: MetadadoHtml[] = [];

  const expressao =
    /<meta\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    controle.tagsProcessadas++;

    if (
      controle.tagsProcessadas >
        LIMITES_OPEN_GRAPH.maximoTags ||

      metadados.length >=
        LIMITES_OPEN_GRAPH.maximoMetadados
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const atributos = extrairAtributos(
      correspondencia[1] ?? "",
    );

    const propriedadeBruta =
      atributos.get("property") ??
      atributos.get("name") ??
      atributos.get("itemprop");

    if (!propriedadeBruta) {
      continue;
    }

    const propriedade =
      normalizarPropriedade(
        propriedadeBruta,
      );

    const conteudo = normalizarTexto(
      atributos.get("content"),
    );

    if (
      !propriedade ||
      !conteudo
    ) {
      continue;
    }

    metadados.push({
      propriedade,

      conteudo,
    });

    controle.metadadosEncontrados++;
  }

  return metadados;
}

/* =========================================================
   INDEXAR METADADOS
========================================================= */

function indexarMetadados(
  metadados: readonly MetadadoHtml[],

  controle: ControleExtracao,
): Map<string, string[]> {
  const indice =
    new Map<string, string[]>();

  for (const metadado of metadados) {
    const valores =
      indice.get(metadado.propriedade) ??
      [];

    if (
      valores.length >=
        LIMITES_OPEN_GRAPH
          .maximoValoresPorPropriedade
    ) {
      controle.limiteAtingido = true;

      continue;
    }

    if (!valores.includes(metadado.conteudo)) {
      valores.push(metadado.conteudo);
    }

    indice.set(
      metadado.propriedade,

      valores,
    );
  }

  return indice;
}

/* =========================================================
   OBTER PRIMEIRO VALOR DISPONÍVEL

   A ordem das propriedades define a prioridade.
========================================================= */

function obterValor(
  indice: Map<string, string[]>,

  propriedades: readonly string[],
): string | null {
  for (const propriedade of propriedades) {
    const valores = indice.get(propriedade);

    const valor = valores?.[0];

    if (valor) {
      return valor;
    }
  }

  return null;
}

/* =========================================================
   EXTRAIR TÍTULO HTML
========================================================= */

function extrairTituloHtml(
  html: string,
): string | null {
  const resultado = html.match(
    /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i,
  );

  if (!resultado?.[1]) {
    return null;
  }

  return normalizarTexto(
    resultado[1],

    LIMITES_OPEN_GRAPH.maximoTitulo,
  );
}

/* =========================================================
   EXTRAIR URL CANÔNICA
========================================================= */

function extrairUrlCanonica(
  html: string,

  urlBase: string,

  controle: ControleExtracao,
): string | null {
  const expressao =
    /<link\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    controle.tagsProcessadas++;

    if (
      controle.tagsProcessadas >
        LIMITES_OPEN_GRAPH.maximoTags
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const atributos = extrairAtributos(
      correspondencia[1] ?? "",
    );

    const rel = (
      atributos.get("rel") ?? ""
    )
      .trim()
      .toLowerCase()
      .split(/\s+/);

    if (!rel.includes("canonical")) {
      continue;
    }

    const href = normalizarTexto(
      atributos.get("href"),

      LIMITES_OPEN_GRAPH.maximoUrl,
    );

    const url = normalizarUrl(
      href,

      urlBase,
    );

    if (url) {
      return url;
    }
  }

  return null;
}

/* =========================================================
   CRIAR ESTRUTURA DE IMAGEM
========================================================= */

function criarImagem(
  url: string,
): ImagemEmConstrucao {
  return {
    url,

    urlSegura: null,

    descricao: null,

    tipoConteudo: null,

    largura: null,

    altura: null,
  };
}

/* =========================================================
   EXTRAIR IMAGENS OPEN GRAPH

   Preserva a associação entre uma imagem
   e suas propriedades complementares.
========================================================= */

function extrairImagens(
  metadados: readonly MetadadoHtml[],

  urlBase: string,

  controle: ControleExtracao,
): ImagemOpenGraph[] {
  const imagens: ImagemEmConstrucao[] = [];

  const urlsRegistradas =
    new Map<string, ImagemEmConstrucao>();

  let imagemAtual:
    ImagemEmConstrucao | null = null;

  function adicionarImagem(
    valor: string,
  ): ImagemEmConstrucao | null {
    const url = normalizarUrl(
      valor,

      urlBase,
    );

    if (!url) {
      return null;
    }

    const existente =
      urlsRegistradas.get(url);

    if (existente) {
      return existente;
    }

    if (
      imagens.length >=
        LIMITES_OPEN_GRAPH.maximoImagens
    ) {
      controle.limiteAtingido = true;

      return null;
    }

    const imagem = criarImagem(url);

    imagens.push(imagem);

    urlsRegistradas.set(
      url,

      imagem,
    );

    return imagem;
  }

  /* =======================================================
     PRIMEIRA FONTE: OPEN GRAPH
  ======================================================= */

  for (const metadado of metadados) {
    const {
      propriedade,
      conteudo,
    } = metadado;

    if (
      propriedade === "og:image" ||
      propriedade === "og:image:url"
    ) {
      imagemAtual =
        adicionarImagem(conteudo);

      continue;
    }

    if (
      propriedade === "og:image:secure_url"
    ) {
      const urlSegura = normalizarUrl(
        conteudo,

        urlBase,
      );

      if (!urlSegura) {
        continue;
      }

      if (!imagemAtual) {
        imagemAtual =
          adicionarImagem(urlSegura);
      }

      if (imagemAtual) {
        imagemAtual.urlSegura =
          urlSegura;
      }

      continue;
    }

    if (!imagemAtual) {
      continue;
    }

    switch (propriedade) {
      case "og:image:alt":
        imagemAtual.descricao =
          conteudo.slice(0, 500);

        break;

      case "og:image:type":
        imagemAtual.tipoConteudo =
          normalizarTipoImagem(conteudo);

        break;

      case "og:image:width":
        imagemAtual.largura =
          normalizarInteiroPositivo(
            conteudo,
          );

        break;

      case "og:image:height":
        imagemAtual.altura =
          normalizarInteiroPositivo(
            conteudo,
          );

        break;
    }
  }

  /* =======================================================
     FONTES COMPLEMENTARES
  ======================================================= */

  for (const metadado of metadados) {
    if (
      metadado.propriedade ===
        "twitter:image" ||

      metadado.propriedade ===
        "twitter:image:src" ||

      metadado.propriedade ===
        "image" ||

      metadado.propriedade ===
        "thumbnailurl"
    ) {
      adicionarImagem(
        metadado.conteudo,
      );
    }
  }

  return imagens;
}

/* =========================================================
   EXTRAIR PALAVRAS-CHAVE
========================================================= */

function extrairPalavrasChave(
  indice: Map<string, string[]>,
): string[] {
  const palavras = new Set<string>();

  const valores =
    indice.get("keywords") ?? [];

  for (const valor of valores) {
    for (const parte of valor.split(",")) {
      const palavra = parte
        .trim()
        .slice(0, 100);

      if (!palavra) {
        continue;
      }

      palavras.add(palavra);

      if (
        palavras.size >=
          LIMITES_OPEN_GRAPH
            .maximoPalavrasChave
      ) {
        return [...palavras];
      }
    }
  }

  return [...palavras];
}

/* =========================================================
   EXTRAIR PREÇO ATUAL
========================================================= */

function extrairPrecoAtual(
  indice: Map<string, string[]>,
): PrecoOpenGraph {
  return {
    valor: normalizarPreco(
      obterValor(
        indice,

        [
          "product:price:amount",

          "og:price:amount",

          "price",
        ],
      ),
    ),

    moeda: normalizarMoeda(
      obterValor(
        indice,

        [
          "product:price:currency",

          "og:price:currency",

          "pricecurrency",
        ],
      ),
    ),
  };
}

/* =========================================================
   EXTRAIR PREÇO ORIGINAL
========================================================= */

function extrairPrecoOriginal(
  indice: Map<string, string[]>,
): PrecoOpenGraph {
  return {
    valor: normalizarPreco(
      obterValor(
        indice,

        [
          "product:original_price:amount",

          "og:original_price:amount",
        ],
      ),
    ),

    moeda: normalizarMoeda(
      obterValor(
        indice,

        [
          "product:original_price:currency",

          "og:original_price:currency",
        ],
      ),
    ),
  };
}

/* =========================================================
   EXTRAIR PREÇO PROMOCIONAL
========================================================= */

function extrairPrecoPromocional(
  indice: Map<string, string[]>,
): PrecoOpenGraph {
  return {
    valor: normalizarPreco(
      obterValor(
        indice,

        [
          "product:sale_price:amount",

          "og:sale_price:amount",
        ],
      ),
    ),

    moeda: normalizarMoeda(
      obterValor(
        indice,

        [
          "product:sale_price:currency",

          "og:sale_price:currency",
        ],
      ),
    ),
  };
}

/* =========================================================
   CRIAR RESULTADO VAZIO
========================================================= */

function criarResultadoVazio(
  mensagem: string,

  limiteAtingido = false,
): ResultadoExtracaoOpenGraph {
  return {
    produto: null,

    metadadosEncontrados: 0,

    propriedadesEncontradas: 0,

    possuiOpenGraph: false,

    possuiMetadadosProduto: false,

    limiteAtingido,

    avisos: [mensagem],
  };
}

/* =========================================================
   EXTRATOR PRINCIPAL OPEN GRAPH
========================================================= */

export function extrairOpenGraph(
  html: string,

  urlBase: string,
): ResultadoExtracaoOpenGraph {

  /* =======================================================
     VALIDAR CONTEÚDO RECEBIDO
  ======================================================= */

  if (
    typeof html !== "string" ||
    html.trim().length === 0
  ) {
    return criarResultadoVazio(
      "Nenhum conteúdo HTML foi recebido.",
    );
  }

  if (
    Buffer.byteLength(html, "utf8") >
      LIMITES_OPEN_GRAPH.maximoBytesHtml
  ) {
    return criarResultadoVazio(
      "O HTML excede o limite permitido.",

      true,
    );
  }

  /* =======================================================
     VALIDAR URL BASE
  ======================================================= */

  try {
    const base = new URL(urlBase);

    if (
      base.protocol !== "https:" ||
      base.username ||
      base.password ||
      (base.port && base.port !== "443")
    ) {
      throw new Error("URL inválida.");
    }

  } catch {
    return criarResultadoVazio(
      "A URL base do fornecedor é inválida.",
    );
  }

  /* =======================================================
     PREPARAR CONTROLE DE EXTRAÇÃO
  ======================================================= */

  const controle: ControleExtracao = {
    tagsProcessadas: 0,

    metadadosEncontrados: 0,

    limiteAtingido: false,
  };

  const avisos: string[] = [];

  /* =======================================================
     EXTRAIR E INDEXAR METADADOS
  ======================================================= */

  const cabecalho =
    obterCabecalhoHtml(html);

  const metadados = extrairMetadados(
    cabecalho,

    controle,
  );

  const indice = indexarMetadados(
    metadados,

    controle,
  );

  /* =======================================================
     IDENTIFICAR FORMATOS DISPONÍVEIS
  ======================================================= */

  const propriedades = [
    ...indice.keys(),
  ];

  const possuiOpenGraph =
    propriedades.some(
      (propriedade) =>
        propriedade.startsWith("og:"),
    );

  const possuiMetadadosProduto =
    propriedades.some(
      (propriedade) =>
        propriedade.startsWith("product:") ||

        propriedade.startsWith("og:price:"),
    ) ||

    obterValor(
      indice,

      ["og:type"],
    )?.toLowerCase() === "product";

  /* =======================================================
     EXTRAIR TÍTULOS E DESCRIÇÕES
  ======================================================= */

  const tituloHtml =
    extrairTituloHtml(cabecalho);

  const titulo = obterValor(
    indice,

    [
      "og:title",

      "twitter:title",

      "name",

      "title",
    ],
  ) ?? tituloHtml;

  const descricao = obterValor(
    indice,

    [
      "og:description",

      "twitter:description",

      "description",
    ],
  );

  /* =======================================================
     EXTRAIR IMAGENS
  ======================================================= */

  const imagens = extrairImagens(
    metadados,

    urlBase,

    controle,
  );

  /* =======================================================
     EXTRAIR PREÇOS
  ======================================================= */

  const preco =
    extrairPrecoAtual(indice);

  const precoOriginal =
    extrairPrecoOriginal(indice);

  const precoPromocional =
    extrairPrecoPromocional(indice);

  /* =======================================================
     CONSTRUIR RESULTADO PADRONIZADO
  ======================================================= */

  const produto: ProdutoOpenGraph = {
    titulo:
      titulo?.slice(
        0,

        LIMITES_OPEN_GRAPH.maximoTitulo,
      ) ?? null,

    descricao,

    nomeSite: obterValor(
      indice,

      ["og:site_name"],
    ),

    tipo: obterValor(
      indice,

      ["og:type"],
    ),

    idioma: obterValor(
      indice,

      [
        "og:locale",

        "language",
      ],
    ),

    url: normalizarUrl(
      obterValor(
        indice,

        ["og:url"],
      ),

      urlBase,
    ),

    urlCanonica: extrairUrlCanonica(
      cabecalho,

      urlBase,

      controle,
    ),

    marca: obterValor(
      indice,

      [
        "product:brand",

        "og:brand",

        "brand",
      ],
    ),

    fabricante: obterValor(
      indice,

      [
        "product:manufacturer",

        "manufacturer",
      ],
    ),

    categoria: obterValor(
      indice,

      [
        "product:category",

        "og:category",

        "category",
      ],
    ),

    sku: obterValor(
      indice,

      [
        "product:retailer_item_id",

        "product:sku",

        "sku",
      ],
    ),

    gtin: normalizarGtin(
      obterValor(
        indice,

        [
          "product:gtin",

          "product:gtin14",

          "product:gtin13",

          "gtin",

          "gtin14",

          "gtin13",

          "gtin12",

          "gtin8",
        ],
      ),
    ),

    disponibilidade: obterValor(
      indice,

      [
        "product:availability",

        "og:availability",

        "availability",
      ],
    ),

    condicao: obterValor(
      indice,

      [
        "product:condition",

        "og:condition",

        "itemcondition",
      ],
    ),

    material: obterValor(
      indice,

      [
        "product:material",

        "material",
      ],
    ),

    cor: obterValor(
      indice,

      [
        "product:color",

        "color",
      ],
    ),

    tamanho: obterValor(
      indice,

      [
        "product:size",

        "size",
      ],
    ),

    preco,

    precoOriginal,

    precoPromocional,

    imagens,

    palavrasChave:
      extrairPalavrasChave(indice),

    tituloSeo:
      tituloHtml ??

      obterValor(
        indice,

        ["title"],
      ),

    descricaoSeo: obterValor(
      indice,

      ["description"],
    ),
  };

  /* =======================================================
     GERAR AVISOS
  ======================================================= */

  if (!possuiOpenGraph) {
    avisos.push(
      "A página não possui propriedades Open Graph identificadas.",
    );
  }

  if (!possuiMetadadosProduto) {
    avisos.push(
      "Não foram identificados metadados comerciais específicos de produto.",
    );
  }

  if (!produto.titulo) {
    avisos.push(
      "O título do produto não foi encontrado.",
    );
  }

  if (!produto.descricao) {
    avisos.push(
      "A descrição do produto não foi encontrada.",
    );
  }

  if (produto.imagens.length === 0) {
    avisos.push(
      "Nenhuma imagem foi identificada nos metadados.",
    );
  }

  if (!produto.preco.valor) {
    avisos.push(
      "O preço atual não foi encontrado.",
    );
  }

  if (controle.limiteAtingido) {
    avisos.push(
      "Um limite de processamento foi atingido. Os dados podem estar incompletos.",
    );
  }

  /* =======================================================
     VERIFICAR EXISTÊNCIA DE DADOS ÚTEIS
  ======================================================= */

  const possuiDadosUteis = Boolean(
    produto.titulo ||

    produto.descricao ||

    produto.sku ||

    produto.gtin ||

    produto.preco.valor ||

    produto.imagens.length > 0,
  );

  /* =======================================================
     RETORNAR RESULTADO
  ======================================================= */

  return {
    produto:
      possuiDadosUteis
        ? produto
        : null,

    metadadosEncontrados:
      controle.metadadosEncontrados,

    propriedadesEncontradas:
      indice.size,

    possuiOpenGraph,

    possuiMetadadosProduto,

    limiteAtingido:
      controle.limiteAtingido,

    avisos,
  };
}