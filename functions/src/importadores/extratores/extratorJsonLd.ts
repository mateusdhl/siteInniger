/* =========================================================
   INNIGER — EXTRATOR JSON-LD

   Extrator genérico de dados estruturados Schema.org.

   Responsabilidades:
   - Identificar blocos JSON-LD.
   - Localizar produtos e grupos de produtos.
   - Extrair informações comerciais.
   - Identificar imagens e variações.
   - Limitar o processamento de dados externos.

   Não realiza:
   - Requisições HTTP.
   - Execução de JavaScript externo.
   - Gravações no Firestore.
   - Cadastro automático de produtos.
========================================================= */

/* =========================================================
   LIMITES DE SEGURANÇA
========================================================= */

const LIMITES_JSON_LD = Object.freeze({
  maximoBytesHtml: 2 * 1024 * 1024,

  maximoBytesPorBloco: 512 * 1024,

  maximoBlocos: 30,

  maximoProfundidade: 20,

  maximoNos: 10000,

  maximoProdutos: 30,

  maximoImagens: 30,

  maximoOfertas: 30,

  maximoAtributos: 100,

  maximoVariacoes: 30,

  maximoTexto: 20000,

  maximoUrl: 2048,
});

/* =========================================================
   TIPOS INTERNOS
========================================================= */

type ObjetoJson = Record<string, unknown>;

interface ControleExtracao {
  nosVisitados: number;

  limiteAtingido: boolean;
}

/* =========================================================
   TIPOS PÚBLICOS
========================================================= */

export interface ImagemJsonLd {
  readonly url: string;

  readonly descricao: string | null;

  readonly largura: number | null;

  readonly altura: number | null;
}

export interface OfertaJsonLd {
  readonly tipo: string | null;

  readonly preco: string | null;

  readonly moeda: string | null;

  readonly menorPreco: string | null;

  readonly maiorPreco: string | null;

  readonly disponibilidade: string | null;

  readonly condicao: string | null;

  readonly quantidadeOfertas: number | null;

  readonly vendedor: string | null;

  readonly url: string | null;

  readonly validadePreco: string | null;
}

export interface AtributoJsonLd {
  readonly nome: string;

  readonly valor: string;

  readonly unidade: string | null;
}

export interface MedidaJsonLd {
  readonly valor: number;

  readonly unidade: string | null;

  readonly codigoUnidade: string | null;
}

export interface AvaliacaoJsonLd {
  readonly nota: number | null;

  readonly quantidadeAvaliacoes: number | null;

  readonly quantidadeComentarios: number | null;

  readonly melhorNota: number | null;

  readonly piorNota: number | null;
}

export interface ProdutoJsonLd {
  readonly tipo: "Product" | "ProductGroup";

  readonly identificador: string | null;

  readonly nome: string | null;

  readonly descricao: string | null;

  readonly sku: string | null;

  readonly gtin: string | null;

  readonly mpn: string | null;

  readonly marca: string | null;

  readonly fabricante: string | null;

  readonly modelo: string | null;

  readonly categoria: string | null;

  readonly material: string | null;

  readonly cor: string | null;

  readonly tamanho: string | null;

  readonly url: string | null;

  readonly imagens: readonly ImagemJsonLd[];

  readonly ofertas: readonly OfertaJsonLd[];

  readonly atributos: readonly AtributoJsonLd[];

  readonly peso: MedidaJsonLd | null;

  readonly altura: MedidaJsonLd | null;

  readonly largura: MedidaJsonLd | null;

  readonly profundidade: MedidaJsonLd | null;

  readonly avaliacao: AvaliacaoJsonLd | null;

  readonly grupoProdutoId: string | null;

  readonly variacoesPor: readonly string[];

  readonly variacoes: readonly ProdutoJsonLd[];
}

export interface ResultadoExtracaoJsonLd {
  readonly produtos: readonly ProdutoJsonLd[];

  readonly blocosEncontrados: number;

  readonly blocosValidos: number;

  readonly blocosInvalidos: number;

  readonly limiteAtingido: boolean;

  readonly avisos: readonly string[];
}

/* =========================================================
   VALIDAR OBJETO
========================================================= */

function ehObjeto(
  valor: unknown,
): valor is ObjetoJson {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

/* =========================================================
   NORMALIZAR TEXTO

   O resultado permanece sendo texto não confiável.

   A interface deverá renderizá-lo como texto,
   nunca como HTML executável.
========================================================= */

function normalizarTexto(
  valor: unknown,

  limite: number = LIMITES_JSON_LD.maximoTexto,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const texto = valor
    .replace(
      // eslint-disable-next-line no-control-regex -- Remove caracteres de controle intencionalmente na sanitização.
      /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
      "",
    )
    .trim()
    .slice(0, limite);

  return texto.length > 0
    ? texto
    : null;
}

/* =========================================================
   NORMALIZAR NÚMERO
========================================================= */

function normalizarNumero(
  valor: unknown,
): number | null {
  if (
    typeof valor !== "number" &&
    typeof valor !== "string"
  ) {
    return null;
  }

  if (
    typeof valor === "string" &&
    !/^\d+(?:[.,]\d+)?$/.test(valor.trim())
  ) {
    return null;
  }

  const numero =
    typeof valor === "number"
      ? valor
      : Number(
          valor.trim().replace(",", "."),
        );

  if (
    !Number.isFinite(numero) ||
    numero < 0
  ) {
    return null;
  }

  return numero;
}

/* =========================================================
   NORMALIZAR QUANTIDADE
========================================================= */

function normalizarQuantidade(
  valor: unknown,
): number | null {
  const numero =
    normalizarNumero(valor);

  if (
    numero === null ||
    !Number.isSafeInteger(numero)
  ) {
    return null;
  }

  return numero;
}

/* =========================================================
   NORMALIZAR PREÇO

   Preserva o valor decimal como texto.

   A conversão para centavos será responsabilidade
   do normalizador comercial.
========================================================= */

function normalizarPreco(
  valor: unknown,
): string | null {
  if (
    typeof valor !== "string" &&
    typeof valor !== "number"
  ) {
    return null;
  }

  const preco = String(valor)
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
   NORMALIZAR URL

   Esta função realiza apenas validação sintática.

   Qualquer acesso posterior à URL deverá passar
   pelo cliente HTTP seguro.
========================================================= */

function normalizarUrl(
  valor: unknown,

  urlBase: string,
): string | null {
  const texto = normalizarTexto(
    valor,

    LIMITES_JSON_LD.maximoUrl,
  );

  if (!texto) {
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
      LIMITES_JSON_LD.maximoUrl
    ) {
      return null;
    }

    return url.href;

  } catch {
    return null;
  }
}

/* =========================================================
   NORMALIZAR LISTA
========================================================= */

function transformarEmLista(
  valor: unknown,
): unknown[] {
  if (
    valor === undefined ||
    valor === null
  ) {
    return [];
  }

  return Array.isArray(valor)
    ? valor
    : [valor];
}

/* =========================================================
   EXTRAIR TIPO SCHEMA.ORG
========================================================= */

function obterNomeTipo(
  valor: unknown,
): string | null {
  const tipo =
    normalizarTexto(valor, 200);

  if (!tipo) {
    return null;
  }

  return tipo
    .replace(/\/+$/, "")
    .split(/[/#:]/)
    .pop() ?? null;
}

function possuiTipo(
  objeto: ObjetoJson,

  tipoEsperado: string,
): boolean {
  return transformarEmLista(
    objeto["@type"],
  )
    .slice(0, 20)
    .some(
      (tipo) =>
        obterNomeTipo(tipo) === tipoEsperado,
    );
}

/* =========================================================
   EXTRAIR NOME DE ENTIDADE

   Suporta:
   "brand": "Marca"

   "brand": {
     "@type": "Brand",
     "name": "Marca"
   }
========================================================= */

function extrairNomeEntidade(
  valor: unknown,
): string | null {
  for (
    const item of transformarEmLista(valor)
      .slice(0, 20)
  ) {
    if (typeof item === "string") {
      const nome =
        normalizarTexto(item, 500);

      if (nome) {
        return nome;
      }
    }

    if (ehObjeto(item)) {
      const nome =
        normalizarTexto(item.name, 500);

      if (nome) {
        return nome;
      }
    }
  }

  return null;
}

/* =========================================================
   EXTRAIR GTIN
========================================================= */

function extrairGtin(
  objeto: ObjetoJson,
): string | null {
  const possibilidades = [
    objeto.gtin,

    objeto.gtin14,

    objeto.gtin13,

    objeto.gtin12,

    objeto.gtin8,
  ];

  for (const valor of possibilidades) {
    const texto =
      normalizarTexto(valor, 50);

    if (!texto) {
      continue;
    }

    if (
      /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/
        .test(texto)
    ) {
      return texto;
    }
  }

  return null;
}

/* =========================================================
   EXTRAIR IMAGENS
========================================================= */

function extrairImagens(
  valor: unknown,

  urlBase: string,
): ImagemJsonLd[] {
  const imagens: ImagemJsonLd[] = [];

  const urlsRegistradas =
    new Set<string>();

  const itens =
    transformarEmLista(valor)
      .slice(
        0,

        LIMITES_JSON_LD.maximoImagens,
      );

  for (const item of itens) {
    let imagem: ImagemJsonLd | null = null;

    if (typeof item === "string") {
      const url =
        normalizarUrl(item, urlBase);

      if (url) {
        imagem = {
          url,

          descricao: null,

          largura: null,

          altura: null,
        };
      }
    }

    if (ehObjeto(item)) {
      const url =
        normalizarUrl(
          item.contentUrl,

          urlBase,
        ) ??

        normalizarUrl(
          item.url,

          urlBase,
        );

      if (url) {
        imagem = {
          url,

          descricao:
            normalizarTexto(
              item.caption ??
                item.description,

              500,
            ),

          largura:
            normalizarQuantidade(
              item.width,
            ),

          altura:
            normalizarQuantidade(
              item.height,
            ),
        };
      }
    }

    if (
      imagem &&
      !urlsRegistradas.has(imagem.url)
    ) {
      urlsRegistradas.add(imagem.url);

      imagens.push(imagem);
    }
  }

  return imagens;
}

/* =========================================================
   EXTRAIR MOEDA
========================================================= */

function extrairMoeda(
  valor: unknown,
): string | null {
  const moeda =
    normalizarTexto(valor, 10)
      ?.toUpperCase();

  if (
    !moeda ||
    !/^[A-Z]{3}$/.test(moeda)
  ) {
    return null;
  }

  return moeda;
}

/* =========================================================
   EXTRAIR OFERTAS

   Suporta Offer e AggregateOffer.

   O preço encontrado representa o preço anunciado
   pelo fornecedor, não necessariamente o custo
   de aquisição da Inniger.
========================================================= */

function extrairOfertas(
  valor: unknown,

  urlBase: string,
): OfertaJsonLd[] {
  const ofertas: OfertaJsonLd[] = [];

  const pendentes = transformarEmLista(
    valor,
  ).slice(
    0,

    LIMITES_JSON_LD.maximoOfertas,
  );

  let processados = 0;

  while (
    pendentes.length > 0 &&
    processados <
      LIMITES_JSON_LD.maximoOfertas
  ) {
    const item = pendentes.shift();

    processados++;

    if (!ehObjeto(item)) {
      continue;
    }

    const especificacaoPreco =
      ehObjeto(item.priceSpecification)
        ? item.priceSpecification
        : null;

    ofertas.push({
      tipo:
        possuiTipo(item, "AggregateOffer")
          ? "AggregateOffer"
          : possuiTipo(item, "Offer")
            ? "Offer"
            : null,

      preco:
        normalizarPreco(item.price) ??

        normalizarPreco(
          especificacaoPreco?.price,
        ),

      moeda:
        extrairMoeda(item.priceCurrency) ??

        extrairMoeda(
          especificacaoPreco?.priceCurrency,
        ),

      menorPreco:
        normalizarPreco(item.lowPrice),

      maiorPreco:
        normalizarPreco(item.highPrice),

      disponibilidade:
        obterNomeTipo(item.availability),

      condicao:
        obterNomeTipo(item.itemCondition),

      quantidadeOfertas:
        normalizarQuantidade(
          item.offerCount,
        ),

      vendedor:
        extrairNomeEntidade(item.seller),

      url:
        normalizarUrl(
          item.url,

          urlBase,
        ),

      validadePreco:
        normalizarTexto(
          item.priceValidUntil,

          50,
        ),
    });

    const espacoDisponivel = Math.max(
      0,

      LIMITES_JSON_LD.maximoOfertas -
        processados -
        pendentes.length,
    );

    if (espacoDisponivel > 0) {
      pendentes.push(
        ...transformarEmLista(item.offers)
          .slice(0, espacoDisponivel),
      );
    }
  }

  return ofertas;
}

/* =========================================================
   EXTRAIR ATRIBUTOS ADICIONAIS
========================================================= */

function extrairAtributos(
  valor: unknown,
): AtributoJsonLd[] {
  const atributos: AtributoJsonLd[] = [];

  const itens =
    transformarEmLista(valor)
      .slice(
        0,

        LIMITES_JSON_LD.maximoAtributos,
      );

  for (const item of itens) {
    if (!ehObjeto(item)) {
      continue;
    }

    const nome =
      normalizarTexto(
        item.name ??
          item.propertyID,

        200,
      );

    const valorBruto = item.value;

    const texto =
      typeof valorBruto === "number" ||
      typeof valorBruto === "boolean"

        ? normalizarTexto(
            String(valorBruto),

            2000,
          )

        : normalizarTexto(
            valorBruto,

            2000,
          );

    if (!nome || !texto) {
      continue;
    }

    atributos.push({
      nome,

      valor: texto,

      unidade:
        normalizarTexto(
          item.unitText ??
            item.unitCode,

          50,
        ),
    });
  }

  return atributos;
}

/* =========================================================
   EXTRAIR MEDIDAS

   Preserva as unidades originais do fornecedor.

   A conversão para gramas e milímetros será
   realizada pelo normalizador.
========================================================= */

function extrairMedida(
  valor: unknown,
): MedidaJsonLd | null {
  if (ehObjeto(valor)) {
    const numero =
      normalizarNumero(valor.value);

    if (numero === null) {
      return null;
    }

    return {
      valor: numero,

      unidade:
        normalizarTexto(
          valor.unitText,

          50,
        ),

      codigoUnidade:
        normalizarTexto(
          valor.unitCode,

          50,
        ),
    };
  }

  const numero =
    normalizarNumero(valor);

  if (numero === null) {
    return null;
  }

  return {
    valor: numero,

    unidade: null,

    codigoUnidade: null,
  };
}

/* =========================================================
   EXTRAIR AVALIAÇÕES
========================================================= */

function extrairAvaliacao(
  valor: unknown,
): AvaliacaoJsonLd | null {
  if (!ehObjeto(valor)) {
    return null;
  }

  return {
    nota:
      normalizarNumero(
        valor.ratingValue,
      ),

    quantidadeAvaliacoes:
      normalizarQuantidade(
        valor.ratingCount,
      ),

    quantidadeComentarios:
      normalizarQuantidade(
        valor.reviewCount,
      ),

    melhorNota:
      normalizarNumero(
        valor.bestRating,
      ),

    piorNota:
      normalizarNumero(
        valor.worstRating,
      ),
  };
}

/* =========================================================
   EXTRAIR LISTA DE TEXTOS
========================================================= */

function extrairListaTextos(
  valor: unknown,
): string[] {
  const resultado = new Set<string>();

  for (
    const item of transformarEmLista(valor)
      .slice(0, 30)
  ) {
    const texto =
      normalizarTexto(item, 500);

    if (texto) {
      resultado.add(texto);
    }
  }

  return [...resultado];
}

/* =========================================================
   EXTRAIR PRODUTO

   A profundidade das variações é limitada
   para impedir processamento excessivo.
========================================================= */

function extrairProduto(
  objeto: ObjetoJson,

  urlBase: string,

  profundidade = 0,
): ProdutoJsonLd {
  const variacoes: ProdutoJsonLd[] = [];

  if (profundidade < 1) {
    for (
      const item of transformarEmLista(
        objeto.hasVariant,
      ).slice(
        0,

        LIMITES_JSON_LD.maximoVariacoes,
      )
    ) {
      if (
        ehObjeto(item) &&
        possuiTipo(item, "Product")
      ) {
        variacoes.push(
          extrairProduto(
            item,

            urlBase,

            profundidade + 1,
          ),
        );
      }
    }
  }

  return {
    tipo:
      possuiTipo(objeto, "ProductGroup")
        ? "ProductGroup"
        : "Product",

    identificador:
      normalizarTexto(
        objeto["@id"],

        2048,
      ),

    nome:
      normalizarTexto(
        objeto.name,

        500,
      ),

    descricao:
      normalizarTexto(
        objeto.description,
      ),

    sku:
      normalizarTexto(
        objeto.sku,

        200,
      ),

    gtin:
      extrairGtin(objeto),

    mpn:
      normalizarTexto(
        objeto.mpn,

        200,
      ),

    marca:
      extrairNomeEntidade(
        objeto.brand,
      ),

    fabricante:
      extrairNomeEntidade(
        objeto.manufacturer,
      ),

    modelo:
      extrairNomeEntidade(
        objeto.model,
      ),

    categoria:
      extrairNomeEntidade(
        objeto.category,
      ),

    material:
      extrairNomeEntidade(
        objeto.material,
      ),

    cor:
      normalizarTexto(
        objeto.color,

        200,
      ),

    tamanho:
      extrairNomeEntidade(
        objeto.size,
      ),

    url:
      normalizarUrl(
        objeto.url,

        urlBase,
      ),

    imagens:
      extrairImagens(
        objeto.image,

        urlBase,
      ),

    ofertas:
      extrairOfertas(
        objeto.offers,

        urlBase,
      ),

    atributos:
      extrairAtributos(
        objeto.additionalProperty,
      ),

    peso:
      extrairMedida(objeto.weight),

    altura:
      extrairMedida(objeto.height),

    largura:
      extrairMedida(objeto.width),

    profundidade:
      extrairMedida(objeto.depth),

    avaliacao:
      extrairAvaliacao(
        objeto.aggregateRating,
      ),

    grupoProdutoId:
      normalizarTexto(
        objeto.productGroupID ??
          objeto.inProductGroupWithID,

        200,
      ),

    variacoesPor:
      extrairListaTextos(
        objeto.variesBy,
      ),

    variacoes,
  };
}

/* =========================================================
   LOCALIZAR PRODUTOS NA ESTRUTURA JSON

   Suporta objetos, arrays e estruturas @graph.

   Utiliza uma pilha iterativa para evitar
   recursão ilimitada.
========================================================= */

function localizarProdutos(
  raiz: unknown,

  controle: ControleExtracao,

  maximoProdutos: number,
): ObjetoJson[] {
  const encontrados: ObjetoJson[] = [];

  const pilha: Array<{
    valor: unknown;

    profundidade: number;
  }> = [
    {
      valor: raiz,

      profundidade: 0,
    },
  ];

  while (pilha.length > 0) {
    if (
      controle.nosVisitados >=
        LIMITES_JSON_LD.maximoNos ||

      encontrados.length >=
        maximoProdutos
    ) {
      controle.limiteAtingido = true;

      break;
    }

    const atual = pilha.pop();

    if (!atual) {
      break;
    }

    controle.nosVisitados++;

    if (
      atual.profundidade >
        LIMITES_JSON_LD.maximoProfundidade
    ) {
      controle.limiteAtingido = true;

      continue;
    }

    const valor = atual.valor;

    if (ehObjeto(valor)) {
      if (
        possuiTipo(valor, "Product") ||

        possuiTipo(valor, "ProductGroup")
      ) {
        encontrados.push(valor);

        /*
         * As variações internas serão tratadas
         * pelo próprio extrator de produtos.
         */

        continue;
      }
    }

    const filhos =
      Array.isArray(valor)

        ? valor

        : ehObjeto(valor)

          ? Object.values(valor)

          : [];

    const espacoDisponivel = Math.max(
      0,

      LIMITES_JSON_LD.maximoNos -
        controle.nosVisitados -
        pilha.length,
    );

    if (
      filhos.length > espacoDisponivel
    ) {
      controle.limiteAtingido = true;
    }

    const quantidade = Math.min(
      filhos.length,

      espacoDisponivel,
    );

    for (
      let indice = quantidade - 1;

      indice >= 0;

      indice--
    ) {
      pilha.push({
        valor: filhos[indice],

        profundidade:
          atual.profundidade + 1,
      });
    }
  }

  return encontrados;
}

/* =========================================================
   IDENTIFICAR ATRIBUTO TYPE DO SCRIPT
========================================================= */

function ehScriptJsonLd(
  atributos: string,
): boolean {
  const expressao =
    /([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  for (
    const atributo of atributos.matchAll(
      expressao,
    )
  ) {
    if (
      atributo[1].toLowerCase() !== "type"
    ) {
      continue;
    }

    const tipo = (
      atributo[2] ??
      atributo[3] ??
      atributo[4] ??
      ""
    )
      .trim()
      .toLowerCase();

    return tipo === "application/ld+json";
  }

  return false;
}

/* =========================================================
   REMOVER PRODUTOS DUPLICADOS

   Prioriza identificadores fornecidos pelo
   Schema.org.
========================================================= */

function removerDuplicados(
  produtos: ProdutoJsonLd[],
): ProdutoJsonLd[] {
  const registrados = new Set<string>();

  const resultado: ProdutoJsonLd[] = [];

  for (const produto of produtos) {
    const identificador =
      produto.identificador

        ? `id:${produto.identificador}`

        : produto.sku

          ? `sku:${produto.sku}`

          : produto.gtin

            ? `gtin:${produto.gtin}`

            : produto.url

              ? `url:${produto.url}`

              : null;

    if (
      identificador &&
      registrados.has(identificador)
    ) {
      continue;
    }

    if (identificador) {
      registrados.add(identificador);
    }

    resultado.push(produto);
  }

  return resultado;
}

/* =========================================================
   EXTRATOR PRINCIPAL JSON-LD
========================================================= */

export function extrairJsonLd(
  html: string,

  urlBase: string,
): ResultadoExtracaoJsonLd {
  const avisos: string[] = [];

  const produtos: ProdutoJsonLd[] = [];

  let blocosEncontrados = 0;

  let blocosValidos = 0;

  let blocosInvalidos = 0;

  const controle: ControleExtracao = {
    nosVisitados: 0,

    limiteAtingido: false,
  };

  /* =======================================================
     VALIDAR HTML RECEBIDO
  ======================================================= */

  if (
    typeof html !== "string" ||
    html.trim().length === 0
  ) {
    return {
      produtos: [],

      blocosEncontrados: 0,

      blocosValidos: 0,

      blocosInvalidos: 0,

      limiteAtingido: false,

      avisos: [
        "Nenhum conteúdo HTML foi recebido.",
      ],
    };
  }

  if (
    Buffer.byteLength(html, "utf8") >
      LIMITES_JSON_LD.maximoBytesHtml
  ) {
    return {
      produtos: [],

      blocosEncontrados: 0,

      blocosValidos: 0,

      blocosInvalidos: 0,

      limiteAtingido: true,

      avisos: [
        "O HTML excede o limite permitido.",
      ],
    };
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
    return {
      produtos: [],

      blocosEncontrados: 0,

      blocosValidos: 0,

      blocosInvalidos: 0,

      limiteAtingido: false,

      avisos: [
        "A URL base do fornecedor é inválida.",
      ],
    };
  }

  /* =======================================================
     LOCALIZAR BLOCOS SCRIPT

     Nenhum script será executado.

     Apenas o conteúdo identificado como
     application/ld+json será processado.
  ======================================================= */

  const expressaoScripts =
    /<script\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>([\s\S]*?)<\/script\s*>/gi;

  for (
    const correspondencia of html.matchAll(
      expressaoScripts,
    )
  ) {
    const atributos =
      correspondencia[1] ?? "";

    if (!ehScriptJsonLd(atributos)) {
      continue;
    }

    if (
      blocosEncontrados >=
        LIMITES_JSON_LD.maximoBlocos
    ) {
      controle.limiteAtingido = true;

      break;
    }

    blocosEncontrados++;

    const conteudo = (
      correspondencia[2] ?? ""
    )
      .replace(/^\uFEFF/, "")
      .trim();

    if (
      !conteudo ||

      Buffer.byteLength(
        conteudo,

        "utf8",
      ) >
        LIMITES_JSON_LD.maximoBytesPorBloco
    ) {
      blocosInvalidos++;

      continue;
    }

    /* =====================================================
       CONVERTER JSON COM SEGURANÇA
    ===================================================== */

    let dados: unknown;

    try {
      dados = JSON.parse(conteudo);

      blocosValidos++;

    } catch {
      blocosInvalidos++;

      continue;
    }

    /* =====================================================
       LOCALIZAR PRODUTOS
    ===================================================== */

    const restantes =
      LIMITES_JSON_LD.maximoProdutos -
        produtos.length;

    if (restantes <= 0) {
      controle.limiteAtingido = true;

      break;
    }

    const objetos = localizarProdutos(
      dados,

      controle,

      restantes,
    );

    /* =====================================================
       EXTRAIR INFORMAÇÕES
    ===================================================== */

    for (const objeto of objetos) {
      const produto = extrairProduto(
        objeto,

        urlBase,
      );

      if (
        produto.nome ||

        produto.sku ||

        produto.gtin ||

        produto.variacoes.length > 0
      ) {
        produtos.push(produto);
      }
    }

    if (
      controle.nosVisitados >=
        LIMITES_JSON_LD.maximoNos
    ) {
      break;
    }
  }

  /* =======================================================
     GERAR AVISOS
  ======================================================= */

  if (blocosEncontrados === 0) {
    avisos.push(
      "Nenhum bloco JSON-LD foi encontrado.",
    );
  }

  if (blocosInvalidos > 0) {
    avisos.push(
      `${blocosInvalidos} bloco(s) JSON-LD inválido(s) foram ignorados.`,
    );
  }

  if (produtos.length === 0) {
    avisos.push(
      "Nenhum produto estruturado foi identificado.",
    );
  }

  if (controle.limiteAtingido) {
    avisos.push(
      "Um limite de processamento foi atingido. Os dados podem estar incompletos.",
    );
  }

  /* =======================================================
     RETORNAR RESULTADO
  ======================================================= */

  return {
    produtos:
      removerDuplicados(produtos),

    blocosEncontrados,

    blocosValidos,

    blocosInvalidos,

    limiteAtingido:
      controle.limiteAtingido,

    avisos,
  };
}