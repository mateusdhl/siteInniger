import { request } from "node:https";

import { performance } from "node:perf_hooks";

import {
  LIMITES_PADRAO_IMPORTACAO,
  TIPOS_CONTEUDO_IMPORTACAO,
} from "./contratoImportador";

import type {
  ClienteHttpImportador,
  ConsumoImportacao,
  LimitesImportador,
  FornecedorAutorizadoImportador,
  RequisicaoExternaImportador,
  ResultadoRequisicaoExterna,
  RespostaExternaImportador,
} from "./contratoImportador";

import type {
  CodigoErroImportacao,
} from "../types/importacaoProduto";

import {
  normalizarDominiosPermitidos,
  validarDestinoUrl,
  resolverUrlRedirecionamento,
} from "../utils/validacaoUrl";

import type {
  DestinoUrlValidado,
} from "../utils/validacaoUrl";

/* =========================================================
   INNIGER — CLIENTE HTTP SEGURO

   Camada centralizada de comunicação com fornecedores.

   Responsabilidades:
   - Proteção contra SSRF.
   - Proteção contra DNS Rebinding.
   - Validação de destinos.
   - Controle de redirecionamentos.
   - Controle de tamanho das respostas.
   - Controle de tempo de execução.
   - Controle de consumo acumulado.
   - Cancelamento de requisições.
   - Isolamento dos fornecedores.
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO_HTTP = Object.freeze({
  userAgent: "Inniger-ProductImporter/1.0",

  maximoBytesCabecalhos: 16 * 1024,

  statusRedirecionamento: [
    301,
    302,
    303,
    307,
    308,
  ] as readonly number[],
});

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface OpcoesClienteHttpSeguro {
  readonly fornecedor:
    FornecedorAutorizadoImportador;

  readonly limites?: Partial<LimitesImportador>;

  readonly signal?: AbortSignal;
}

interface RespostaHttpInterna {
  readonly statusHttp: number;

  readonly localizacao: string | null;

  readonly tipoConteudo: string;

  readonly corpo: string;

  readonly tamanhoBytes: number;
}

/* =========================================================
   ERRO CONTROLADO
========================================================= */

class ErroClienteHttp extends Error {
  constructor(
    public readonly codigo: CodigoErroImportacao,

    mensagem: string,

    public readonly statusHttpExterno:
      number | null = null,

    public readonly permiteNovaTentativa:
      boolean = false,
  ) {
    super(mensagem);

    this.name = "ErroClienteHttp";
  }
}

/* =========================================================
   NORMALIZAR LIMITES

   Nenhum fornecedor poderá ampliar os limites
   máximos definidos pelo contrato central.
========================================================= */

function normalizarLimites(
  personalizados?: Partial<LimitesImportador>,
): LimitesImportador {
  const limites: LimitesImportador = {
    ...LIMITES_PADRAO_IMPORTACAO,
  };

  for (
    const chave of Object.keys(
      LIMITES_PADRAO_IMPORTACAO,
    ) as Array<keyof LimitesImportador>
  ) {
    const valor = personalizados?.[chave];

    if (valor === undefined) {
      continue;
    }

    const minimo =
      chave === "maximoRedirecionamentos"
        ? 0
        : 1;

    if (
      !Number.isSafeInteger(valor) ||
      valor < minimo
    ) {
      throw new ErroClienteHttp(
        "ERRO_INTERNO",
        "Configuração de limites inválida.",
      );
    }

    Object.assign(limites, {
      [chave]: Math.min(
        valor,
        LIMITES_PADRAO_IMPORTACAO[chave],
      ),
    });
  }

  return Object.freeze(limites);
}

/* =========================================================
   NORMALIZAR TIPO DE CONTEÚDO
========================================================= */

function normalizarTipoConteudo(
  valor: string | undefined,
): string {
  return (valor ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

/* =========================================================
   CONVERTER STATUS HTTP EM ERRO CONTROLADO
========================================================= */

function criarErroStatusHttp(
  status: number,
): ErroClienteHttp {
  if (status === 401) {
    return new ErroClienteHttp(
      "AUTENTICACAO_EXTERNA_NECESSARIA",
      "O fornecedor exige autenticação.",
      status,
    );
  }

  if (status === 403) {
    return new ErroClienteHttp(
      "ACESSO_EXTERNO_NEGADO",
      "O fornecedor não autorizou o acesso.",
      status,
    );
  }

  if (status === 404 || status === 410) {
    return new ErroClienteHttp(
      "PRODUTO_NAO_ENCONTRADO",
      "A página solicitada não foi encontrada.",
      status,
    );
  }

  if (status === 429) {
    return new ErroClienteHttp(
      "LIMITE_EXTERNO_EXCEDIDO",
      "O fornecedor limitou as requisições.",
      status,
      true,
    );
  }

  if (status === 408 || status === 504) {
    return new ErroClienteHttp(
      "TEMPO_LIMITE_EXCEDIDO",
      "O fornecedor excedeu o tempo de resposta.",
      status,
      true,
    );
  }

  return new ErroClienteHttp(
    "ACESSO_EXTERNO_NEGADO",
    "O fornecedor retornou uma resposta inesperada.",
    status,
    status >= 500,
  );
}

/* =========================================================
   CLIENTE HTTP SEGURO
========================================================= */

export class ClienteHttpSeguro
  implements ClienteHttpImportador {

  private readonly dominiosPermitidos:
    readonly string[];

  private readonly limites: LimitesImportador;

  private readonly signal?: AbortSignal;

  private readonly inicio = performance.now();

  private requisicoesRealizadas = 0;

  private redirecionamentosRealizados = 0;

  private bytesRecebidos = 0;

  private ocupado = false;

  /* =======================================================
     CONSTRUTOR
  ======================================================= */

  constructor(opcoes: OpcoesClienteHttpSeguro) {
    const dominios =
      normalizarDominiosPermitidos(
        opcoes.fornecedor.dominiosPermitidos,
      );

    if (!dominios) {
      throw new ErroClienteHttp(
        "DOMINIO_NAO_AUTORIZADO",
        "O fornecedor não possui domínios válidos.",
      );
    }

    if (
      opcoes.fornecedor
        .requerAutenticacaoExterna
    ) {
      throw new ErroClienteHttp(
        "AUTENTICACAO_EXTERNA_NECESSARIA",
        "Este cliente não suporta fornecedores autenticados.",
      );
    }

    this.dominiosPermitidos =
      Object.freeze([...dominios]);

    this.limites = normalizarLimites(
      opcoes.limites,
    );

    this.signal = opcoes.signal;
  }

  /* =======================================================
     CONSULTAR CONSUMO DA IMPORTAÇÃO
  ======================================================= */

  public obterConsumo(): ConsumoImportacao {
    const tempoDecorridoMs = Math.ceil(
      performance.now() - this.inicio,
    );

    return {
      requisicoesRealizadas:
        this.requisicoesRealizadas,

      requisicoesRestantes: Math.max(
        0,
        this.limites.maximoRequisicoes -
          this.requisicoesRealizadas,
      ),

      redirecionamentosRealizados:
        this.redirecionamentosRealizados,

      bytesRecebidos:
        this.bytesRecebidos,

      bytesRestantes: Math.max(
        0,
        this.limites.maximoBytesTotais -
          this.bytesRecebidos,
      ),

      tempoDecorridoMs,

      tempoRestanteMs: Math.max(
        0,
        this.limites.timeoutTotalMs -
          tempoDecorridoMs,
      ),
    };
  }

  /* =======================================================
     VALIDAR ORÇAMENTO DISPONÍVEL
  ======================================================= */

  private validarOrcamento(): void {
    if (this.signal?.aborted) {
      throw new ErroClienteHttp(
        "IMPORTACAO_CANCELADA",
        "A importação foi cancelada.",
      );
    }

    const consumo = this.obterConsumo();

    if (consumo.tempoRestanteMs <= 0) {
      throw new ErroClienteHttp(
        "TEMPO_LIMITE_EXCEDIDO",
        "O tempo total de importação foi excedido.",
      );
    }

    if (consumo.requisicoesRestantes <= 0) {
      throw new ErroClienteHttp(
        "LIMITE_EXTERNO_EXCEDIDO",
        "O limite de requisições foi atingido.",
      );
    }

    if (consumo.bytesRestantes <= 0) {
      throw new ErroClienteHttp(
        "RESPOSTA_MUITO_GRANDE",
        "O limite total de dados foi atingido.",
      );
    }
  }

  /* =======================================================
     VALIDAR TIPOS DE CONTEÚDO SOLICITADOS
  ======================================================= */

  private validarTiposConteudo(
    tipos: readonly string[],
  ): void {
    const permitidos =
      new Set<string>(
        TIPOS_CONTEUDO_IMPORTACAO,
      );

    if (
      !Array.isArray(tipos) ||
      tipos.length === 0 ||
      tipos.length > permitidos.size ||
      !tipos.every(
        (tipo) => permitidos.has(tipo),
      )
    ) {
      throw new ErroClienteHttp(
        "TIPO_CONTEUDO_INVALIDO",
        "Tipos de conteúdo não autorizados.",
      );
    }
  }

  /* =======================================================
     EXECUTAR REQUISIÇÃO HTTPS

     O DNS já foi validado anteriormente.

     A conexão utiliza diretamente o endereço IP
     aprovado, preservando o domínio original para:
     - TLS/SNI.
     - Validação do certificado.
     - Cabeçalho Host.

     Não ocorre uma segunda resolução DNS.
  ======================================================= */

  private executarRequisicao(
    destino: DestinoUrlValidado,

    tiposConteudo: readonly string[],

    signal: AbortSignal,
  ): Promise<RespostaHttpInterna> {
    return new Promise((resolve, reject) => {
      const endereco =
        destino.enderecos[0];

      if (!endereco) {
        reject(
          new ErroClienteHttp(
            "DESTINO_NAO_PERMITIDO",
            "Nenhum endereço de rede autorizado.",
          ),
        );

        return;
      }

      const limiteBytes = Math.min(
        this.limites.maximoBytesPorResposta,

        this.obterConsumo().bytesRestantes,
      );

      if (limiteBytes <= 0) {
        reject(
          new ErroClienteHttp(
            "RESPOSTA_MUITO_GRANDE",
            "O orçamento de dados foi esgotado.",
          ),
        );

        return;
      }

      const requisicao = request(
        {
          protocol: "https:",

          hostname: endereco.endereco,

          family: endereco.familia,

          port: 443,

          method: "GET",

          path:
            destino.caminho +
            destino.consulta,

          servername: destino.dominio,

          rejectUnauthorized: true,

          minVersion: "TLSv1.2",

          agent: false,

          signal,

          maxHeaderSize:
            CONFIGURACAO_HTTP
              .maximoBytesCabecalhos,

          insecureHTTPParser: false,

          headers: {
            Host: destino.dominio,

            "User-Agent":
              CONFIGURACAO_HTTP.userAgent,

            Accept:
              tiposConteudo.join(", "),

            "Accept-Language":
              "pt-BR,pt;q=0.9,en;q=0.7",

            "Accept-Encoding": "identity",

            Connection: "close",
          },
        },

        (resposta) => {
          const status =
            resposta.statusCode ?? 0;

          resposta.on("error", reject);

          /* ===============================================
             TRATAR REDIRECIONAMENTOS
          =============================================== */

          if (
            CONFIGURACAO_HTTP
              .statusRedirecionamento
              .includes(status)
          ) {
            const localizacao =
              resposta.headers.location;

            resposta.destroy();

            if (!localizacao) {
              reject(
                new ErroClienteHttp(
                  "REDIRECIONAMENTO_NAO_PERMITIDO",
                  "Redirecionamento sem destino.",
                  status,
                ),
              );

              return;
            }

            resolve({
              statusHttp: status,

              localizacao,

              tipoConteudo: "",

              corpo: "",

              tamanhoBytes: 0,
            });

            return;
          }

          /* ===============================================
             VALIDAR STATUS HTTP
          =============================================== */

          if (status !== 200) {
            resposta.destroy();

            reject(
              criarErroStatusHttp(status),
            );

            return;
          }

          /* ===============================================
             VALIDAR TIPO DE CONTEÚDO
          =============================================== */

          const tipoConteudo =
            normalizarTipoConteudo(
              resposta.headers["content-type"],
            );

          if (
            !tiposConteudo.includes(
              tipoConteudo,
            )
          ) {
            resposta.destroy();

            reject(
              new ErroClienteHttp(
                "TIPO_CONTEUDO_INVALIDO",
                "O fornecedor retornou conteúdo não autorizado.",
                status,
              ),
            );

            return;
          }

          /* ===============================================
             BLOQUEAR COMPRESSÃO NÃO SUPORTADA

             Impede expansão descontrolada de arquivos
             comprimidos durante a leitura.
          =============================================== */

          const codificacao = (
            resposta.headers[
              "content-encoding"
            ] ?? "identity"
          ).trim().toLowerCase();

          if (codificacao !== "identity") {
            resposta.destroy();

            reject(
              new ErroClienteHttp(
                "TIPO_CONTEUDO_INVALIDO",
                "Codificação de conteúdo não suportada.",
                status,
              ),
            );

            return;
          }

          /* ===============================================
             VALIDAR TAMANHO DECLARADO
          =============================================== */

          const tamanhoDeclarado =
            resposta.headers["content-length"];

          if (
            tamanhoDeclarado !== undefined
          ) {
            const tamanho = Number(
              tamanhoDeclarado,
            );

            if (
              !/^\d+$/.test(
                tamanhoDeclarado,
              ) ||
              !Number.isSafeInteger(
                tamanho,
              ) ||
              tamanho < 0 ||
              tamanho > limiteBytes
            ) {
              resposta.destroy();

              reject(
                new ErroClienteHttp(
                  "RESPOSTA_MUITO_GRANDE",
                  "O tamanho declarado excede o limite permitido.",
                  status,
                ),
              );

              return;
            }
          }

          /* ===============================================
             RECEBER CONTEÚDO COM LIMITE REAL
          =============================================== */

          const partes: Buffer[] = [];

          let tamanhoRecebido = 0;

          resposta.on(
            "data",

            (parte: Buffer) => {
              tamanhoRecebido +=
                parte.length;

              this.bytesRecebidos +=
                parte.length;

              if (
                tamanhoRecebido >
                  limiteBytes ||

                this.bytesRecebidos >
                  this.limites
                    .maximoBytesTotais
              ) {
                const erro =
                  new ErroClienteHttp(
                    "RESPOSTA_MUITO_GRANDE",
                    "A resposta excedeu o limite de dados.",
                    status,
                  );

                resposta.destroy(erro);

                reject(erro);

                return;
              }

              partes.push(parte);
            },
          );

          /* ===============================================
             CONCLUIR RECEBIMENTO
          =============================================== */

          resposta.on("end", () => {
            if (
              !resposta.complete ||
              tamanhoRecebido === 0
            ) {
              reject(
                new ErroClienteHttp(
                  "DADOS_INSUFICIENTES",
                  "O fornecedor retornou conteúdo vazio ou incompleto.",
                  status,
                  true,
                ),
              );

              return;
            }

            try {
              const buffer =
                Buffer.concat(partes);

              const corpo =
                new TextDecoder(
                  "utf-8",
                  {
                    fatal: true,
                  },
                ).decode(buffer);

              resolve({
                statusHttp: status,

                localizacao: null,

                tipoConteudo,

                corpo,

                tamanhoBytes:
                  tamanhoRecebido,
              });
            } catch {
              reject(
                new ErroClienteHttp(
                  "TIPO_CONTEUDO_INVALIDO",
                  "O conteúdo não possui codificação UTF-8 válida.",
                  status,
                ),
              );
            }
          });

          resposta.on("aborted", () => {
            reject(
              new ErroClienteHttp(
                "ACESSO_EXTERNO_NEGADO",
                "A resposta externa foi interrompida.",
                status,
                true,
              ),
            );
          });

          resposta.on("close", () => {
            if (!resposta.complete) {
              reject(
                new ErroClienteHttp(
                  "ACESSO_EXTERNO_NEGADO",
                  "A conexão externa foi encerrada prematuramente.",
                  status,
                  true,
                ),
              );
            }
          });
        },
      );

      requisicao.on("error", reject);

      requisicao.end();
    });
  }

  /* =======================================================
     OBTER CONTEÚDO EXTERNO

     Método público utilizado pelos importadores.
  ======================================================= */

  public async obter(
    requisicao: RequisicaoExternaImportador,
  ): Promise<ResultadoRequisicaoExterna> {
    if (this.ocupado) {
      return {
        sucesso: false,

        erro: {
          codigo: "LIMITE_EXTERNO_EXCEDIDO",

          mensagem:
            "Já existe uma requisição em andamento.",

          statusHttpExterno: null,

          permiteNovaTentativa: false,
        },
      };
    }

    this.ocupado = true;

    const inicioRequisicao =
      performance.now();

    let redirecionamentos = 0;

    let urlAtual = requisicao.url;

    try {
      const tiposConteudo = [
        ...requisicao.tiposConteudoAceitos,
      ];

      this.validarTiposConteudo(
        tiposConteudo,
      );

      while (true) {
        this.validarOrcamento();

        this.requisicoesRealizadas++;

        /* ===============================================
           CONTROLAR TEMPO DE DNS E HTTPS
        =============================================== */

        const timeout = Math.min(
          this.limites.timeoutRequisicaoMs,

          this.obterConsumo()
            .tempoRestanteMs,
        );

        const signalTimeout =
          AbortSignal.timeout(
            Math.max(1, timeout),
          );

        const signal = this.signal
          ? AbortSignal.any([
              this.signal,
              signalTimeout,
            ])
          : signalTimeout;

        let resposta: RespostaHttpInterna;

        try {
          /* =============================================
             VALIDAR URL, DOMÍNIO E DNS
          ============================================= */

          const destino =
            await validarDestinoUrl(
              urlAtual,

              {
                dominiosPermitidos:
                  this.dominiosPermitidos,

                signal,

                timeoutDnsMs:
                  Math.min(timeout, 3000),
              },
            );

          if (!destino.sucesso) {
            throw new ErroClienteHttp(
              destino.codigo,

              destino.mensagem,

              null,

              destino.codigo ===
                "TEMPO_LIMITE_EXCEDIDO",
            );
          }

          signal.throwIfAborted();

          urlAtual = destino.dados.url;

          /* =============================================
             REALIZAR CONEXÃO SEGURA
          ============================================= */

          resposta =
            await this.executarRequisicao(
              destino.dados,

              tiposConteudo,

              signal,
            );
        } catch (erro) {
          if (this.signal?.aborted) {
            throw new ErroClienteHttp(
              "IMPORTACAO_CANCELADA",
              "A importação foi cancelada.",
            );
          }

          if (signalTimeout.aborted) {
            throw new ErroClienteHttp(
              "TEMPO_LIMITE_EXCEDIDO",
              "A requisição excedeu o tempo permitido.",
              null,
              true,
            );
          }

          throw erro;
        }

        /* ===============================================
           VALIDAR REDIRECIONAMENTO
        =============================================== */

        if (resposta.localizacao !== null) {
          if (
            this.redirecionamentosRealizados >=
              this.limites
                .maximoRedirecionamentos
          ) {
            throw new ErroClienteHttp(
              "REDIRECIONAMENTO_NAO_PERMITIDO",
              "O limite de redirecionamentos foi atingido.",
            );
          }

          const redirecionamento =
            resolverUrlRedirecionamento(
              urlAtual,

              resposta.localizacao,

              this.dominiosPermitidos,
            );

          if (!redirecionamento.sucesso) {
            throw new ErroClienteHttp(
              redirecionamento.codigo,

              redirecionamento.mensagem,
            );
          }

          this.redirecionamentosRealizados++;

          redirecionamentos++;

          urlAtual =
            redirecionamento.dados.url;

          /*
           * A próxima iteração valida novamente
           * o domínio e todos os endereços DNS.
           */

          continue;
        }

        /* ===============================================
           CONSTRUIR RESPOSTA PADRONIZADA
        =============================================== */

        const resultado:
          RespostaExternaImportador = {
          urlFinal: urlAtual,

          statusHttp:
            resposta.statusHttp,

          tipoConteudo:
            resposta.tipoConteudo,

          corpo:
            resposta.corpo,

          tamanhoBytes:
            resposta.tamanhoBytes,

          quantidadeRedirecionamentos:
            redirecionamentos,

          duracaoMilissegundos:
            Math.ceil(
              performance.now() -
                inicioRequisicao,
            ),
        };

        return {
          sucesso: true,

          resposta: resultado,
        };
      }
    } catch (erro) {
      /* ===============================================
         TRATAMENTO PADRONIZADO DE ERROS

         Não retornar mensagens internas do Node.js,
         endereços IP ou informações de infraestrutura.
      =============================================== */

      if (erro instanceof ErroClienteHttp) {
        return {
          sucesso: false,

          erro: {
            codigo:
              erro.codigo,

            mensagem:
              erro.message,

            statusHttpExterno:
              erro.statusHttpExterno,

            permiteNovaTentativa:
              erro.permiteNovaTentativa,
          },
        };
      }

      return {
        sucesso: false,

        erro: {
          codigo: "ACESSO_EXTERNO_NEGADO",

          mensagem:
            "Não foi possível obter o conteúdo do fornecedor.",

          statusHttpExterno: null,

          permiteNovaTentativa: true,
        },
      };
    } finally {
      this.ocupado = false;
    }
  }
}

/* =========================================================
   FÁBRICA DO CLIENTE HTTP

   O serviço central deverá criar uma única
   instância para cada processo de importação.

   Todos os adaptadores da mesma importação
   deverão compartilhar essa instância.
========================================================= */

export function criarClienteHttpSeguro(
  opcoes: OpcoesClienteHttpSeguro,
): ClienteHttpImportador {
  return new ClienteHttpSeguro(opcoes);
}