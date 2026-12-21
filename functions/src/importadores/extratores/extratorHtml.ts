/* =========================================================
   INNIGER — EXTRATOR HTML COMPLEMENTAR

   Extrator genérico de informações de produtos.

   Responsabilidades:
   - Identificar títulos e descrições.
   - Extrair seções de informações comerciais.
   - Extrair características e benefícios.
   - Identificar especificações técnicas.
   - Extrair instruções e precauções.
   - Identificar imagens candidatas.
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

const LIMITES_HTML = Object.freeze({
  maximoBytesHtml: 2 * 1024 * 1024,

  maximoTitulos: 150,

  maximoSecoes: 50,

  maximoCaracteresSecao: 40000,

  maximoTexto: 20000,

  maximoTitulo: 500,

  maximoEspecificacoes: 100,

  maximoLinhasTabela: 300,

  maximoItensLista: 100,

  maximoImagens: 30,

  maximoTagsImagem: 500,

  maximoUrl: 2048,

  maximoAtributos: 30,

  maximoCaracteresTag: 16000,
});

/* =========================================================
   TIPOS PÚBLICOS
========================================================= */

export type TipoSecaoHtml =
  | "descricao"
  | "caracteristicas"
  | "beneficios"
  | "modo_de_uso"
  | "composicao"
  | "precaucoes"
  | "ficha_tecnica"
  | "conteudo_embalagem"
  | "conservacao"
  | "dimensoes"
  | "desconhecida";

export interface SecaoProdutoHtml {
  readonly tipo: TipoSecaoHtml;

  readonly titulo: string;

  readonly texto: string;

  readonly itens: readonly string[];
}

export interface EspecificacaoProdutoHtml {
  readonly nome: string;

  readonly valor: string;
}

export interface ImagemProdutoHtml {
  readonly url: string;

  readonly descricao: string | null;

  readonly largura: number | null;

  readonly altura: number | null;
}

export interface ProdutoHtml {
  readonly nome: string | null;

  readonly descricao: string | null;

  readonly sku: string | null;

  readonly gtin: string | null;

  readonly marca: string | null;

  readonly fabricante: string | null;

  readonly modelo: string | null;

  readonly material: string | null;

  readonly pesoOriginal: string | null;

  readonly alturaOriginal: string | null;

  readonly larguraOriginal: string | null;

  readonly comprimentoOriginal: string | null;

  readonly dimensoesOriginais: string | null;

  readonly paisOrigem: string | null;

  readonly modoDeUso: string | null;

  readonly composicao: string | null;

  readonly conservacao: string | null;

  readonly conteudoEmbalagem: string | null;

  readonly caracteristicas: readonly string[];

  readonly beneficios: readonly string[];

  readonly precaucoes: readonly string[];

  readonly especificacoes:
    readonly EspecificacaoProdutoHtml[];

  readonly secoes: readonly SecaoProdutoHtml[];

  readonly imagens: readonly ImagemProdutoHtml[];
}

export interface ResultadoExtracaoHtml {
  readonly produto: ProdutoHtml | null;

  readonly secoesEncontradas: number;

  readonly especificacoesEncontradas: number;

  readonly imagensEncontradas: number;

  readonly limiteAtingido: boolean;

  readonly avisos: readonly string[];
}

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface ControleExtracao {
  limiteAtingido: boolean;
}

interface TituloHtml {
  readonly texto: string;

  readonly inicio: number;

  readonly fim: number;

  readonly nivel: number;
}

/* =========================================================
   IDENTIFICADORES DE SEÇÕES

   Estrutura genérica, independente do fornecedor.

   Novos termos poderão ser adicionados futuramente.
========================================================= */

const IDENTIFICADORES_SECOES: Readonly<
  Record<
    Exclude<TipoSecaoHtml, "desconhecida">,
    readonly string[]
  >
> = Object.freeze({
  descricao: [
    "descricao",
    "descricao do produto",
    "sobre o produto",
    "detalhes do produto",
    "informacoes do produto",
    "apresentacao",
    "product description",
    "description",
  ],

  caracteristicas: [
    "caracteristicas",
    "caracteristicas do produto",
    "diferenciais",
    "features",
  ],

  beneficios: [
    "beneficios",
    "vantagens",
    "principais beneficios",
    "benefits",
  ],

  modo_de_uso: [
    "modo de uso",
    "como usar",
    "modo de utilizar",
    "instrucoes de uso",
    "forma de utilizacao",
    "directions",
    "how to use",
  ],

  composicao: [
    "composicao",
    "ingredientes",
    "formula",
    "ingredients",
    "composition",
  ],

  precaucoes: [
    "precaucoes",
    "advertencias",
    "contraindicacoes",
    "cuidados",
    "avisos",
    "warnings",
    "precautions",
  ],

  ficha_tecnica: [
    "ficha tecnica",
    "especificacoes",
    "especificacoes tecnicas",
    "informacoes tecnicas",
    "dados tecnicos",
    "technical specifications",
    "specifications",
  ],

  conteudo_embalagem: [
    "conteudo",
    "conteudo da embalagem",
    "itens inclusos",
    "acompanha",
    "o que acompanha",
    "package contents",
  ],

  conservacao: [
    "conservacao",
    "armazenamento",
    "como conservar",
    "storage instructions",
  ],

  dimensoes: [
    "dimensoes",
    "medidas",
    "peso e dimensoes",
    "tamanho e medidas",
    "dimensions",
  ],
});

/* =========================================================
   ENTIDADES HTML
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
  ecirc: "ê",
  egrave: "è",
  euml: "ë",

  iacute: "í",
  icirc: "î",
  iuml: "ï",

  oacute: "ó",
  ocirc: "ô",
  otilde: "õ",
  ouml: "ö",

  uacute: "ú",
  ucirc: "û",
  uuml: "ü",

  ccedil: "ç",

  Aacute: "Á",
  Agrave: "À",
  Acirc: "Â",
  Atilde: "Ã",

  Eacute: "É",
  Ecirc: "Ê",

  Iacute: "Í",

  Oacute: "Ó",
  Ocirc: "Ô",
  Otilde: "Õ",

  Uacute: "Ú",

  Ccedil: "Ç",
});

/* =========================================================
   DECODIFICAR ENTIDADES HTML
========================================================= */

function decodificarEntidades(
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
   NORMALIZAR TEXTO PARA COMPARAÇÃO

   Remove diferenças de acentuação e capitalização.

   Não modifica o conteúdo original armazenado.
========================================================= */

function normalizarComparacao(
  texto: string,
): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* =========================================================
   REMOVER CONTEÚDO NÃO RELEVANTE

   Nenhum script será executado.

   Remove blocos normalmente relacionados à
   navegação, publicidade e elementos interativos.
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
      /<(script|style|template|iframe|noscript|svg|textarea)\b(?:"[^"]*"|'[^']*'|[^"'<>])*>[\s\S]*?(?:<\/\1\s*>|$)/gi,

      "",
    )
    .replace(
      /<(header|footer|nav|aside|form)\b(?:"[^"]*"|'[^']*'|[^"'<>])*>[\s\S]*?<\/\1\s*>/gi,

      "",
    );
}

/* =========================================================
   CONVERTER HTML EM TEXTO

   Preserva separações de parágrafos e listas.

   O resultado deverá sempre ser renderizado
   como texto, nunca como HTML executável.
========================================================= */

function converterHtmlEmTexto(
  html: string,

  limite: number = LIMITES_HTML.maximoTexto,
): string {
  const texto = html
    .replace(
      /<br\b[^>]*>/gi,

      "\n",
    )
    .replace(
      /<\/(?:p|div|section|article|li|tr|h[1-6]|dt|dd)\s*>/gi,

      "\n",
    )
    .replace(
      /<\/(?:td|th)\s*>/gi,

      " ",
    )
    .replace(
      /<(?:"[^"]*"|'[^']*'|[^"'<>])*>/g,

      "",
    );

  return decodificarEntidades(texto)
    .replace(
      // eslint-disable-next-line no-control-regex -- Sanitizacao intencional de caracteres de controle.
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,

      "",
    )
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, limite);
}

/* =========================================================
   NORMALIZAR TEXTO EM UMA LINHA
========================================================= */

function normalizarLinha(
  texto: string,

  limite = 500,
): string {
  return converterHtmlEmTexto(
    texto,

    limite * 2,
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limite);
}

/* =========================================================
   IDENTIFICAR TIPO DE SEÇÃO
========================================================= */

function identificarTipoSecao(
  titulo: string,
): TipoSecaoHtml {
  const normalizado =
    normalizarComparacao(titulo);

  for (
    const [tipo, identificadores] of
      Object.entries(IDENTIFICADORES_SECOES)
  ) {
    if (
      identificadores.some(
        (identificador) =>
          normalizado === identificador,
      )
    ) {
      return tipo as TipoSecaoHtml;
    }
  }

  return "desconhecida";
}

/* =========================================================
   EXTRAIR TÍTULOS HTML
========================================================= */

function extrairTitulos(
  html: string,

  controle: ControleExtracao,
): TituloHtml[] {
  const titulos: TituloHtml[] = [];

  const expressao =
    /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    if (
      titulos.length >=
        LIMITES_HTML.maximoTitulos
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const texto = normalizarLinha(
      correspondencia[2] ?? "",

      LIMITES_HTML.maximoTitulo,
    );

    if (!texto) {
      continue;
    }

    const inicio =
      correspondencia.index ?? 0;

    titulos.push({
      texto,

      inicio,

      fim:
        inicio +
        correspondencia[0].length,

      nivel:
        Number(correspondencia[1]),
    });
  }

  return titulos;
}

/* =========================================================
   EXTRAIR NOME DO PRODUTO
========================================================= */

function extrairNomeProduto(
  titulos: readonly TituloHtml[],
): string | null {
  const ignorados = new Set([
    "inicio",
    "home",
    "produtos",
    "loja",
    "catalogo",
    "resultado de busca",
    "resultados da busca",
  ]);

  for (const titulo of titulos) {
    if (titulo.nivel !== 1) {
      continue;
    }

    const normalizado =
      normalizarComparacao(
        titulo.texto,
      );

    if (
      normalizado &&
      !ignorados.has(normalizado)
    ) {
      return titulo.texto;
    }
  }

  return null;
}

/* =========================================================
   EXTRAIR ITENS DE LISTAS
========================================================= */

function extrairItensLista(
  html: string,

  controle: ControleExtracao,
): string[] {
  const itens = new Set<string>();

  const expressao =
    /<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi;

  let processados = 0;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    processados++;

    if (
      processados >
        LIMITES_HTML.maximoItensLista
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const texto = normalizarLinha(
      correspondencia[1] ?? "",

      2000,
    );

    if (texto) {
      itens.add(texto);
    }
  }

  return [...itens];
}

/* =========================================================
   EXTRAIR SEÇÕES DE PRODUTO
========================================================= */

function extrairSecoes(
  html: string,

  titulos: readonly TituloHtml[],

  controle: ControleExtracao,
): SecaoProdutoHtml[] {
  const secoes: SecaoProdutoHtml[] = [];

  for (
    let indice = 0;

    indice < titulos.length;

    indice++
  ) {
    if (
      secoes.length >=
        LIMITES_HTML.maximoSecoes
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const titulo = titulos[indice];

    const tipo =
      identificarTipoSecao(
        titulo.texto,
      );

    if (tipo === "desconhecida") {
      continue;
    }

    const proximoTitulo =
      titulos[indice + 1];

    const fim =
      proximoTitulo?.inicio ??
      html.length;

    const tamanho =
      fim - titulo.fim;

    if (
      tamanho >
        LIMITES_HTML.maximoCaracteresSecao
    ) {
      controle.limiteAtingido = true;
    }

    const conteudo = html.slice(
      titulo.fim,

      Math.min(
        fim,

        titulo.fim +
          LIMITES_HTML
            .maximoCaracteresSecao,
      ),
    );

    const texto =
      converterHtmlEmTexto(conteudo);

    const itens =
      extrairItensLista(
        conteudo,

        controle,
      );

    if (
      !texto &&
      itens.length === 0
    ) {
      continue;
    }

    secoes.push({
      tipo,

      titulo:
        titulo.texto,

      texto,

      itens,
    });
  }

  return secoes;
}

/* =========================================================
   OBTER TEXTO DE UMA SEÇÃO
========================================================= */

function obterTextoSecao(
  secoes: readonly SecaoProdutoHtml[],

  tipo: TipoSecaoHtml,
): string | null {
  const textos = secoes
    .filter(
      (secao) =>
        secao.tipo === tipo,
    )
    .map(
      (secao) =>
        secao.texto,
    )
    .filter(Boolean);

  const resultado = [
    ...new Set(textos),
  ]
    .join("\n\n")
    .slice(
      0,

      LIMITES_HTML.maximoTexto,
    );

  return resultado || null;
}

/* =========================================================
   OBTER ITENS DE UMA SEÇÃO
========================================================= */

function obterItensSecao(
  secoes: readonly SecaoProdutoHtml[],

  tipo: TipoSecaoHtml,
): string[] {
  const resultado = new Set<string>();

  for (const secao of secoes) {
    if (secao.tipo !== tipo) {
      continue;
    }

    const itens =
      secao.itens.length > 0

        ? secao.itens

        : secao.texto.split("\n");

    for (const item of itens) {
      const texto = item
        .replace(/^[•\-–]\s*/, "")
        .trim()
        .slice(0, 2000);

      if (!texto) {
        continue;
      }

      resultado.add(texto);

      if (
        resultado.size >=
          LIMITES_HTML.maximoItensLista
      ) {
        return [...resultado];
      }
    }
  }

  return [...resultado];
}

/* =========================================================
   EXTRAIR DESCRIÇÃO POR ATRIBUTOS HTML

   Fonte complementar para páginas que não utilizam
   títulos explícitos na seção de descrição.
========================================================= */

function extrairDescricaoPorAtributo(
  html: string,
): string | null {
  const expressao =
    /<(div|section|article|p)\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;

  let processados = 0;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    processados++;

    if (processados > 3000) {
      break;
    }

    const atributos =
      extrairAtributos(
        correspondencia[2] ?? "",
      );

    const itemprop = (
      atributos.get("itemprop") ?? ""
    ).toLowerCase();

    const id = (
      atributos.get("id") ?? ""
    ).toLowerCase();

    const classe = (
      atributos.get("class") ?? ""
    ).toLowerCase();

    const identificadores = [
      "product-description",

      "productdescription",

      "descricao-produto",

      "descricao-do-produto",
    ];

    const identificada =
      itemprop === "description" ||

      identificadores.some(
        (identificador) =>
          id === identificador ||

          classe
            .split(/\s+/)
            .includes(identificador),
      );

    if (!identificada) {
      continue;
    }

    const inicio =
      (correspondencia.index ?? 0) +
      correspondencia[0].length;

    const trecho = html.slice(
      inicio,

      inicio +
        LIMITES_HTML.maximoCaracteresSecao,
    );

    const tag =
      correspondencia[1].toLowerCase();

    const fechamento = new RegExp(
      `</${tag}\\s*>`,

      "i",
    );

    const fim =
      trecho.search(fechamento);

    if (fim < 0) {
      continue;
    }

    const texto =
      converterHtmlEmTexto(
        trecho.slice(0, fim),
      );

    if (texto.length >= 30) {
      return texto;
    }
  }

  return null;
}

/* =========================================================
   EXTRAIR ATRIBUTOS DE TAGS
========================================================= */

function extrairAtributos(
  conteudo: string,
): Map<string, string> {
  const atributos =
    new Map<string, string>();

  if (
    conteudo.length >
      LIMITES_HTML.maximoCaracteresTag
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
        LIMITES_HTML.maximoAtributos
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

    atributos.set(
      nome,

      decodificarEntidades(valor),
    );
  }

  return atributos;
}

/* =========================================================
   EXTRAIR ESPECIFICAÇÕES DE TABELAS
========================================================= */

function extrairEspecificacoesTabela(
  html: string,

  controle: ControleExtracao,
): EspecificacaoProdutoHtml[] {
  const especificacoes:
    EspecificacaoProdutoHtml[] = [];

  const expressaoLinhas =
    /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi;

  let linhasProcessadas = 0;

  for (
    const linha of html.matchAll(
      expressaoLinhas,
    )
  ) {
    linhasProcessadas++;

    if (
      linhasProcessadas >
        LIMITES_HTML.maximoLinhasTabela ||

      especificacoes.length >=
        LIMITES_HTML.maximoEspecificacoes
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const conteudo =
      linha[1] ?? "";

    const expressaoCelulas =
      /<(th|td)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;

    const celulas: string[] = [];

    for (
      const celula of conteudo.matchAll(
        expressaoCelulas,
      )
    ) {
      if (celulas.length >= 3) {
        break;
      }

      const texto = normalizarLinha(
        celula[2] ?? "",

        2000,
      );

      celulas.push(texto);
    }

    if (celulas.length !== 2) {
      continue;
    }

    const nome =
      celulas[0].replace(/:$/, "").trim();

    const valor =
      celulas[1].trim();

    if (
      !nome ||
      !valor ||
      nome.length > 150
    ) {
      continue;
    }

    especificacoes.push({
      nome,

      valor,
    });
  }

  return especificacoes;
}

/* =========================================================
   EXTRAIR LISTAS DE DEFINIÇÃO

   Estruturas HTML:

   <dt>Material</dt>
   <dd>Informação do material</dd>
========================================================= */

function extrairEspecificacoesDefinicao(
  html: string,

  controle: ControleExtracao,
): EspecificacaoProdutoHtml[] {
  const resultado:
    EspecificacaoProdutoHtml[] = [];

  const expressao =
    /<dt\b[^>]*>([\s\S]*?)<\/dt\s*>\s*<dd\b[^>]*>([\s\S]*?)<\/dd\s*>/gi;

  let processados = 0;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    processados++;

    if (
      processados >
        LIMITES_HTML.maximoLinhasTabela ||

      resultado.length >=
        LIMITES_HTML.maximoEspecificacoes
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const nome = normalizarLinha(
      correspondencia[1] ?? "",

      150,
    ).replace(/:$/, "");

    const valor = normalizarLinha(
      correspondencia[2] ?? "",

      2000,
    );

    if (nome && valor) {
      resultado.push({
        nome,

        valor,
      });
    }
  }

  return resultado;
}

/* =========================================================
   EXTRAIR ESPECIFICAÇÕES TEXTUAIS

   Exemplo:
   Marca: Inniger
   Peso: 100 g

   A extração é restrita às seções técnicas.
========================================================= */

function extrairEspecificacoesTexto(
  secoes: readonly SecaoProdutoHtml[],

  controle: ControleExtracao,
): EspecificacaoProdutoHtml[] {
  const resultado:
    EspecificacaoProdutoHtml[] = [];

  for (const secao of secoes) {
    if (
      secao.tipo !== "ficha_tecnica" &&
      secao.tipo !== "dimensoes"
    ) {
      continue;
    }

    const linhas =
      secao.texto.split("\n");

    for (const linha of linhas) {
      if (
        resultado.length >=
          LIMITES_HTML.maximoEspecificacoes
      ) {
        controle.limiteAtingido = true;

        return resultado;
      }

      const separador =
        linha.indexOf(":");

      if (
        separador <= 0 ||
        separador > 150
      ) {
        continue;
      }

      const nome = linha
        .slice(0, separador)
        .trim();

      const valor = linha
        .slice(separador + 1)
        .trim()
        .slice(0, 2000);

      if (nome && valor) {
        resultado.push({
          nome,

          valor,
        });
      }
    }
  }

  return resultado;
}

/* =========================================================
   CONSOLIDAR ESPECIFICAÇÕES
========================================================= */

function consolidarEspecificacoes(
  especificacoes:
    readonly EspecificacaoProdutoHtml[],

  controle: ControleExtracao,
): EspecificacaoProdutoHtml[] {
  const resultado =
    new Map<
      string,
      EspecificacaoProdutoHtml
    >();

  for (
    const especificacao of especificacoes
  ) {
    const chave =
      normalizarComparacao(
        especificacao.nome,
      );

    if (
      !chave ||
      resultado.has(chave)
    ) {
      continue;
    }

    if (
      resultado.size >=
        LIMITES_HTML.maximoEspecificacoes
    ) {
      controle.limiteAtingido = true;

      break;
    }

    resultado.set(
      chave,

      especificacao,
    );
  }

  return [...resultado.values()];
}

/* =========================================================
   LOCALIZAR ESPECIFICAÇÃO
========================================================= */

function obterEspecificacao(
  especificacoes:
    readonly EspecificacaoProdutoHtml[],

  identificadores: readonly string[],
): string | null {
  for (
    const identificador of identificadores
  ) {
    const esperado =
      normalizarComparacao(
        identificador,
      );

    const encontrado =
      especificacoes.find(
        (especificacao) =>
          normalizarComparacao(
            especificacao.nome,
          ) === esperado,
      );

    if (encontrado?.valor) {
      return encontrado.valor;
    }
  }

  return null;
}

/* =========================================================
   NORMALIZAR GTIN

   Preserva zeros à esquerda.

   O dígito verificador será validado
   posteriormente pelo normalizador.
========================================================= */

function normalizarGtin(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  const codigo = valor
    .replace(/[\s-]/g, "")
    .trim();

  return /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/
    .test(codigo)

    ? codigo

    : null;
}

/* =========================================================
   NORMALIZAR URL DE IMAGEM

   Validação sintática apenas.

   A autorização do domínio e a proteção SSRF
   serão realizadas antes de qualquer download.
========================================================= */

function normalizarUrlImagem(
  valor: string,

  urlBase: string,
): string | null {
  const texto = valor.trim();

  if (
    !texto ||

    texto.length >
      LIMITES_HTML.maximoUrl ||

    // eslint-disable-next-line no-control-regex -- Sanitizacao intencional de caracteres de controle.
    /[\u0000-\u0020\u007F]/.test(texto)
  ) {
    return null;
  }

  try {
    const url = new URL(
      texto,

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
        LIMITES_HTML.maximoUrl
    ) {
      return null;
    }

    const caminho =
      url.pathname.toLowerCase();

    if (
      caminho.endsWith(".svg") ||

      /(?:^|[/_-])(?:logo|favicon|placeholder|sprite|pixel|banner|icon)(?:[/_.-]|$)/
        .test(caminho)
    ) {
      return null;
    }

    return url.href;

  } catch {
    return null;
  }
}

/* =========================================================
   NORMALIZAR DIMENSÃO DE IMAGEM
========================================================= */

function normalizarDimensaoImagem(
  valor: string | undefined,
): number | null {
  if (
    !valor ||
    !/^\d{1,6}$/.test(valor)
  ) {
    return null;
  }

  const numero = Number(valor);

  return (
    Number.isSafeInteger(numero) &&
    numero > 0
  )
    ? numero
    : null;
}

/* =========================================================
   EXTRAIR IMAGENS CANDIDATAS

   As imagens encontradas não são automaticamente
   consideradas imagens oficiais do produto.
========================================================= */

function extrairImagens(
  html: string,

  urlBase: string,

  controle: ControleExtracao,
): ImagemProdutoHtml[] {
  const resultado: ImagemProdutoHtml[] = [];

  const registradas =
    new Set<string>();

  const expressao =
    /<img\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;

  let processadas = 0;

  for (
    const correspondencia of html.matchAll(
      expressao,
    )
  ) {
    processadas++;

    if (
      processadas >
        LIMITES_HTML.maximoTagsImagem ||

      resultado.length >=
        LIMITES_HTML.maximoImagens
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const atributos =
      extrairAtributos(
        correspondencia[1] ?? "",
      );

    const largura =
      normalizarDimensaoImagem(
        atributos.get("width"),
      );

    const altura =
      normalizarDimensaoImagem(
        atributos.get("height"),
      );

    if (
      (largura !== null && largura < 100) ||

      (altura !== null && altura < 100)
    ) {
      continue;
    }

    const fontes = [
      atributos.get("data-zoom-image"),

      atributos.get("data-original"),

      atributos.get("data-src"),

      atributos.get("src"),
    ];

    let url: string | null = null;

    for (const fonte of fontes) {
      if (!fonte) {
        continue;
      }

      url = normalizarUrlImagem(
        fonte,

        urlBase,
      );

      if (url) {
        break;
      }
    }

    if (
      !url ||
      registradas.has(url)
    ) {
      continue;
    }

    const descricao = (
      atributos.get("alt") ?? ""
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);

    registradas.add(url);

    resultado.push({
      url,

      descricao:
        descricao || null,

      largura,

      altura,
    });
  }

  return resultado;
}

/* =========================================================
   CRIAR RESULTADO VAZIO
========================================================= */

function criarResultadoVazio(
  mensagem: string,

  limiteAtingido = false,
): ResultadoExtracaoHtml {
  return {
    produto: null,

    secoesEncontradas: 0,

    especificacoesEncontradas: 0,

    imagensEncontradas: 0,

    limiteAtingido,

    avisos: [mensagem],
  };
}

/* =========================================================
   EXTRATOR PRINCIPAL HTML
========================================================= */

export function extrairHtml(
  html: string,

  urlBase: string,
): ResultadoExtracaoHtml {

  /* =======================================================
     VALIDAR HTML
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
      LIMITES_HTML.maximoBytesHtml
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
     INICIALIZAR CONTROLE
  ======================================================= */

  const controle: ControleExtracao = {
    limiteAtingido: false,
  };

  const avisos: string[] = [];

  /* =======================================================
     PREPARAR CONTEÚDO
  ======================================================= */

  const htmlPreparado =
    prepararHtml(html);

  /* =======================================================
     EXTRAIR TÍTULOS E SEÇÕES
  ======================================================= */

  const titulos = extrairTitulos(
    htmlPreparado,

    controle,
  );

  const secoes = extrairSecoes(
    htmlPreparado,

    titulos,

    controle,
  );

  /* =======================================================
     EXTRAIR ESPECIFICAÇÕES
  ======================================================= */

  const especificacoes =
    consolidarEspecificacoes(
      [
        ...extrairEspecificacoesTabela(
          htmlPreparado,

          controle,
        ),

        ...extrairEspecificacoesDefinicao(
          htmlPreparado,

          controle,
        ),

        ...extrairEspecificacoesTexto(
          secoes,

          controle,
        ),
      ],

      controle,
    );

  /* =======================================================
     EXTRAIR IMAGENS
  ======================================================= */

  const imagens = extrairImagens(
    htmlPreparado,

    urlBase,

    controle,
  );

  /* =======================================================
     EXTRAIR DESCRIÇÃO
  ======================================================= */

  const descricao =
    obterTextoSecao(
      secoes,

      "descricao",
    ) ??

    extrairDescricaoPorAtributo(
      htmlPreparado,
    );

  /* =======================================================
     CONSTRUIR PRODUTO EXTRAÍDO
  ======================================================= */

  const produto: ProdutoHtml = {
    nome:
      extrairNomeProduto(titulos),

    descricao,

    sku: obterEspecificacao(
      especificacoes,

      [
        "SKU",

        "Código do produto",

        "Código",

        "Referência",

        "Referência do produto",

        "Product code",
      ],
    ),

    gtin: normalizarGtin(
      obterEspecificacao(
        especificacoes,

        [
          "EAN",

          "EAN13",

          "GTIN",

          "Código de barras",

          "Barcode",
        ],
      ),
    ),

    marca: obterEspecificacao(
      especificacoes,

      [
        "Marca",

        "Brand",
      ],
    ),

    fabricante: obterEspecificacao(
      especificacoes,

      [
        "Fabricante",

        "Manufacturer",
      ],
    ),

    modelo: obterEspecificacao(
      especificacoes,

      [
        "Modelo",

        "Model",
      ],
    ),

    material: obterEspecificacao(
      especificacoes,

      [
        "Material",

        "Material do produto",
      ],
    ),

    pesoOriginal: obterEspecificacao(
      especificacoes,

      [
        "Peso do produto",

        "Peso líquido",

        "Peso",

        "Weight",
      ],
    ),

    alturaOriginal: obterEspecificacao(
      especificacoes,

      [
        "Altura",

        "Altura do produto",

        "Height",
      ],
    ),

    larguraOriginal: obterEspecificacao(
      especificacoes,

      [
        "Largura",

        "Largura do produto",

        "Width",
      ],
    ),

    comprimentoOriginal: obterEspecificacao(
      especificacoes,

      [
        "Comprimento",

        "Profundidade",

        "Comprimento do produto",

        "Length",

        "Depth",
      ],
    ),

    dimensoesOriginais:
      obterEspecificacao(
        especificacoes,

        [
          "Dimensões",

          "Medidas",

          "Dimensões do produto",

          "Dimensions",
        ],
      ) ??

      obterTextoSecao(
        secoes,

        "dimensoes",
      ),

    paisOrigem: obterEspecificacao(
      especificacoes,

      [
        "País de origem",

        "Origem",

        "Country of origin",
      ],
    ),

    modoDeUso:
      obterTextoSecao(
        secoes,

        "modo_de_uso",
      ),

    composicao:
      obterTextoSecao(
        secoes,

        "composicao",
      ) ??

      obterEspecificacao(
        especificacoes,

        ["Composição"],
      ),

    conservacao:
      obterTextoSecao(
        secoes,

        "conservacao",
      ),

    conteudoEmbalagem:
      obterTextoSecao(
        secoes,

        "conteudo_embalagem",
      ) ??

      obterEspecificacao(
        especificacoes,

        [
          "Conteúdo da embalagem",

          "Itens inclusos",
        ],
      ),

    caracteristicas:
      obterItensSecao(
        secoes,

        "caracteristicas",
      ),

    beneficios:
      obterItensSecao(
        secoes,

        "beneficios",
      ),

    precaucoes:
      obterItensSecao(
        secoes,

        "precaucoes",
      ),

    especificacoes,

    secoes,

    imagens,
  };

  /* =======================================================
     GERAR AVISOS
  ======================================================= */

  if (!produto.nome) {
    avisos.push(
      "Nenhum título principal de produto foi encontrado.",
    );
  }

  if (!produto.descricao) {
    avisos.push(
      "Nenhuma descrição detalhada foi identificada.",
    );
  }

  if (especificacoes.length === 0) {
    avisos.push(
      "Nenhuma especificação técnica foi encontrada.",
    );
  }

  if (imagens.length === 0) {
    avisos.push(
      "Nenhuma imagem candidata foi identificada.",
    );
  }

  if (imagens.length > 0) {
    avisos.push(
      "As imagens encontradas precisam de revisão e autorização antes da importação.",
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
    produto.nome ||

    produto.descricao ||

    produto.sku ||

    produto.gtin ||

    especificacoes.length > 0 ||

    secoes.length > 0,
  );

  /* =======================================================
     RETORNAR RESULTADO
  ======================================================= */

  return {
    produto:
      possuiDadosUteis
        ? produto
        : null,

    secoesEncontradas:
      secoes.length,

    especificacoesEncontradas:
      especificacoes.length,

    imagensEncontradas:
      imagens.length,

    limiteAtingido:
      controle.limiteAtingido,

    avisos,
  };
}