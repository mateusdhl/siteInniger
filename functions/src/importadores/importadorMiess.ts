import {
  VERSAO_CONTRATO_IMPORTADOR,
} from "./contratoImportador";

import type {
  ImportadorProduto,
  IdentificacaoImportador,
  CapacidadesImportador,
  ContextoIdentificacaoImportador,
  ContextoExecucaoImportador,
  ResultadoCompatibilidadeImportador,
} from "./contratoImportador";

import type {
  ResultadoExtracaoProduto,
  CodigoErroImportacao,
  AvisoImportacao,
  RastreabilidadeImportacao,
  MetricasImportacao,
} from "../types/importacaoProduto";

import {
  criarImportadorGenerico,
} from "./importadorGenerico";

/* =========================================================
   INNIGER — IMPORTADOR MIESS

   Adaptador específico para importação de produtos
   disponibilizados pelo fornecedor Miess.

   Responsabilidades:
   - Identificar páginas compatíveis.
   - Validar os domínios específicos da Miess.
   - Respeitar as autorizações do fornecedor.
   - Reutilizar o importador genérico.
   - Identificar possíveis referências externas.
   - Preservar a rastreabilidade.
   - Sinalizar informações que exigem revisão.

   Não realiza:
   - Requisições fora do cliente HTTP seguro.
   - Cadastro automático de produtos.
   - Publicação automática.
   - Alteração de estoque próprio.
   - Definição de preços internos.
   - Download de imagens.
   - Gravações diretas no Firestore.
   - Acesso a credenciais administrativas.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES ESPECÍFICAS DO FORNECEDOR
========================================================= */

const CONFIGURACAO_MIESS = Object.freeze({
  adaptadorId: "miess-v1",

  versao: "1.0.0",

  dominios: Object.freeze([
    "www.miess.com.br",

    "miess.com.br",
  ]),

  maximoCaracteresUrl: 2048,

  minimoDigitosReferencia: 4,

  maximoDigitosReferencia: 30,
});

/* =========================================================
   IDENTIFICAÇÃO DO ADAPTADOR
========================================================= */

const IDENTIFICACAO: IdentificacaoImportador = {
  id:
    CONFIGURACAO_MIESS.adaptadorId,

  nome: "Importador Miess",

  descricao:
    "Adaptador especializado em páginas públicas de produtos da Miess.",

  versao:
    CONFIGURACAO_MIESS.versao,

  versaoContrato:
    VERSAO_CONTRATO_IMPORTADOR,

  plataformas: [
    "vtex",

    "proprietaria",

    "desconhecida",
  ],

  tiposIntegracao: [
    "url",
  ],

  dominiosSuportados: [
    ...CONFIGURACAO_MIESS.dominios,
  ],

  metodosExtracao: [
    "json_ld",

    "open_graph",

    "metadados_html",
  ],

  generico: false,

  prioridade: 100,
};

/* =========================================================
   CAPACIDADES DO ADAPTADOR

   Funcionalidades ainda não implementadas
   permanecem desabilitadas.
========================================================= */

const CAPACIDADES: CapacidadesImportador = {
  identificacao: true,

  classificacao: true,

  descricoes: true,

  fichaTecnica: true,

  atributos: true,

  precos: true,

  precosAtacado: false,

  disponibilidade: true,

  quantidadeEstoque: false,

  imagens: true,

  videos: false,

  variacoes: false,

  dimensoes: false,

  seo: true,
};

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface UrlProdutoMiess {
  readonly url: string;

  readonly dominio: string;

  readonly caminho: string;

  readonly slugExterno: string;

  readonly referenciaCandidata:
    string | null;
}

/* =========================================================
   VALIDAR DOMÍNIO MIESS

   Correspondência exata.

   Não permite domínios semelhantes ou
   subdomínios não cadastrados.
========================================================= */

function dominioMiessValido(
  dominio: string,
): boolean {
  const normalizado =
    dominio.trim().toLowerCase();

  return CONFIGURACAO_MIESS
    .dominios
    .some(
      (permitido) =>
        permitido === normalizado,
    );
}

/* =========================================================
   VALIDAR AUTORIZAÇÃO DO FORNECEDOR

   O domínio precisa ser reconhecido pelo
   adaptador e autorizado pelo backend.
========================================================= */

function dominioFornecedorAutorizado(
  dominio: string,

  dominiosPermitidos:
    readonly string[],
): boolean {
  if (!dominioMiessValido(dominio)) {
    return false;
  }

  const normalizado =
    dominio.trim().toLowerCase();

  return dominiosPermitidos.some(
    (permitido) =>
      permitido.trim().toLowerCase() ===
        normalizado,
  );
}

/* =========================================================
   EXTRAIR REFERÊNCIA CANDIDATA DA URL

   Exemplo:

   /nome-do-produto-4500495553/p

   Resultado:

   4500495553

   IMPORTANTE:

   A referência encontrada na URL não representa
   necessariamente um SKU ou GTIN oficial.

   Não deve substituir identificadores confirmados
   por outras fontes.
========================================================= */

function extrairReferenciaCandidata(
  slug: string,
): string | null {
  const correspondencia =
    slug.match(/-(\d+)$/);

  const referencia =
    correspondencia?.[1];

  if (!referencia) {
    return null;
  }

  if (
    referencia.length <
      CONFIGURACAO_MIESS
        .minimoDigitosReferencia ||

    referencia.length >
      CONFIGURACAO_MIESS
        .maximoDigitosReferencia
  ) {
    return null;
  }

  return referencia;
}

/* =========================================================
   ANALISAR URL DE PRODUTO

   Esta validação identifica o formato da página.

   Não substitui as validações de DNS, IP e
   redirecionamentos do cliente HTTP seguro.
========================================================= */

function analisarUrlProdutoMiess(
  valor: string,
): UrlProdutoMiess | null {
  if (
    typeof valor !== "string" ||

    valor.length === 0 ||

    valor.length >
      CONFIGURACAO_MIESS
        .maximoCaracteresUrl ||

    // eslint-disable-next-line no-control-regex -- Rejeita caracteres de controle intencionalmente na validacao de entrada.
    /[\u0000-\u0020\u007F\\]/.test(valor)
  ) {
    return null;
  }

  try {
    const url = new URL(valor);

    /* =====================================================
       VALIDAR PROTOCOLO E CREDENCIAIS
    ===================================================== */

    if (
      url.protocol !== "https:" ||

      url.username ||

      url.password ||

      url.port ||

      url.hash
    ) {
      return null;
    }

    /* =====================================================
       VALIDAR DOMÍNIO
    ===================================================== */

    const dominio =
      url.hostname.toLowerCase();

    if (!dominioMiessValido(dominio)) {
      return null;
    }

    /* =====================================================
       VALIDAR CAMINHO DO PRODUTO
    ===================================================== */

    const caminho =
      url.pathname.replace(/\/+$/, "");

    const correspondencia =
      caminho.match(
        /^\/([^/]+)\/p$/i,
      );

    if (!correspondencia?.[1]) {
      return null;
    }

    const slugExterno =
      decodeURIComponent(
        correspondencia[1],
      );

    if (
      !slugExterno ||

      slugExterno.length > 500 ||

      // eslint-disable-next-line no-control-regex -- Rejeita caracteres de controle intencionalmente na validacao de entrada.
      /[/\\\u0000-\u001F\u007F]/
        .test(slugExterno)
    ) {
      return null;
    }

    /* =====================================================
       RETORNAR INFORMAÇÕES DA URL
    ===================================================== */

    return {
      url: url.href,

      dominio,

      caminho,

      slugExterno,

      referenciaCandidata:
        extrairReferenciaCandidata(
          slugExterno,
        ),
    };

  } catch {
    return null;
  }
}

/* =========================================================
   CATÁLOGO PÚBLICO VTEX DA MIESS

   A página de produto da Miess não publica JSON-LD nem
   metadados Open Graph de produto. A loja roda em VTEX,
   cuja API pública de catálogo devolve os dados do
   produto pelo mesmo slug da URL.

   Os dados são convertidos em um bloco JSON-LD Product
   e entregues ao importador genérico, que continua
   aplicando as permissões do fornecedor (imagens,
   descrições, preços) e a rastreabilidade.
========================================================= */

interface ResultadoCatalogoVtex {
  readonly jsonLd: string;

  readonly quantidadeVariacoes: number;
}

function textoVtex(
  valor: unknown,
  maximo = 2000,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const texto = valor.trim();

  return texto.length > 0 && texto.length <= maximo
    ? texto
    : null;
}

function numeroVtex(valor: unknown): number | null {
  return typeof valor === "number" &&
    Number.isFinite(valor) &&
    valor >= 0
    ? valor
    : null;
}

function registroVtex(
  valor: unknown,
): Record<string, unknown> | null {
  return typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
    ? valor as Record<string, unknown>
    : null;
}

export function converterCatalogoVtexMiess(
  corpo: string,
  slugExterno: string,
  urlProduto: string,
): ResultadoCatalogoVtex | null {
  let dados: unknown;

  try {
    dados = JSON.parse(corpo);
  } catch {
    return null;
  }

  if (!Array.isArray(dados) || dados.length !== 1) {
    return null;
  }

  const produto = registroVtex(dados[0]);

  if (!produto) {
    return null;
  }

  const linkText = textoVtex(produto.linkText, 500);

  if (
    !linkText ||
    linkText.toLowerCase() !== slugExterno.toLowerCase()
  ) {
    return null;
  }

  const nome = textoVtex(produto.productName, 300);

  if (!nome) {
    return null;
  }

  const itens = Array.isArray(produto.items)
    ? produto.items
        .map(registroVtex)
        .filter((item): item is Record<string, unknown> => item !== null)
    : [];

  const item = itens[0] ?? null;

  const vendedores = item && Array.isArray(item.sellers)
    ? item.sellers
        .map(registroVtex)
        .filter((v): v is Record<string, unknown> => v !== null)
    : [];

  const vendedor =
    vendedores.find((v) => v.sellerDefault === true) ??
    vendedores[0] ??
    null;

  const oferta = vendedor
    ? registroVtex(vendedor.commertialOffer)
    : null;

  const preco = oferta ? numeroVtex(oferta.Price) : null;

  const quantidade = oferta
    ? numeroVtex(oferta.AvailableQuantity)
    : null;

  const ean = item ? textoVtex(item.ean, 20) : null;

  const gtin = ean && /^(\d{8}|\d{12,14})$/.test(ean)
    ? ean
    : null;

  const referencia =
    textoVtex(produto.productReference, 100) ??
    textoVtex(produto.productReferenceCode, 100);

  const categorias = Array.isArray(produto.categories)
    ? produto.categories
        .map((c) => textoVtex(c, 300))
        .filter((c): c is string => c !== null)
    : [];

  const categoria = categorias[0]
    ? categorias[0]
        .split("/")
        .map((parte) => parte.trim())
        .filter(Boolean)
        .join(" > ")
    : null;

  const imagens = item && Array.isArray(item.images)
    ? item.images
        .map(registroVtex)
        .map((img) => (img ? textoVtex(img.imageUrl, 1000) : null))
        .filter((url): url is string =>
          url !== null && url.startsWith("https://"))
        .slice(0, 10)
    : [];

  const marca = textoVtex(produto.brand, 200);

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: nome,
    url: urlProduto,
    ...(textoVtex(produto.productId, 50)
      ? { productID: textoVtex(produto.productId, 50) }
      : {}),
    ...(referencia ? { sku: referencia, mpn: referencia } : {}),
    ...(gtin ? { gtin } : {}),
    ...(marca ? { brand: { "@type": "Brand", name: marca } } : {}),
    ...(categoria ? { category: categoria } : {}),
    ...(textoVtex(produto.description, 20000)
      ? { description: textoVtex(produto.description, 20000) }
      : {}),
    ...(imagens.length > 0 ? { image: imagens } : {}),
    ...(preco !== null && preco > 0
      ? {
          offers: {
            "@type": "Offer",
            url: urlProduto,
            price: preco.toFixed(2),
            priceCurrency: "BRL",
            availability:
              quantidade !== null && quantidade > 0
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };

  return {
    // Impede que o conteúdo externo feche a tag <script>.
    jsonLd: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),

    quantidadeVariacoes: itens.length,
  };
}

function injetarJsonLd(
  html: string,
  jsonLd: string,
): string {
  const bloco =
    `<script type="application/ld+json">${jsonLd}</script>`;

  const fimHead = html.search(/<\/head\s*>/i);

  return fimHead >= 0
    ? html.slice(0, fimHead) + bloco + html.slice(fimHead)
    : bloco + html;
}

/* =========================================================
   CONSTRUIR MÉTRICAS
========================================================= */

function construirMetricas(
  contexto: ContextoExecucaoImportador,
): MetricasImportacao {
  const consumo =
    contexto.clienteHttp.obterConsumo();

  return {
    duracaoMilissegundos:
      consumo.tempoDecorridoMs,

    quantidadeRequisicoes:
      consumo.requisicoesRealizadas,

    quantidadeRedirecionamentos:
      consumo.redirecionamentosRealizados,

    bytesRecebidos:
      consumo.bytesRecebidos,

    imagensEncontradas: 0,

    variacoesEncontradas: 0,

    tentativas: 1,
  };
}

/* =========================================================
   CONSTRUIR FALHA CONTROLADA
========================================================= */

function construirFalha(
  contexto: ContextoExecucaoImportador,

  codigo: CodigoErroImportacao,

  mensagem: string,

  permiteNovaTentativa = false,
): ResultadoExtracaoProduto {
  return {
    sucesso: false,

    erro: {
      codigo,

      mensagem,

      permiteNovaTentativa,

      statusHttpExterno: null,
    },

    avisos: [],

    metricas:
      construirMetricas(contexto),
  };
}

/* =========================================================
   ADICIONAR AVISO

   Respeita os limites definidos no contexto
   central de importação.
========================================================= */

function adicionarAviso(
  avisos: AvisoImportacao[],

  aviso: AvisoImportacao,

  limite: number,
): void {
  if (avisos.length >= limite) {
    return;
  }

  const duplicado = avisos.some(
    (existente) =>
      existente.codigo === aviso.codigo &&

      existente.campo === aviso.campo &&

      existente.mensagem === aviso.mensagem,
  );

  if (!duplicado) {
    avisos.push(aviso);
  }
}

/* =========================================================
   ADICIONAR RASTREABILIDADE
========================================================= */

function adicionarRastreabilidade(
  rastreabilidade:
    RastreabilidadeImportacao[],

  registro: RastreabilidadeImportacao,

  limite: number,
): void {
  if (
    rastreabilidade.length >= limite
  ) {
    return;
  }

  const existente =
    rastreabilidade.some(
      (item) =>
        item.campo === registro.campo,
    );

  if (!existente) {
    rastreabilidade.push(registro);
  }
}

/* =========================================================
   IMPORTADOR MIESS
========================================================= */

export class ImportadorMiess
  implements ImportadorProduto {

  public readonly identificacao =
    IDENTIFICACAO;

  public readonly capacidades =
    CAPACIDADES;

  /*
   * Reutiliza o adaptador genérico.
   *
   * Nenhum extrator será duplicado.
   */

  private readonly importadorGenerico =
    criarImportadorGenerico();

  /* =======================================================
     VERIFICAR COMPATIBILIDADE
  ======================================================= */

  public verificarCompatibilidade(
    contexto: ContextoIdentificacaoImportador,
  ): ResultadoCompatibilidadeImportador {

    /* =====================================================
       VALIDAR URL
    ===================================================== */

    const produto =
      analisarUrlProdutoMiess(
        contexto.url,
      );

    if (!produto) {
      return {
        compativel: false,

        motivo:
          "A URL não corresponde a uma página de produto Miess suportada.",
      };
    }

    /* =====================================================
       VALIDAR AUTORIZAÇÃO DO FORNECEDOR
    ===================================================== */

    if (
      !dominioFornecedorAutorizado(
        produto.dominio,

        contexto.fornecedor
          .dominiosPermitidos,
      )
    ) {
      return {
        compativel: false,

        motivo:
          "O domínio Miess não está autorizado para este fornecedor.",
      };
    }

    /* =====================================================
       VALIDAR ADAPTADOR CONFIGURADO
    ===================================================== */

    const adaptadorConfigurado =
      contexto.fornecedor.adaptadorId;

    if (
      adaptadorConfigurado !== null &&

      adaptadorConfigurado !==
        CONFIGURACAO_MIESS.adaptadorId
    ) {
      return {
        compativel: false,

        motivo:
          "O fornecedor está vinculado a outro adaptador.",
      };
    }

    /* =====================================================
       VALIDAR AUTENTICAÇÃO EXTERNA
    ===================================================== */

    if (
      contexto.fornecedor
        .requerAutenticacaoExterna
    ) {
      return {
        compativel: false,

        motivo:
          "A integração autenticada com a Miess ainda não está disponível.",
      };
    }

    /* =====================================================
       RETORNAR COMPATIBILIDADE

       O formato da URL não é suficiente para
       confirmar a plataforma tecnológica.
    ===================================================== */

    return {
      compativel: true,

      confianca: 95,

      plataforma:
        contexto.plataformaDetectada ??
          "desconhecida",

      motivo:
        "Página de produto Miess reconhecida e autorizada.",
    };
  }

  /* =======================================================
     EXECUTAR IMPORTAÇÃO
  ======================================================= */

  public async importar(
    contexto: ContextoExecucaoImportador,
  ): Promise<ResultadoExtracaoProduto> {
    try {
      /* ===================================================
         VALIDAR CANCELAMENTO
      =================================================== */

      contexto.signal.throwIfAborted();

      /* ===================================================
         ANALISAR URL ORIGINAL
      =================================================== */

      const produtoUrl =
        analisarUrlProdutoMiess(
          contexto.url,
        );

      if (!produtoUrl) {
        return construirFalha(
          contexto,

          "DADOS_INSUFICIENTES",

          "Informe uma URL válida de produto da Miess.",
        );
      }

      /* ===================================================
         VALIDAR COMPATIBILIDADE
      =================================================== */

      const compatibilidade =
        this.verificarCompatibilidade(
          contexto,
        );

      if (!compatibilidade.compativel) {
        return construirFalha(
          contexto,

          contexto.fornecedor
            .requerAutenticacaoExterna

              ? "AUTENTICACAO_EXTERNA_NECESSARIA"

              : "DOMINIO_NAO_AUTORIZADO",

          compatibilidade.motivo,
        );
      }

      /* ===================================================
         OBTER PÁGINA PELO CLIENTE HTTP SEGURO

         Reutiliza uma página previamente obtida
         pelo serviço central, quando disponível.
      =================================================== */

      let paginaInicial =
        contexto.paginaInicial;

      if (!paginaInicial) {
        const resposta =
          await contexto.clienteHttp.obter({
            url: produtoUrl.url,

            tiposConteudoAceitos: [
              "text/html",

              "application/xhtml+xml",
            ],
          });

        if (!resposta.sucesso) {
          return {
            sucesso: false,

            erro: resposta.erro,

            avisos: [],

            metricas:
              construirMetricas(contexto),
          };
        }

        paginaInicial = {
          url:
            resposta.resposta.urlFinal,

          tipoConteudo:
            resposta.resposta.tipoConteudo,

          corpo:
            resposta.resposta.corpo,

          tamanhoBytes:
            resposta.resposta.tamanhoBytes,
        };
      }

      contexto.signal.throwIfAborted();

      /* ===================================================
         VALIDAR PÁGINA FINAL

         Um redirecionamento autorizado pelo
         cliente HTTP ainda precisa corresponder
         a uma página de produto Miess.
      =================================================== */

      const produtoFinal =
        analisarUrlProdutoMiess(
          paginaInicial.url,
        );

      if (
        !produtoFinal ||

        !dominioFornecedorAutorizado(
          produtoFinal.dominio,

          contexto.fornecedor
            .dominiosPermitidos,
        )
      ) {
        return construirFalha(
          contexto,

          "REDIRECIONAMENTO_NAO_PERMITIDO",

          "O endereço final não corresponde a uma página Miess autorizada.",
        );
      }

      /* ===================================================
         VALIDAR TIPO E TAMANHO DA RESPOSTA
      =================================================== */

      if (
        paginaInicial.tipoConteudo !==
          "text/html" &&

        paginaInicial.tipoConteudo !==
          "application/xhtml+xml"
      ) {
        return construirFalha(
          contexto,

          "TIPO_CONTEUDO_INVALIDO",

          "A Miess não retornou uma página HTML compatível.",
        );
      }

      if (
        paginaInicial.tamanhoBytes >
          contexto.limites
            .maximoBytesPorResposta ||

        Buffer.byteLength(
          paginaInicial.corpo,

          "utf8",
        ) >
          contexto.limites
            .maximoBytesPorResposta
      ) {
        return construirFalha(
          contexto,

          "RESPOSTA_MUITO_GRANDE",

          "A página Miess excede o tamanho permitido.",
        );
      }

      /* ===================================================
         REUTILIZAR IMPORTADOR GENÉRICO

         A mesma página será utilizada pelos
         três extratores.

         Não será necessária uma segunda
         requisição HTTP.
      =================================================== */

      /* ===================================================
         COMPLEMENTAR COM O CATÁLOGO PÚBLICO VTEX

         Falhas aqui não interrompem a importação:
         o importador genérico ainda analisa o HTML.
      =================================================== */

      let quantidadeVariacoesVtex = 0;

      const respostaCatalogo =
        await contexto.clienteHttp.obter({
          url:
            `https://${produtoFinal.dominio}` +
            "/api/catalog_system/pub/products/search/" +
            encodeURIComponent(produtoFinal.slugExterno) +
            "/p",

          tiposConteudoAceitos: [
            "application/json",
          ],
        });

      contexto.signal.throwIfAborted();

      if (respostaCatalogo.sucesso) {
        const catalogo =
          converterCatalogoVtexMiess(
            respostaCatalogo.resposta.corpo,

            produtoFinal.slugExterno,

            paginaInicial.url,
          );

        if (catalogo) {
          quantidadeVariacoesVtex =
            catalogo.quantidadeVariacoes;

          paginaInicial = {
            ...paginaInicial,

            corpo: injetarJsonLd(
              paginaInicial.corpo,

              catalogo.jsonLd,
            ),
          };
        }
      }

      const contextoGenerico:
        ContextoExecucaoImportador = {
          ...contexto,

          paginaInicial,
        };

      const resultado =
        await this.importadorGenerico
          .importar(
            contextoGenerico,
          );

      if (!resultado.sucesso) {
        return resultado;
      }

      contexto.signal.throwIfAborted();

      /* ===================================================
         PRESERVAR AVISOS E RASTREABILIDADE
      =================================================== */

      const avisos = [
        ...resultado.avisos,
      ];

      const rastreabilidade = [
        ...resultado.rastreabilidade,
      ];

      const dados =
        resultado.dados;

      /* ===================================================
         ANALISAR REFERÊNCIA EXTERNA

         Não altera o SKU externo.

         Não altera o GTIN.

         Não transforma automaticamente o
         código presente na URL em um
         identificador oficial.
      =================================================== */

      const referenciaCandidata =
        produtoFinal.referenciaCandidata;

      if (referenciaCandidata) {
        const identificacao =
          dados.identificacao;

        const referenciaConfirmada =
          identificacao.produtoExternoId ===
            referenciaCandidata ||

          identificacao.skuExterno ===
            referenciaCandidata ||

          identificacao.referencia ===
            referenciaCandidata;

        if (!referenciaConfirmada) {
          adicionarAviso(
            avisos,

            {
              codigo:
                "CAMPO_NAO_ENCONTRADO",

              campo:
                "identificacao.produtoExternoId",

              mensagem:
                "Referência candidata encontrada na URL: " +
                referenciaCandidata +
                ". Confirme o identificador oficial do produto.",

              exigeRevisao: true,
            },

            contexto.limites
              .maximoAvisos,
          );

          adicionarRastreabilidade(
            rastreabilidade,

            {
              campo:
                "identificacao.produtoExternoId",

              status: "nao_encontrado",

              evidencias: [],

              exigeRevisao: true,

              observacao:
                "Referência candidata não confirmada: " +
                referenciaCandidata,
            },

            contexto.limites
              .maximoCamposRastreabilidade,
          );
        }
      }

      /* ===================================================
         IDENTIFICAR ALTERAÇÃO DE REFERÊNCIA

         Caso a página original seja redirecionada
         para outro código de produto, exigir
         revisão administrativa.
      =================================================== */

      if (
        produtoUrl.referenciaCandidata &&

        produtoFinal.referenciaCandidata &&

        produtoUrl.referenciaCandidata !==
          produtoFinal.referenciaCandidata
      ) {
        adicionarAviso(
          avisos,

          {
            codigo:
              "CAMPO_CONFLITANTE",

            campo:
              "identificacao.produtoExternoId",

            mensagem:
              "A referência candidata da URL original é diferente da referência da página final.",

            exigeRevisao: true,
          },

          contexto.limites
            .maximoAvisos,
        );
      }

      if (quantidadeVariacoesVtex > 1) {
        adicionarAviso(
          avisos,

          {
            codigo:
              "EXTRACAO_PARCIAL",

            campo:
              "variacoes",

            mensagem:
              `O produto possui ${quantidadeVariacoesVtex} variações na Miess; foram usados os dados da primeira. Confira cor, tamanho e preço.`,

            exigeRevisao: true,
          },

          contexto.limites
            .maximoAvisos,
        );
      }

      /* ===================================================
         VALIDAR PREÇOS DA MIESS

         A implementação inicial não identifica
         condições comerciais exclusivas de
         revendedores ou preços negociados.
      =================================================== */

      if (
        contexto.fornecedor
          .permiteImportacaoPrecos &&

        dados.precificacao
          .precoAnunciadoCentavos !== null
      ) {
        adicionarAviso(
          avisos,

          {
            codigo:
              "EXTRACAO_PARCIAL",

            campo:
              "precificacao",

            mensagem:
              "O preço público da Miess não representa necessariamente o custo de aquisição da Inniger.",

            exigeRevisao: true,
          },

          contexto.limites
            .maximoAvisos,
        );
      }

      /* ===================================================
         VALIDAR ESTOQUE EXTERNO

         Disponibilidade anunciada não representa
         confirmação da quantidade em estoque.
      =================================================== */

      if (
        contexto.fornecedor
          .permiteImportacaoEstoque
      ) {
        adicionarAviso(
          avisos,

          {
            codigo:
              "ESTOQUE_NAO_IDENTIFICADO",

            campo:
              "disponibilidade.quantidadeDisponivel",

            mensagem:
              "O estoque real da Miess precisa de confirmação por uma integração autorizada.",

            exigeRevisao: true,
          },

          contexto.limites
            .maximoAvisos,
        );
      }

      /* ===================================================
         RECALCULAR QUALIDADE DA IMPORTAÇÃO
      =================================================== */

      const contarStatus = (
        status:
          RastreabilidadeImportacao["status"],
      ): number =>
        rastreabilidade.filter(
          (item) =>
            item.status === status,
        ).length;

      const camposAvaliados =
        rastreabilidade.length;

      const camposExtraidos =
        contarStatus("extraido");

      const camposNormalizados =
        contarStatus("normalizado");

      const camposDerivados =
        contarStatus("derivado");

      const camposAusentes =
        contarStatus("nao_encontrado");

      const camposInvalidos =
        contarStatus("invalido");

      const camposConflitantes =
        contarStatus("conflitante");

      const camposRestritos =
        contarStatus("restrito");

      const camposPermitidos =
        camposAvaliados -
          camposRestritos;

      const completudePercentual =
        camposPermitidos > 0

          ? Math.round(
              (
                camposExtraidos +
                camposNormalizados +
                camposDerivados
              ) /
                camposPermitidos *
                100,
            )

          : 0;

      const possuiConflitos =
        camposConflitantes > 0 ||

        avisos.some(
          (aviso) =>
            aviso.codigo ===
              "CAMPO_CONFLITANTE",
        );

      /* ===================================================
         VALIDAR TEMPO E CANCELAMENTO
      =================================================== */

      contexto.signal.throwIfAborted();

      const consumo =
        contexto.clienteHttp
          .obterConsumo();

      if (consumo.tempoRestanteMs <= 0) {
        return construirFalha(
          contexto,

          "TEMPO_LIMITE_EXCEDIDO",

          "O tempo total da importação Miess foi excedido.",

          true,
        );
      }

      /* ===================================================
         RETORNAR RESULTADO FINAL

         Nenhum produto será cadastrado nesta
         etapa.

         O resultado permanece pendente de
         revisão administrativa.
      =================================================== */

      return {
        ...resultado,

        status: "parcial",

        dados,

        avisos,

        rastreabilidade,

        qualidade: {
          ...resultado.qualidade,

          camposAvaliados,

          camposExtraidos,

          camposNormalizados,

          camposDerivados,

          camposAusentes,

          camposInvalidos,

          camposConflitantes,

          camposRestritos,

          completudePercentual,

          confiancaGeral:
            possuiConflitos

              ? "baixa"

              : resultado.qualidade
                  .confiancaGeral,

          exigeRevisao: true,
        },

        metricas: {
          ...resultado.metricas,

          duracaoMilissegundos:
            consumo.tempoDecorridoMs,

          quantidadeRequisicoes:
            consumo.requisicoesRealizadas,

          quantidadeRedirecionamentos:
            consumo.redirecionamentosRealizados,

          bytesRecebidos:
            consumo.bytesRecebidos,
        },
      };

    } catch {
      if (contexto.signal.aborted) {
        return construirFalha(
          contexto,

          "IMPORTACAO_CANCELADA",

          "A importação Miess foi cancelada.",
        );
      }

      return construirFalha(
        contexto,

        "FALHA_EXTRACAO",

        "Não foi possível concluir a importação do produto Miess.",
      );
    }
  }
}

/* =========================================================
   FÁBRICA DO IMPORTADOR MIESS
========================================================= */

export function criarImportadorMiess():
  ImportadorProduto {
  return new ImportadorMiess();
}