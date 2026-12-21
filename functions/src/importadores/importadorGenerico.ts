import { randomUUID } from "node:crypto";

import {
  VERSAO_CONTRATO_IMPORTADOR,
} from "./contratoImportador";

import type {
  ImportadorProduto,
  ContextoIdentificacaoImportador,
  ContextoExecucaoImportador,
  ResultadoCompatibilidadeImportador,
  IdentificacaoImportador,
  CapacidadesImportador,
} from "./contratoImportador";

import {
  PLATAFORMAS_FORNECEDOR,
} from "../types/importacaoProduto";

import type {
  DadosProdutoImportado,
  ResultadoExtracaoProduto,
  CodigoErroImportacao,
  CodigoAvisoImportacao,
  AvisoImportacao,
  MetodoExtracao,
  RastreabilidadeImportacao,
  MetricasImportacao,
  QualidadeImportacao,
  PrecificacaoProdutoImportado,
  MidiaProdutoImportada,
} from "../types/importacaoProduto";

import {
  normalizarTexto,
  normalizarNomeProduto,
  normalizarMarca,
  normalizarSku,
  normalizarReferencia,
  normalizarGtin,
  normalizarDescricao,
  normalizarDescricaoCurta,
  normalizarPrecoCentavos,
  normalizarDisponibilidade,
  normalizarListaTextos,
  normalizarImagens,
  normalizarUrlReferencia,
  normalizarAtributos,
  gerarSlugProduto,
} from "./normalizadorProduto";

import {
  extrairJsonLd,
} from "./extratores/extratorJsonLd";

import type {
  ProdutoJsonLd,
} from "./extratores/extratorJsonLd";

import {
  extrairOpenGraph,
} from "./extratores/extratorOpenGraph";

import {
  extrairHtml,
} from "./extratores/extratorHtml";

/* =========================================================
   INNIGER — IMPORTADOR GENÉRICO

   Adaptador compartilhado entre fornecedores.

   Responsabilidades:
   - Verificar compatibilidade.
   - Obter HTML pelo cliente HTTP seguro.
   - Executar extratores.
   - Selecionar o produto principal.
   - Normalizar informações.
   - Respeitar permissões do fornecedor.
   - Identificar conflitos e campos ausentes.
   - Registrar rastreabilidade da extração.
   - Retornar dados para revisão administrativa.

   Não realiza:
   - Gravações no Firestore.
   - Cadastro automático.
   - Publicação de produtos.
   - Download de imagens.
   - Alterações de estoque próprio.
   - Definição de preços internos.
========================================================= */

/* =========================================================
   IDENTIFICAÇÃO DO ADAPTADOR
========================================================= */

const IDENTIFICACAO: IdentificacaoImportador = {
  id: "generico-v1",

  nome: "Importador genérico",

  descricao:
    "Importação de produtos por JSON-LD, Open Graph e HTML.",

  versao: "1.0.0",

  versaoContrato:
    VERSAO_CONTRATO_IMPORTADOR,

  plataformas: [
    ...PLATAFORMAS_FORNECEDOR,
  ],

  tiposIntegracao: ["url"],

  dominiosSuportados: [],

  metodosExtracao: [
    "json_ld",
    "open_graph",
    "metadados_html",
  ],

  generico: true,

  prioridade: 1,
};

/* =========================================================
   CAPACIDADES

   Recursos não implementados permanecem desabilitados.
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

interface CandidatoCampo {
  readonly valor: unknown;

  readonly metodo: MetodoExtracao;

  readonly referencia: string;
}

type FuncaoNormalizacao = (
  valor: unknown
) => string | null;

/* =========================================================
   VALIDAR DOMÍNIO AUTORIZADO

   Esta verificação não substitui a validação
   de DNS e IP realizada pelo cliente HTTP seguro.

   A correspondência é exata.
========================================================= */

function dominioAutorizado(
  url: string,

  dominios: readonly string[],
): boolean {
  try {
    const endereco = new URL(url);

    if (
      endereco.protocol !== "https:" ||
      endereco.username ||
      endereco.password ||
      endereco.port
    ) {
      return false;
    }

    const dominio =
      endereco.hostname.toLowerCase();

    return dominios.some(
      (permitido) =>
        permitido.trim().toLowerCase() ===
          dominio,
    );

  } catch {
    return false;
  }
}

/* =========================================================
   NORMALIZAR URL PARA COMPARAÇÃO

   Não utiliza parâmetros de consulta ou fragmentos
   para identificar a página principal.
========================================================= */

function chaveUrl(
  valor: string | null,
): string | null {
  if (!valor) {
    return null;
  }

  try {
    const url = new URL(valor);

    if (url.protocol !== "https:") {
      return null;
    }

    return (
      url.origin +
      url.pathname.replace(/\/+$/, "")
    );

  } catch {
    return null;
  }
}

/* =========================================================
   NORMALIZAR TEXTO PARA COMPARAÇÃO
========================================================= */

function chaveTexto(
  valor: string,
): string {
  return valor
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/* =========================================================
   SELECIONAR PRODUTO PRINCIPAL

   Evita selecionar automaticamente o primeiro
   produto quando existem recomendações ou
   múltiplos produtos no JSON-LD.
========================================================= */

function selecionarProdutoPrincipal(
  produtos: readonly ProdutoJsonLd[],

  urlFinal: string,

  tituloReferencia: string | null,
): ProdutoJsonLd | null {
  const urlEsperada =
    chaveUrl(urlFinal);

  const correspondenciasUrl =
    produtos.filter(
      (produto) =>
        urlEsperada !== null &&
        chaveUrl(produto.url) === urlEsperada,
    );

  if (correspondenciasUrl.length === 1) {
    return correspondenciasUrl[0];
  }

  const candidatos =
    correspondenciasUrl.length > 0
      ? correspondenciasUrl
      : produtos;

  if (tituloReferencia) {
    const titulo =
      chaveTexto(tituloReferencia);

    const correspondenciasNome =
      candidatos.filter(
        (produto) =>
          produto.nome !== null &&
          chaveTexto(produto.nome) === titulo,
      );

    if (
      correspondenciasNome.length === 1
    ) {
      return correspondenciasNome[0];
    }
  }

  if (
    produtos.length === 1 &&
    (
      produtos[0].url === null ||
      chaveUrl(produtos[0].url) ===
        urlEsperada
    )
  ) {
    return produtos[0];
  }

  return null;
}

/* =========================================================
   CONSTRUIR MÉTRICAS
========================================================= */

function construirMetricas(
  contexto: ContextoExecucaoImportador,

  imagensEncontradas = 0,

  variacoesEncontradas = 0,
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

    imagensEncontradas,

    variacoesEncontradas,

    tentativas: 1,
  };
}

/* =========================================================
   CONSTRUIR RESULTADO DE FALHA
========================================================= */

function construirFalha(
  contexto: ContextoExecucaoImportador,

  codigo: CodigoErroImportacao,

  mensagem: string,

  avisos: AvisoImportacao[] = [],

  permiteNovaTentativa = false,

  statusHttpExterno: number | null = null,
): ResultadoExtracaoProduto {
  return {
    sucesso: false,

    erro: {
      codigo,

      mensagem,

      permiteNovaTentativa,

      statusHttpExterno,
    },

    avisos,

    metricas:
      construirMetricas(contexto),
  };
}

/* =========================================================
   CONSTRUIR PREÇOS VAZIOS
========================================================= */

function criarPrecificacaoVazia():
  PrecificacaoProdutoImportado {
  return {
    moeda: null,

    precoAnunciadoCentavos: null,

    precoOriginalCentavos: null,

    precoPromocionalCentavos: null,

    precoAtacadoCentavos: null,

    quantidadeMinimaAtacado: null,

    quantidadePorEmbalagem: null,
  };
}

/* =========================================================
   NORMALIZAR MOEDA
========================================================= */

function normalizarMoeda(
  valor: unknown,
): string | null {
  if (typeof valor !== "string") {
    return null;
  }

  const moeda =
    valor.trim().toUpperCase();

  return /^[A-Z]{3}$/.test(moeda)
    ? moeda
    : null;
}

/* =========================================================
   IMPORTADOR GENÉRICO
========================================================= */

export class ImportadorGenerico
  implements ImportadorProduto {

  public readonly identificacao =
    IDENTIFICACAO;

  public readonly capacidades =
    CAPACIDADES;

  /* =======================================================
     VERIFICAR COMPATIBILIDADE
  ======================================================= */

  public verificarCompatibilidade(
    contexto: ContextoIdentificacaoImportador,
  ): ResultadoCompatibilidadeImportador {
    if (
      !dominioAutorizado(
        contexto.url,

        contexto.fornecedor
          .dominiosPermitidos,
      )
    ) {
      return {
        compativel: false,

        motivo:
          "Domínio não autorizado.",
      };
    }

    if (
      contexto.fornecedor
        .requerAutenticacaoExterna
    ) {
      return {
        compativel: false,

        motivo:
          "O fornecedor exige autenticação externa.",
      };
    }

    return {
      compativel: true,

      confianca: 40,

      plataforma:
        contexto.plataformaDetectada ??
        "desconhecida",

      motivo:
        "Fornecedor compatível com extração genérica de HTML.",
    };
  }

  /* =======================================================
     EXECUTAR IMPORTAÇÃO
  ======================================================= */

  public async importar(
    contexto: ContextoExecucaoImportador,
  ): Promise<ResultadoExtracaoProduto> {
    const avisos: AvisoImportacao[] = [];

    const rastreabilidade:
      RastreabilidadeImportacao[] = [];

    const metodos =
      new Set<MetodoExtracao>();

    let urlFinal = contexto.url;

    /* =====================================================
       REGISTRAR AVISO CONTROLADO
    ===================================================== */

    function adicionarAviso(
      codigo: CodigoAvisoImportacao,

      campo: string | null,

      mensagem: string,
    ): void {
      if (
        avisos.length >=
          contexto.limites.maximoAvisos
      ) {
        return;
      }

      const duplicado = avisos.some(
        (aviso) =>
          aviso.codigo === codigo &&
          aviso.campo === campo &&
          aviso.mensagem === mensagem,
      );

      if (duplicado) {
        return;
      }

      avisos.push({
        codigo,

        campo,

        mensagem,

        exigeRevisao: true,
      });
    }

    /* =====================================================
       REGISTRAR RASTREABILIDADE
    ===================================================== */

    function registrarCampo(
      registro: RastreabilidadeImportacao,
    ): void {
      if (
        rastreabilidade.length >=
          contexto.limites
            .maximoCamposRastreabilidade
      ) {
        return;
      }

      rastreabilidade.push(registro);
    }

    /* =====================================================
       SELECIONAR E NORMALIZAR CAMPO

       A ordem dos candidatos define a prioridade.

       Valores divergentes são sinalizados para
       revisão administrativa.
    ===================================================== */

    function selecionarCampo(
      campo: string,

      candidatos: readonly CandidatoCampo[],

      normalizador: FuncaoNormalizacao,

      autorizado = true,
    ): string | null {
      if (!autorizado) {
        registrarCampo({
          campo,

          status: "restrito",

          evidencias: [],

          exigeRevisao: true,

          observacao:
            "Importação não autorizada pelo fornecedor.",
        });

        return null;
      }

      const encontrados: Array<{
        valor: string;

        metodo: MetodoExtracao;

        referencia: string;
      }> = [];

      let possuiValorInvalido = false;

      for (const candidato of candidatos) {
        if (
          candidato.valor === null ||
          candidato.valor === undefined ||
          candidato.valor === ""
        ) {
          continue;
        }

        const valor =
          normalizador(candidato.valor);

        if (!valor) {
          possuiValorInvalido = true;

          continue;
        }

        encontrados.push({
          valor,

          metodo: candidato.metodo,

          referencia:
            candidato.referencia,
        });
      }

      if (encontrados.length === 0) {
        registrarCampo({
          campo,

          status:
            possuiValorInvalido
              ? "invalido"
              : "nao_encontrado",

          evidencias: [],

          exigeRevisao: true,

          observacao:
            possuiValorInvalido
              ? "Valor externo inválido."
              : "Campo não identificado.",
        });

        if (possuiValorInvalido) {
          adicionarAviso(
            "CAMPO_INVALIDO",

            campo,

            "O valor encontrado não passou pela normalização.",
          );
        }

        return null;
      }

      const selecionado =
        encontrados[0];

      const conflito =
        encontrados.some(
          (item) =>
            chaveTexto(item.valor) !==
              chaveTexto(
                selecionado.valor,
              ),
        );

      for (const item of encontrados) {
        metodos.add(item.metodo);
      }

      registrarCampo({
        campo,

        status:
          conflito
            ? "conflitante"
            : "normalizado",

        evidencias: encontrados
          .slice(
            0,

            contexto.limites
              .maximoEvidenciasPorCampo,
          )
          .map((item) => ({
            metodo: item.metodo,

            referencia:
              item.referencia,

            urlOrigem: urlFinal,

            confianca:
              item.metodo === "json_ld"
                ? "alta"
                : item.metodo === "open_graph"
                  ? "media"
                  : "baixa",
          })),

        exigeRevisao: true,

        observacao:
          conflito
            ? "As fontes apresentaram valores divergentes."
            : null,
      });

      if (conflito) {
        adicionarAviso(
          "CAMPO_CONFLITANTE",

          campo,

          "Foram encontrados valores diferentes para este campo.",
        );
      }

      return selecionado.valor;
    }

    /* =====================================================
       CRIAR CANDIDATOS DE EXTRAÇÃO
    ===================================================== */

    function jsonLd(
      valor: unknown,

      referencia: string,
    ): CandidatoCampo {
      return {
        valor,

        metodo: "json_ld",

        referencia,
      };
    }

    function openGraph(
      valor: unknown,

      referencia: string,
    ): CandidatoCampo {
      return {
        valor,

        metodo: "open_graph",

        referencia,
      };
    }

    function html(
      valor: unknown,

      referencia: string,
    ): CandidatoCampo {
      return {
        valor,

        metodo: "metadados_html",

        referencia,
      };
    }

    try {
      /* ===================================================
         VALIDAR CONTEXTO E CANCELAMENTO
      =================================================== */

      contexto.signal.throwIfAborted();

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
         OBTER HTML

         Reutiliza a página inicial quando disponível.

         Não realiza requisições fora do cliente
         HTTP seguro.
      =================================================== */

      let corpoHtml: string;

      let tipoConteudo: string;

      if (contexto.paginaInicial) {
        urlFinal =
          contexto.paginaInicial.url;

        corpoHtml =
          contexto.paginaInicial.corpo;

        tipoConteudo =
          contexto.paginaInicial
            .tipoConteudo;

      } else {
        const resultadoHttp =
          await contexto.clienteHttp.obter({
            url: contexto.url,

            tiposConteudoAceitos: [
              "text/html",

              "application/xhtml+xml",
            ],
          });

        if (!resultadoHttp.sucesso) {
          return construirFalha(
            contexto,

            resultadoHttp.erro.codigo,

            resultadoHttp.erro.mensagem,

            avisos,

            resultadoHttp.erro
              .permiteNovaTentativa,

            resultadoHttp.erro
              .statusHttpExterno,
          );
        }

        urlFinal =
          resultadoHttp.resposta.urlFinal;

        corpoHtml =
          resultadoHttp.resposta.corpo;

        tipoConteudo =
          resultadoHttp.resposta
            .tipoConteudo;
      }

      contexto.signal.throwIfAborted();

      /* ===================================================
         VALIDAR RESPOSTA RECEBIDA
      =================================================== */

      if (
        !dominioAutorizado(
          urlFinal,

          contexto.fornecedor
            .dominiosPermitidos,
        )
      ) {
        return construirFalha(
          contexto,

          "DOMINIO_NAO_AUTORIZADO",

          "A página final não pertence a um domínio autorizado.",
        );
      }

      if (
        tipoConteudo !== "text/html" &&
        tipoConteudo !==
          "application/xhtml+xml"
      ) {
        return construirFalha(
          contexto,

          "TIPO_CONTEUDO_INVALIDO",

          "O fornecedor não retornou uma página HTML.",
        );
      }

      if (
        Buffer.byteLength(
          corpoHtml,

          "utf8",
        ) >
          contexto.limites
            .maximoBytesPorResposta
      ) {
        return construirFalha(
          contexto,

          "RESPOSTA_MUITO_GRANDE",

          "O conteúdo excede o limite autorizado.",
        );
      }

      /* ===================================================
         EXECUTAR EXTRATORES
      =================================================== */

      const resultadoJsonLd =
        extrairJsonLd(
          corpoHtml,

          urlFinal,
        );

      contexto.signal.throwIfAborted();

      const resultadoOpenGraph =
        extrairOpenGraph(
          corpoHtml,

          urlFinal,
        );

      contexto.signal.throwIfAborted();

      const resultadoHtml =
        extrairHtml(
          corpoHtml,

          urlFinal,
        );

      contexto.signal.throwIfAborted();

      if (
        resultadoJsonLd.limiteAtingido ||
        resultadoOpenGraph.limiteAtingido ||
        resultadoHtml.limiteAtingido
      ) {
        adicionarAviso(
          "EXTRACAO_PARCIAL",

          null,

          "Um limite de processamento foi atingido.",
        );
      }

      /* ===================================================
         SELECIONAR PRODUTO PRINCIPAL
      =================================================== */

      const og =
        resultadoOpenGraph.produto;

      const pagina =
        resultadoHtml.produto;

      const produto =
        selecionarProdutoPrincipal(
          resultadoJsonLd.produtos,

          urlFinal,

          pagina?.nome ??
            og?.titulo ??
            null,
        );

      if (
        !produto &&
        resultadoJsonLd.produtos.length > 0
      ) {
        adicionarAviso(
          "CAMPO_CONFLITANTE",

          "identificacao",

          "Não foi possível identificar com segurança o produto principal do JSON-LD.",
        );
      }

      /*
       * Não tratar qualquer página de categoria,
       * busca ou página inicial como produto.
       */

      if (
        !produto &&
        !resultadoOpenGraph
          .possuiMetadadosProduto &&
        !pagina?.sku &&
        !pagina?.gtin
      ) {
        return construirFalha(
          contexto,

          "DADOS_INSUFICIENTES",

          "Não foram encontradas evidências suficientes de uma página de produto.",

          avisos,
        );
      }

      /* ===================================================
         PERMISSÕES DO FORNECEDOR
      =================================================== */

      const permiteDescricoes =
        contexto.fornecedor
          .permiteImportacaoDescricoes;

      const permiteImagens =
        contexto.fornecedor
          .permiteImportacaoImagens;

      const permitePrecos =
        contexto.fornecedor
          .permiteImportacaoPrecos;

      const permiteEstoque =
        contexto.fornecedor
          .permiteImportacaoEstoque;

      /* ===================================================
         IDENTIFICAÇÃO DO PRODUTO
      =================================================== */

      const nome = selecionarCampo(
        "identificacao.nome",

        [
          jsonLd(
            produto?.nome,
            "Product.name",
          ),

          html(
            pagina?.nome,
            "h1",
          ),

          openGraph(
            og?.titulo,
            "og:title",
          ),
        ],

        normalizarNomeProduto,
      );

      if (!nome) {
        return construirFalha(
          contexto,

          "DADOS_INSUFICIENTES",

          "Não foi possível identificar o nome do produto.",

          avisos,
        );
      }

      const skuExterno = selecionarCampo(
        "identificacao.skuExterno",

        [
          jsonLd(
            produto?.sku,
            "Product.sku",
          ),

          openGraph(
            og?.sku,
            "product:sku",
          ),

          html(
            pagina?.sku,
            "Especificação SKU",
          ),
        ],

        normalizarSku,
      );

      const gtin = selecionarCampo(
        "identificacao.gtin",

        [
          jsonLd(
            produto?.gtin,
            "Product.gtin",
          ),

          openGraph(
            og?.gtin,
            "product:gtin",
          ),

          html(
            pagina?.gtin,
            "Código de barras",
          ),
        ],

        normalizarGtin,
      );

      const marca = selecionarCampo(
        "identificacao.marca",

        [
          jsonLd(
            produto?.marca,
            "Product.brand",
          ),

          openGraph(
            og?.marca,
            "product:brand",
          ),

          html(
            pagina?.marca,
            "Marca",
          ),
        ],

        normalizarMarca,
      );

      const fabricante = selecionarCampo(
        "identificacao.fabricante",

        [
          jsonLd(
            produto?.fabricante,
            "Product.manufacturer",
          ),

          openGraph(
            og?.fabricante,
            "product:manufacturer",
          ),

          html(
            pagina?.fabricante,
            "Fabricante",
          ),
        ],

        normalizarMarca,
      );

      const modelo = selecionarCampo(
        "identificacao.modelo",

        [
          jsonLd(
            produto?.modelo,
            "Product.model",
          ),

          html(
            pagina?.modelo,
            "Modelo",
          ),
        ],

        (valor) =>
          normalizarTexto(valor, 150),
      );

      /* ===================================================
         CLASSIFICAÇÃO EXTERNA
      =================================================== */

      const categoria = selecionarCampo(
        "classificacao.categoria",

        [
          jsonLd(
            produto?.categoria,
            "Product.category",
          ),

          openGraph(
            og?.categoria,
            "product:category",
          ),
        ],

        (valor) =>
          normalizarTexto(valor, 200),
      );

      if (categoria) {
        adicionarAviso(
          "CATEGORIA_NAO_MAPEADA",

          "classificacao.categoria",

          "A categoria externa precisa ser relacionada ao catálogo Inniger.",
        );
      }

      /* ===================================================
         DESCRIÇÕES
      =================================================== */

      const descricaoCompleta =
        selecionarCampo(
          "descricao.completa",

          [
            jsonLd(
              produto?.descricao,
              "Product.description",
            ),

            html(
              pagina?.descricao,
              "Descrição do produto",
            ),

            openGraph(
              og?.descricao,
              "og:description",
            ),
          ],

          (valor) => {
            const texto =
              normalizarDescricao(valor);

            if (
              texto &&
              texto.length >
                contexto.limites
                  .maximoCaracteresDescricao
            ) {
              return null;
            }

            return texto;
          },

          permiteDescricoes,
        );

      const descricaoCurta =
        selecionarCampo(
          "descricao.curta",

          [
            openGraph(
              og?.descricao,
              "og:description",
            ),
          ],

          normalizarDescricaoCurta,

          permiteDescricoes,
        );

      const modoDeUso =
        selecionarCampo(
          "descricao.modoDeUso",

          [
            html(
              pagina?.modoDeUso,
              "Modo de uso",
            ),
          ],

          normalizarDescricao,

          permiteDescricoes,
        );

      const composicao =
        selecionarCampo(
          "descricao.composicao",

          [
            html(
              pagina?.composicao,
              "Composição",
            ),
          ],

          normalizarDescricao,

          permiteDescricoes,
        );

      if (!permiteDescricoes) {
        adicionarAviso(
          "CONTEUDO_RESTRITO",

          "descricao",

          "A importação de descrições não está autorizada.",
        );
      }

      /* ===================================================
         FICHA TÉCNICA
      =================================================== */

      const material = selecionarCampo(
        "fichaTecnica.material",

        [
          jsonLd(
            produto?.material,
            "Product.material",
          ),

          html(
            pagina?.material,
            "Material",
          ),

          openGraph(
            og?.material,
            "product:material",
          ),
        ],

        (valor) =>
          normalizarTexto(valor, 1000),

        permiteDescricoes,
      );

      const atributosBrutos =
        permiteDescricoes
          ? [
              ...(produto?.atributos ?? []),

              ...(pagina?.especificacoes ?? []),
            ]
          : [];

      const atributos =
        normalizarAtributos(
          atributosBrutos,
        )
          .slice(
            0,

            contexto.limites
              .maximoAtributos,
          )
          .map((atributo, indice) => ({
            chave:
              gerarSlugProduto(
                atributo.nome,
              ) +
              "-" +
              (indice + 1),

            nome: atributo.nome,

            valor: atributo.valor,

            unidade: null,
          }));

      /* ===================================================
         PREÇOS EXTERNOS

         Não confundir preço anunciado com custo
         negociado ou preço de venda Inniger.
      =================================================== */

      const precificacao =
        criarPrecificacaoVazia();

      const ofertas =
        produto?.ofertas ?? [];

      const ofertasIndividuais =
        ofertas.filter(
          (oferta) =>
            oferta.tipo === "Offer" &&
            oferta.preco !== null,
        );

      const ofertaPrincipal =
        ofertasIndividuais.length === 1
          ? ofertasIndividuais[0]
          : null;

      if (permitePrecos) {
        if (
          ofertasIndividuais.length > 1
        ) {
          adicionarAviso(
            "CAMPO_CONFLITANTE",

            "precificacao",

            "Existem múltiplas ofertas. O preço precisa de confirmação.",
          );
        }

        const moedaJsonLd =
          normalizarMoeda(
            ofertaPrincipal?.moeda,
          );

        const moedaOg =
          normalizarMoeda(
            og?.preco.moeda,
          );

        const precoJsonLd =
          moedaJsonLd
            ? normalizarPrecoCentavos(
                ofertaPrincipal?.preco,

                "en-US",
              )
            : null;

        const precoOg =
          moedaOg
            ? normalizarPrecoCentavos(
                og?.preco.valor,

                "en-US",
              )
            : null;

        if (
          precoJsonLd !== null &&
          precoOg !== null &&
          (
            precoJsonLd !== precoOg ||
            moedaJsonLd !== moedaOg
          )
        ) {
          adicionarAviso(
            "CAMPO_CONFLITANTE",

            "precificacao.precoAnunciadoCentavos",

            "Os preços ou moedas das fontes são divergentes.",
          );
        }

        if (precoJsonLd !== null) {
          precificacao.moeda =
            moedaJsonLd;

          precificacao
            .precoAnunciadoCentavos =
              precoJsonLd;

          metodos.add("json_ld");

        } else if (precoOg !== null) {
          precificacao.moeda =
            moedaOg;

          precificacao
            .precoAnunciadoCentavos =
              precoOg;

          metodos.add("open_graph");
        }

        if (
          precificacao.moeda !== null &&
          normalizarMoeda(
            og?.precoOriginal.moeda,
          ) === precificacao.moeda
        ) {
          precificacao
            .precoOriginalCentavos =
              normalizarPrecoCentavos(
                og?.precoOriginal.valor,

                "en-US",
              );
        }

        if (
          precificacao.moeda !== null &&
          normalizarMoeda(
            og?.precoPromocional.moeda,
          ) === precificacao.moeda
        ) {
          precificacao
            .precoPromocionalCentavos =
              normalizarPrecoCentavos(
                og?.precoPromocional.valor,

                "en-US",
              );
        }

        if (
          precificacao
            .precoAnunciadoCentavos === null
        ) {
          adicionarAviso(
            "PRECO_NAO_IDENTIFICADO",

            "precificacao",

            "Nenhum preço com moeda identificada foi encontrado.",
          );
        }

      } else {
        adicionarAviso(
          "CONTEUDO_RESTRITO",

          "precificacao",

          "A importação de preços não está autorizada.",
        );
      }

      /* ===================================================
         DISPONIBILIDADE EXTERNA
      =================================================== */

      const disponibilidade =
        permiteEstoque

          ? normalizarDisponibilidade(
              ofertaPrincipal
                ?.disponibilidade ??

              og?.disponibilidade,
            )

          : "desconhecida";

      /*
       * A quantidade real de estoque não será
       * inferida pela disponibilidade anunciada.
       */

      if (permiteEstoque) {
        adicionarAviso(
          "ESTOQUE_NAO_IDENTIFICADO",

          "disponibilidade.quantidadeDisponivel",

          "A quantidade de estoque do fornecedor não foi confirmada.",
        );
      }

      /* ===================================================
         IMAGENS CANDIDATAS

         Não utilizar imagens genéricas da página
         como imagens oficiais do produto.
      =================================================== */

      const imagensBrutas =
        permiteImagens
          ? [
              ...(produto?.imagens ?? [])
                .map((imagem) => ({
                  url: imagem.url,

                  alt: imagem.descricao,
                })),

              ...(og?.imagens ?? [])
                .map((imagem) => ({
                  url:
                    imagem.urlSegura ??
                    imagem.url,

                  alt: imagem.descricao,
                })),
            ]
          : [];

      const imagensNormalizadas =
        normalizarImagens(
          imagensBrutas,

          urlFinal,
        )
          .slice(
            0,

            contexto.limites
              .maximoImagens,
          );

      const midias:
        MidiaProdutoImportada[] =
          imagensNormalizadas.map(
            (imagem, indice) => ({
              id: randomUUID(),

              tipo: "imagem",

              urlOrigem: imagem.url,

              descricaoAlternativa:
                imagem.alt,

              ordem: indice,

              principal: indice === 0,

              larguraPixels: null,

              alturaPixels: null,

              mimeType: null,

              tamanhoBytes: null,

              status: "pendente",

              midiaArmazenadaId: null,

              exigeAutorizacaoConteudo: true,

              codigoErro: null,
            }),
          );

      if (midias.length > 0) {
        adicionarAviso(
          "IMAGEM_NAO_VALIDADA",

          "midias",

          "As imagens são referências externas pendentes de validação.",
        );
      }

      if (!permiteImagens) {
        adicionarAviso(
          "CONTEUDO_RESTRITO",

          "midias",

          "A importação de imagens não está autorizada.",
        );
      }

      /* ===================================================
         VARIAÇÕES

         A implementação inicial não transforma
         grupos de produtos em produtos simples.
      =================================================== */

      const variacoesEncontradas =
        produto?.variacoes.length ?? 0;

      if (
        variacoesEncontradas > 0 ||
        produto?.tipo === "ProductGroup"
      ) {
        adicionarAviso(
          "VARIACAO_INCOMPLETA",

          "variacoes",

          "O produto possui ou representa um grupo de variações que exige tratamento específico.",
        );
      }

      /* ===================================================
         DIMENSÕES

         Não inferir unidades nem confundir
         dimensões do produto com embalagem.
      =================================================== */

      adicionarAviso(
        "DIMENSOES_NAO_IDENTIFICADAS",

        "logistica",

        "Peso e dimensões precisam de confirmação.",
      );

      /* ===================================================
         CONSTRUIR DADOS NORMALIZADOS
      =================================================== */

      const dados: DadosProdutoImportado = {
        identificacao: {
          nome,

          produtoExternoId: null,

          skuExterno,

          referencia:
            normalizarReferencia(
              produto?.mpn,
            ),

          gtin,

          marca,

          fabricante,

          modelo,

          tipoProduto: null,
        },

        classificacao: {
          departamento: null,

          categoria,

          subcategoria: null,

          caminhoCategorias: [],

          tags: [],

          adulto: null,
        },

        descricao: {
          curta: descricaoCurta,

          completa: descricaoCompleta,

          beneficios:
            permiteDescricoes
              ? normalizarListaTextos(
                  pagina?.beneficios,
                )
              : [],

          caracteristicas:
            permiteDescricoes
              ? normalizarListaTextos(
                  pagina?.caracteristicas,
                )
              : [],

          modoDeUso,

          composicao,

          precaucoes:
            permiteDescricoes
              ? normalizarListaTextos(
                  pagina?.precaucoes,
                )
              : [],
        },

        fichaTecnica: {
          conteudo:
            permiteDescricoes
              ? normalizarTexto(
                  pagina?.conteudoEmbalagem,

                  1000,
                )
              : null,

          embalagem: null,

          material,

          paisOrigem:
            permiteDescricoes
              ? normalizarTexto(
                  pagina?.paisOrigem,

                  100,
                )
              : null,

          atributos,
        },

        logistica: {
          dimensoesProduto: null,

          dimensoesEmbalagem: null,

          exigeTransporteEspecial: null,
        },

        precificacao,

        disponibilidade: {
          status:
            disponibilidade === "disponivel" ||
            disponibilidade === "indisponivel" ||
            disponibilidade === "sob_encomenda"
              ? disponibilidade
              : "desconhecido",

          quantidadeDisponivel: null,

          prazoPreparacaoDias: null,

          prazoReposicaoDias: null,
        },

        midias,

        opcoesVariacao: [],

        variacoes: [],

        seo: {
          titulo:
            permiteDescricoes
              ? normalizarTexto(
                  og?.tituloSeo,

                  250,
                )
              : null,

          descricao:
            permiteDescricoes
              ? normalizarTexto(
                  og?.descricaoSeo,

                  1000,
                )
              : null,

          palavrasChave:
            permiteDescricoes
              ? normalizarListaTextos(
                  og?.palavrasChave,

                  50,

                  100,
                )
              : [],

          urlCanonica:
            og?.urlCanonica &&
            dominioAutorizado(
              og.urlCanonica,

              contexto.fornecedor
                .dominiosPermitidos,
            )

              ? normalizarUrlReferencia(
                  og.urlCanonica,
                )

              : null,
        },
      };

      /* ===================================================
         IDENTIFICAR PENDÊNCIAS

         Estes campos precisam ser avaliados antes
         da confirmação do cadastro.
      =================================================== */

      const camposObrigatoriosPendentes:
        string[] = [];

      if (!dados.descricao.curta) {
        camposObrigatoriosPendentes.push(
          "descricao.curta",
        );
      }

      if (!dados.descricao.completa) {
        camposObrigatoriosPendentes.push(
          "descricao.completa",
        );
      }

      camposObrigatoriosPendentes.push(
        "identificacao.tipoProduto",
      );

      for (
        const campo of
          camposObrigatoriosPendentes
      ) {
        adicionarAviso(
          "CAMPO_NAO_ENCONTRADO",

          campo,

          "Campo pendente de preenchimento ou confirmação administrativa.",
        );
      }

      /* ===================================================
         CALCULAR QUALIDADE DA IMPORTAÇÃO

         Indicador limitado aos campos rastreados.

         Não representa aprovação para cadastro.
      =================================================== */

      const contarStatus = (
        status:
          RastreabilidadeImportacao["status"],
      ): number =>
        rastreabilidade.filter(
          (campo) =>
            campo.status === status,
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

      const qualidade:
        QualidadeImportacao = {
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
            camposConflitantes > 0
              ? "baixa"
              : produto
                ? "media"
                : "baixa",

          camposObrigatoriosPendentes,

          exigeRevisao: true,
        };

      /* ===================================================
         VALIDAR CANCELAMENTO E TEMPO FINAL
      =================================================== */

      contexto.signal.throwIfAborted();

      if (
        contexto.clienteHttp
          .obterConsumo()
          .tempoRestanteMs <= 0
      ) {
        return construirFalha(
          contexto,

          "TEMPO_LIMITE_EXCEDIDO",

          "O tempo total de importação foi excedido.",

          avisos,

          true,
        );
      }

      /* ===================================================
         RETORNAR RESULTADO

         A implementação inicial retorna uma
         importação parcial para revisão.
      =================================================== */

      return {
        sucesso: true,

        status: "parcial",

        dados,

        plataforma:
          contexto.plataformaDetectada ??
          "desconhecida",

        metodosExtracao: [
          ...metodos,
        ],

        rastreabilidade,

        avisos,

        qualidade,

        metricas:
          construirMetricas(
            contexto,

            midias.length,

            variacoesEncontradas,
          ),
      };

    } catch {
      if (contexto.signal.aborted) {
        return construirFalha(
          contexto,

          "IMPORTACAO_CANCELADA",

          "A importação foi cancelada.",

          avisos,
        );
      }

      return construirFalha(
        contexto,

        "FALHA_EXTRACAO",

        "Não foi possível concluir a extração das informações.",

        avisos,
      );
    }
  }
}

/* =========================================================
   FÁBRICA DO IMPORTADOR GENÉRICO
========================================================= */

export function criarImportadorGenerico():
  ImportadorProduto {
  return new ImportadorGenerico();
}