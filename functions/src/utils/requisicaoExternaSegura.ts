
import { request } from "node:https";

import { BlockList, isIP } from "node:net";

import { performance } from "node:perf_hooks";

import { TextDecoder } from "node:util";

import {
  LIMITES_PADRAO_IMPORTACAO,
  TIPOS_CONTEUDO_IMPORTACAO,
} from "../importadores/contratoImportador";

import type {
  ClienteHttpImportador,
  ConsumoImportacao,
  LimitesImportador,
  RequisicaoExternaImportador,
  ResultadoRequisicaoExterna,
  FalhaRequisicaoExterna,
  RespostaExternaImportador,
  TipoConteudoImportacao,
} from "../importadores/contratoImportador";

import type {
  CodigoErroImportacao,
} from "../types/importacaoProduto";

import {
  validarDestinoUrl,
  resolverUrlRedirecionamento,
  normalizarDominiosPermitidos,
  enderecoIpPublico,
} from "./validacaoUrl";

import type {
  DestinoUrlValidado,
  EnderecoIpValidado,
} from "./validacaoUrl";

/* =========================================================
   CONFIGURAÇÕES DE SEGURANÇA
========================================================= */

const CONFIGURACAO_HTTP = Object.freeze({
  userAgent: "Inniger-ProductImporter/1.0",

  tamanhoMaximoCabecalhos: 16 * 1024,

  versaoMinimaTls: "TLSv1.2" as const,

  codificacaoPadrao: "utf-8",

  statusRedirecionamento: Object.freeze([
    301,
    302,
    303,
    307,
    308,
  ]),
});

/* =========================================================
   OPÇÕES DO CLIENTE HTTP

   Estas opções devem ser construídas exclusivamente
   pelo backend.

   Nunca utilizar diretamente configurações recebidas
   do formulário administrativo.
========================================================= */

export interface OpcoesClienteHttpSeguro {
  readonly dominiosPermitidos:
    readonly string[];

  readonly limites?:
    Partial<LimitesImportador>;

  readonly signal?: AbortSignal;
}

/* =========================================================
   RESPOSTA INTERNA DE REDIRECIONAMENTO
========================================================= */

interface RespostaRedirecionamento {
  readonly tipo: "redirecionamento";

  readonly localizacao: string;

  readonly statusHttp: number;
}

/* =========================================================
   RESPOSTA INTERNA DE CONTEÚDO
========================================================= */

interface RespostaConteudo {
  readonly tipo: "conteudo";

  readonly statusHttp: number;

  readonly tipoConteudo: string;

  readonly corpo: string;

  readonly tamanhoBytes: number;
}

/* =========================================================
   RESULTADO INTERNO DA REQUISIÇÃO
========================================================= */

type RespostaHttpInterna =
  | RespostaRedirecionamento
  | RespostaConteudo;

/* =========================================================
   ERRO CONTROLADO DE COMUNICAÇÃO EXTERNA
========================================================= */

class ErroRequisicaoExterna extends Error {
  constructor(
    public readonly codigo:
      CodigoErroImportacao,

    mensagem: string,

    public readonly permiteNovaTentativa = false,

    public readonly statusHttpExterno:
      number | null = null
  ) {
    super(mensagem);

    this.name = "ErroRequisicaoExterna";
  }
}

/* =========================================================
   CONSTRUIR RESULTADO DE FALHA
========================================================= */

function resultadoFalha(
  codigo: CodigoErroImportacao,

  mensagem: string,

  permiteNovaTentativa = false,

  statusHttpExterno: number | null = null
): ResultadoRequisicaoExterna {
  const erro: FalhaRequisicaoExterna = {
    codigo,

    mensagem,

    permiteNovaTentativa,

    statusHttpExterno,
  };

  return {
    sucesso: false,

    erro,
  };
}

/* =========================================================
   NORMALIZAR LIMITES

   Os limites personalizados podem reduzir os
   limites padrão, mas nunca ampliá-los.
========================================================= */

function normalizarLimites(
  personalizados?: Partial<LimitesImportador>
): LimitesImportador {
  function limitar(
    chave: keyof LimitesImportador
  ): number {
    const padrao =
      LIMITES_PADRAO_IMPORTACAO[chave];

    const valor =
      personalizados?.[chave];

    if (valor === undefined) {
      return padrao;
    }

    if (
      !Number.isSafeInteger(valor) ||
      valor < 0 ||
      (
        valor === 0 &&
        chave !== "maximoRedirecionamentos"
      )
    ) {
      throw new Error(
        "LIMITE_IMPORTACAO_INVALIDO"
      );
    }

    return Math.min(valor, padrao);
  }

  return Object.freeze({
    timeoutTotalMs:
      limitar("timeoutTotalMs"),

    timeoutRequisicaoMs:
      limitar("timeoutRequisicaoMs"),

    maximoRequisicoes:
      limitar("maximoRequisicoes"),

    maximoRedirecionamentos:
      limitar("maximoRedirecionamentos"),

    maximoBytesPorResposta:
      limitar("maximoBytesPorResposta"),

    maximoBytesTotais:
      limitar("maximoBytesTotais"),

    maximoImagens:
      limitar("maximoImagens"),

    maximoVariacoes:
      limitar("maximoVariacoes"),

    maximoAtributos:
      limitar("maximoAtributos"),

    maximoCaracteresDescricao:
      limitar("maximoCaracteresDescricao"),

    maximoAvisos:
      limitar("maximoAvisos"),

    maximoCamposRastreabilidade:
      limitar("maximoCamposRastreabilidade"),

    maximoEvidenciasPorCampo:
      limitar("maximoEvidenciasPorCampo"),
  });
}

/* =========================================================
   VALIDAR TIPOS DE CONTEÚDO SOLICITADOS
========================================================= */

function validarTiposConteudo(
  valores: unknown
): TipoConteudoImportacao[] {
  if (
    !Array.isArray(valores) ||
    valores.length === 0 ||
    valores.length >
      TIPOS_CONTEUDO_IMPORTACAO.length
  ) {
    throw new ErroRequisicaoExterna(
      "TIPO_CONTEUDO_INVALIDO",
      "Tipos de conteúdo inválidos."
    );
  }

  const permitidos = new Set<string>(
    TIPOS_CONTEUDO_IMPORTACAO
  );

  const resultado =
    new Set<TipoConteudoImportacao>();

  for (const valor of valores) {
    if (
      typeof valor !== "string" ||
      !permitidos.has(valor)
    ) {
      throw new ErroRequisicaoExterna(
        "TIPO_CONTEUDO_INVALIDO",
        "Tipo de conteúdo não permitido."
      );
    }

    resultado.add(
      valor as TipoConteudoImportacao
    );
  }

  return Array.from(resultado);
}

/* =========================================================
   SELECIONAR ENDEREÇO IP

   Prioriza IPv4 para compatibilidade inicial
   com o ambiente das Cloud Functions.

   Não realiza uma nova consulta DNS.
========================================================= */

function selecionarEnderecoIp(
  destino: DestinoUrlValidado
): EnderecoIpValidado {
  const endereco =
    destino.enderecos.find(
      (item) => item.familia === 4
    ) ?? destino.enderecos[0];

  if (
    !endereco ||
    isIP(endereco.endereco) !==
      endereco.familia ||
    !enderecoIpPublico(endereco.endereco)
  ) {
    throw new ErroRequisicaoExterna(
      "DESTINO_NAO_PERMITIDO",
      "Nenhum endereço IP autorizado."
    );
  }

  return endereco;
}

/* =========================================================
   VALIDAR ENDEREÇO REMOTO EFETIVO

   Compara o endereço conectado com o endereço
   previamente selecionado e validado.
========================================================= */

function enderecoRemotoValido(
  remoto: string | undefined,

  esperado: EnderecoIpValidado
): boolean {
  if (!remoto) {
    return false;
  }

  if (
    isIP(remoto) !== esperado.familia ||
    !enderecoIpPublico(remoto)
  ) {
    return false;
  }

  try {
    const lista = new BlockList();

    const familia =
      esperado.familia === 4
        ? "ipv4"
        : "ipv6";

    lista.addAddress(
      esperado.endereco,
      familia
    );

    return lista.check(
      remoto,
      familia
    );
  } catch {
    return false;
  }
}

/* =========================================================
   EXTRAIR TIPO DE CONTEÚDO
========================================================= */

function extrairTipoConteudo(
  valor: unknown
): string {
  if (typeof valor !== "string") {
    throw new ErroRequisicaoExterna(
      "TIPO_CONTEUDO_INVALIDO",
      "O fornecedor não informou o tipo de conteúdo."
    );
  }

  const tipo = valor
    .split(";")[0]
    .trim()
    .toLowerCase();

  if (
    !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/
      .test(tipo)
  ) {
    throw new ErroRequisicaoExterna(
      "TIPO_CONTEUDO_INVALIDO",
      "O tipo de conteúdo recebido é inválido."
    );
  }

  return tipo;
}

/* =========================================================
   EXTRAIR CODIFICAÇÃO DO CONTEÚDO

   Aceita um conjunto restrito de codificações.
========================================================= */

function extrairCodificacao(
  contentType: string
): string {
  const correspondencia =
    /(?:^|;)\s*charset\s*=\s*"?([a-zA-Z0-9_-]+)"?/i
      .exec(contentType);

  const codificacao =
    correspondencia?.[1]?.toLowerCase() ??
    CONFIGURACAO_HTTP.codificacaoPadrao;

  const permitidas = new Set([
    "utf-8",
    "utf8",
    "iso-8859-1",
    "latin1",
    "windows-1252",
    "us-ascii",
  ]);

  if (!permitidas.has(codificacao)) {
    throw new ErroRequisicaoExterna(
      "TIPO_CONTEUDO_INVALIDO",
      "Codificação de conteúdo não suportada."
    );
  }

  return codificacao;
}

/* =========================================================
   VALIDAR CONTENT-LENGTH

   O cabeçalho não substitui a contagem real
   dos bytes recebidos.
========================================================= */

function extrairTamanhoDeclarado(
  valor: unknown
): number | null {
  if (valor === undefined) {
    return null;
  }

  if (
    typeof valor !== "string" ||
    !/^\d+$/.test(valor)
  ) {
    throw new ErroRequisicaoExterna(
      "TIPO_CONTEUDO_INVALIDO",
      "Tamanho de resposta inválido."
    );
  }

  const tamanho = Number(valor);

  if (
    !Number.isSafeInteger(tamanho) ||
    tamanho < 0
  ) {
    throw new ErroRequisicaoExterna(
      "RESPOSTA_MUITO_GRANDE",
      "Tamanho de resposta não permitido."
    );
  }

  return tamanho;
}

/* =========================================================
   TRATAR STATUS HTTP EXTERNO
========================================================= */

function erroPorStatusHttp(
  status: number
): ErroRequisicaoExterna {
  if (status === 401) {
    return new ErroRequisicaoExterna(
      "AUTENTICACAO_EXTERNA_NECESSARIA",
      "O fornecedor exige autenticação.",
      false,
      status
    );
  }

  if (status === 403) {
    return new ErroRequisicaoExterna(
      "ACESSO_EXTERNO_NEGADO",
      "O fornecedor recusou o acesso.",
      false,
      status
    );
  }

  if (
    status === 404 ||
    status === 410
  ) {
    return new ErroRequisicaoExterna(
      "PRODUTO_NAO_ENCONTRADO",
      "O recurso solicitado não foi encontrado.",
      false,
      status
    );
  }

  if (status === 429) {
    return new ErroRequisicaoExterna(
      "LIMITE_EXTERNO_EXCEDIDO",
      "O fornecedor limitou as requisições.",
      true,
      status
    );
  }

  if (
    status === 408 ||
    status === 504
  ) {
    return new ErroRequisicaoExterna(
      "TEMPO_LIMITE_EXCEDIDO",
      "O fornecedor excedeu o tempo de resposta.",
      true,
      status
    );
  }

  return new ErroRequisicaoExterna(
    "ACESSO_EXTERNO_NEGADO",
    "Não foi possível obter o recurso externo.",
    status >= 500 && status <= 599,
    status
  );
}

/* =========================================================
   CLIENTE HTTP SEGURO

   Cada instância representa uma única importação.

   O orçamento é compartilhado por todas as
   requisições realizadas nessa instância.
========================================================= */

class ClienteHttpSeguro
implements ClienteHttpImportador {
  private readonly dominiosPermitidos:
    readonly string[];

  private readonly limites:
    LimitesImportador;

  private readonly signal:
    AbortSignal | undefined;

  private readonly iniciadoEm =
    performance.now();

  private requisicoesRealizadas = 0;

  private redirecionamentosRealizados = 0;

  private bytesRecebidos = 0;

  private executando = false;

  constructor(
    opcoes: OpcoesClienteHttpSeguro
  ) {
    const dominios =
      normalizarDominiosPermitidos(
        opcoes.dominiosPermitidos
      );

    if (!dominios) {
      throw new Error(
        "DOMINIOS_IMPORTACAO_INVALIDOS"
      );
    }

    this.dominiosPermitidos =
      Object.freeze(dominios);

    this.limites =
      normalizarLimites(opcoes.limites);

    this.signal = opcoes.signal;
  }

  /* =======================================================
     TEMPO DECORRIDO
  ======================================================= */

  private tempoDecorrido(): number {
    return Math.max(
      0,
      Math.ceil(
        performance.now() -
        this.iniciadoEm
      )
    );
  }

  /* =======================================================
     TEMPO RESTANTE
  ======================================================= */

  private tempoRestante(): number {
    return Math.max(
      0,
      this.limites.timeoutTotalMs -
      this.tempoDecorrido()
    );
  }

  /* =======================================================
     BYTES RESTANTES
  ======================================================= */

  private bytesRestantes(): number {
    return Math.max(
      0,
      this.limites.maximoBytesTotais -
      this.bytesRecebidos
    );
  }

  /* =======================================================
     CONSULTAR CONSUMO
  ======================================================= */

  obterConsumo(): ConsumoImportacao {
    return Object.freeze({
      requisicoesRealizadas:
        this.requisicoesRealizadas,

      requisicoesRestantes: Math.max(
        0,
        this.limites.maximoRequisicoes -
        this.requisicoesRealizadas
      ),

      redirecionamentosRealizados:
        this.redirecionamentosRealizados,

      bytesRecebidos:
        this.bytesRecebidos,

      bytesRestantes:
        this.bytesRestantes(),

      tempoDecorridoMs:
        this.tempoDecorrido(),

      tempoRestanteMs:
        this.tempoRestante(),
    });
  }

  /* =======================================================
     VERIFICAR ORÇAMENTO
  ======================================================= */

  private verificarOrcamento(): void {
    if (this.signal?.aborted) {
      throw new ErroRequisicaoExterna(
        "IMPORTACAO_CANCELADA",
        "A importação foi cancelada."
      );
    }

    if (this.tempoRestante() <= 0) {
      throw new ErroRequisicaoExterna(
        "TEMPO_LIMITE_EXCEDIDO",
        "Tempo total de importação excedido."
      );
    }

    if (
      this.requisicoesRealizadas >=
      this.limites.maximoRequisicoes
    ) {
      throw new ErroRequisicaoExterna(
        "LIMITE_EXTERNO_EXCEDIDO",
        "Limite de requisições atingido."
      );
    }

    if (this.bytesRestantes() <= 0) {
      throw new ErroRequisicaoExterna(
        "RESPOSTA_MUITO_GRANDE",
        "Limite acumulado de transferência atingido."
      );
    }
  }

  /* =======================================================
     EXECUTAR REQUISIÇÃO HTTPS

     A conexão utiliza diretamente o IP validado.

     O domínio original é preservado no Host e no SNI,
     mantendo a verificação do certificado TLS.
  ======================================================= */

  private async executarRequisicao(
    destino: DestinoUrlValidado,

    tiposAceitos:
      readonly TipoConteudoImportacao[],

    timeoutMs: number
  ): Promise<RespostaHttpInterna> {
    const endereco =
      selecionarEnderecoIp(destino);

    const limiteResposta = Math.min(
      this.limites.maximoBytesPorResposta,
      this.bytesRestantes()
    );

    if (
      timeoutMs <= 0 ||
      limiteResposta <= 0
    ) {
      throw new ErroRequisicaoExterna(
        "LIMITE_EXTERNO_EXCEDIDO",
        "Orçamento de comunicação esgotado."
      );
    }

    return new Promise((resolve, reject) => {
      let finalizado = false;

      let conexaoValidada = false;

      let tamanhoRecebido = 0;

      const partes: Buffer[] = [];

      const requisicao = request(
        {
          protocol: "https:",

          hostname: endereco.endereco,

          port: 443,

          family: endereco.familia,

          servername: destino.dominio,

          method: "GET",

          path:
            destino.caminho +
            destino.consulta,

          agent: false,

          rejectUnauthorized: true,

          minVersion:
            CONFIGURACAO_HTTP.versaoMinimaTls,

          maxHeaderSize:
            CONFIGURACAO_HTTP
              .tamanhoMaximoCabecalhos,

          headers: {
            Host: destino.dominio,

            "User-Agent":
              CONFIGURACAO_HTTP.userAgent,

            Accept:
              tiposAceitos.join(", "),

            "Accept-Encoding": "identity",

            Connection: "close",
          },
        },

        (resposta) => {
          if (finalizado) {
            resposta.destroy();

            return;
          }

          try {
            if (
              !conexaoValidada ||
              !enderecoRemotoValido(
                resposta.socket.remoteAddress,
                endereco
              )
            ) {
              throw new ErroRequisicaoExterna(
                "DESTINO_NAO_PERMITIDO",
                "O destino conectado não foi autorizado."
              );
            }

            const status =
              resposta.statusCode ?? 0;

            /* =============================================
               REDIRECIONAMENTOS

               Não são seguidos automaticamente.
            ============================================= */

            if (
              CONFIGURACAO_HTTP
                .statusRedirecionamento
                .includes(status)
            ) {
              const localizacao =
                resposta.headers.location;

              if (
                typeof localizacao !== "string" ||
                localizacao.length === 0
              ) {
                throw new ErroRequisicaoExterna(
                  "REDIRECIONAMENTO_NAO_PERMITIDO",
                  "Redirecionamento externo inválido."
                );
              }

              concluir({
                tipo: "redirecionamento",

                localizacao,

                statusHttp: status,
              });

              resposta.destroy();

              return;
            }

            /* =============================================
               STATUS HTTP

               Apenas respostas completas HTTP 200.
            ============================================= */

            if (status !== 200) {
              throw erroPorStatusHttp(status);
            }

            /* =============================================
               CODIFICAÇÃO DE TRANSFERÊNCIA

               Não aceita conteúdo comprimido.
               Evita descompressão sem limites.
            ============================================= */

            const contentEncoding =
              resposta.headers[
                "content-encoding"
              ];

            if (
              contentEncoding !== undefined &&
              (
                typeof contentEncoding !== "string" ||
                contentEncoding
                  .trim()
                  .toLowerCase() !== "identity"
              )
            ) {
              throw new ErroRequisicaoExterna(
                "TIPO_CONTEUDO_INVALIDO",
                "Codificação de transferência não permitida."
              );
            }

            /* =============================================
               TIPO DE CONTEÚDO
            ============================================= */

            const contentType =
              resposta.headers["content-type"];

            const tipoConteudo =
              extrairTipoConteudo(contentType);

            if (
              !tiposAceitos.includes(
                tipoConteudo as TipoConteudoImportacao
              )
            ) {
              throw new ErroRequisicaoExterna(
                "TIPO_CONTEUDO_INVALIDO",
                "O fornecedor retornou conteúdo não permitido."
              );
            }

            const codificacao =
              extrairCodificacao(
                contentType as string
              );

            /* =============================================
               TAMANHO DECLARADO
            ============================================= */

            const tamanhoDeclarado =
              extrairTamanhoDeclarado(
                resposta.headers[
                  "content-length"
                ]
              );

            if (
              tamanhoDeclarado !== null &&
              tamanhoDeclarado >
                limiteResposta
            ) {
              throw new ErroRequisicaoExterna(
                "RESPOSTA_MUITO_GRANDE",
                "A resposta excede o tamanho permitido."
              );
            }

            /* =============================================
               RECEBER CONTEÚDO EM STREAM
            ============================================= */

            resposta.on(
              "data",
              (parte: Buffer) => {
                if (finalizado) {
                  return;
                }

                tamanhoRecebido +=
                  parte.length;

                this.bytesRecebidos +=
                  parte.length;

                if (
                  tamanhoRecebido >
                    limiteResposta ||
                  this.bytesRecebidos >
                    this.limites.maximoBytesTotais
                ) {
                  falhar(
                    new ErroRequisicaoExterna(
                      "RESPOSTA_MUITO_GRANDE",
                      "Limite de transferência excedido."
                    )
                  );

                  resposta.destroy();

                  return;
                }

                partes.push(parte);
              }
            );

            /* =============================================
               CONCLUIR RECEBIMENTO
            ============================================= */

            resposta.once("end", () => {
              if (finalizado) {
                return;
              }

              try {
                if (
                  !resposta.complete ||
                  (
                    tamanhoDeclarado !== null &&
                    tamanhoDeclarado !==
                      tamanhoRecebido
                  )
                ) {
                  throw new ErroRequisicaoExterna(
                    "ACESSO_EXTERNO_NEGADO",
                    "A resposta externa está incompleta.",
                    true
                  );
                }

                if (tamanhoRecebido === 0) {
                  throw new ErroRequisicaoExterna(
                    "DADOS_INSUFICIENTES",
                    "O fornecedor retornou conteúdo vazio."
                  );
                }

                const buffer = Buffer.concat(
                  partes,
                  tamanhoRecebido
                );

                const decodificador =
                  new TextDecoder(
                    codificacao,
                    {
                      fatal: true,
                    }
                  );

                const corpo =
                  decodificador.decode(buffer);

                concluir({
                  tipo: "conteudo",

                  statusHttp: status,

                  tipoConteudo,

                  corpo,

                  tamanhoBytes:
                    tamanhoRecebido,
                });
              } catch (erro) {
                if (
                  erro instanceof
                    ErroRequisicaoExterna
                ) {
                  falhar(erro);

                  return;
                }

                falhar(
                  new ErroRequisicaoExterna(
                    "TIPO_CONTEUDO_INVALIDO",
                    "Não foi possível decodificar o conteúdo."
                  )
                );
              }
            });

            resposta.once("aborted", () => {
              falhar(
                new ErroRequisicaoExterna(
                  "ACESSO_EXTERNO_NEGADO",
                  "A resposta externa foi interrompida.",
                  true
                )
              );
            });

            resposta.once("error", () => {
              falhar(
                new ErroRequisicaoExterna(
                  "ACESSO_EXTERNO_NEGADO",
                  "Falha no recebimento da resposta.",
                  true
                )
              );
            });

            resposta.once("close", () => {
              if (
                !finalizado &&
                !resposta.complete
              ) {
                falhar(
                  new ErroRequisicaoExterna(
                    "ACESSO_EXTERNO_NEGADO",
                    "A conexão externa foi encerrada.",
                    true
                  )
                );
              }
            });
          } catch (erro) {
            falhar(erro);

            resposta.destroy();
          }
        }
      );

      /* ===================================================
         LIMPAR RECURSOS
      =================================================== */

      const limpar = (): void => {
        clearTimeout(temporizador);

        this.signal?.removeEventListener(
          "abort",
          cancelar
        );

        partes.length = 0;
      };

      /* ===================================================
         CONCLUIR REQUISIÇÃO
      =================================================== */

      const concluir = (
        resultado: RespostaHttpInterna
      ): void => {
        if (finalizado) {
          return;
        }

        finalizado = true;

        limpar();

        resolve(resultado);
      };

      /* ===================================================
         INTERROMPER REQUISIÇÃO
      =================================================== */

      const falhar = (
        erro: unknown
      ): void => {
        if (finalizado) {
          return;
        }

        finalizado = true;

        limpar();

        requisicao.destroy();

        reject(erro);
      };

      /* ===================================================
         CANCELAMENTO EXTERNO
      =================================================== */

      const cancelar = (): void => {
        falhar(
          new ErroRequisicaoExterna(
            "IMPORTACAO_CANCELADA",
            "A importação foi cancelada."
          )
        );
      };

      /* ===================================================
         VERIFICAR CONEXÃO TLS
      =================================================== */

      requisicao.once("socket", (socket) => {
        socket.once("secureConnect", () => {
          if (finalizado) {
            socket.destroy();

            return;
          }

          if (
            !enderecoRemotoValido(
              socket.remoteAddress,
              endereco
            ) ||
            socket.remotePort !== 443
          ) {
            falhar(
              new ErroRequisicaoExterna(
                "DESTINO_NAO_PERMITIDO",
                "O endereço remoto não corresponde ao destino autorizado."
              )
            );

            return;
          }

          conexaoValidada = true;
        });
      });

      /* ===================================================
         ERROS DE CONEXÃO
      =================================================== */

      requisicao.once("error", (erro) => {
        const codigo = (
          erro as NodeJS.ErrnoException
        ).code;

        const errosTemporarios = new Set([
          "ECONNRESET",
          "ECONNREFUSED",
          "ETIMEDOUT",
          "EHOSTUNREACH",
          "ENETUNREACH",
          "EPIPE",
        ]);

        falhar(
          new ErroRequisicaoExterna(
            "ACESSO_EXTERNO_NEGADO",
            "Não foi possível estabelecer uma conexão HTTPS segura.",
            typeof codigo === "string" &&
              errosTemporarios.has(codigo)
          )
        );
      });

      /* ===================================================
         TIMEOUT ABSOLUTO

         Limita a duração total da conexão,
         não apenas períodos de inatividade.
      =================================================== */

      const temporizador = setTimeout(() => {
        falhar(
          new ErroRequisicaoExterna(
            "TEMPO_LIMITE_EXCEDIDO",
            "Tempo limite da requisição externa excedido.",
            true
          )
        );
      }, timeoutMs);

      this.signal?.addEventListener(
        "abort",
        cancelar,
        { once: true }
      );

      if (this.signal?.aborted) {
        cancelar();

        return;
      }

      requisicao.end();
    });
  }

  /* =======================================================
     EXECUTAR IMPORTAÇÃO HTTP

     Valida cada destino, controla redirecionamentos
     e compartilha o orçamento acumulado.
  ======================================================= */

  private async executar(
    requisicao: RequisicaoExternaImportador
  ): Promise<ResultadoRequisicaoExterna> {
    const iniciadoEm =
      performance.now();

    const redirecionamentosIniciais =
      this.redirecionamentosRealizados;

    const tiposAceitos =
      validarTiposConteudo(
        requisicao.tiposConteudoAceitos
      );

    let urlAtual = requisicao.url;

    const urlsVisitadas =
      new Set<string>();

    while (true) {
      this.verificarOrcamento();

      const prazoRequisicao =
        performance.now() +
        Math.min(
          this.limites.timeoutRequisicaoMs,
          this.tempoRestante()
        );

      /* ===================================================
         RESERVAR TENTATIVA

         Inclui tentativas que falham na validação DNS.
      =================================================== */

      this.requisicoesRealizadas++;

      /* ===================================================
         VALIDAR DESTINO
      =================================================== */

      const destino =
        await validarDestinoUrl(
          urlAtual,
          {
            dominiosPermitidos:
              this.dominiosPermitidos,

            ...(this.signal
              ? { signal: this.signal }
              : {}),

            timeoutDnsMs: Math.max(
              1,
              Math.min(
                3000,
                this.tempoRestante(),
                Math.floor(
                  prazoRequisicao -
                  performance.now()
                )
              )
            ),
          }
        );

      if (!destino.sucesso) {
        return resultadoFalha(
          this.signal?.aborted
            ? "IMPORTACAO_CANCELADA"
            : destino.codigo,

          this.signal?.aborted
            ? "A importação foi cancelada."
            : destino.mensagem,

          !this.signal?.aborted &&
            destino.codigo ===
              "TEMPO_LIMITE_EXCEDIDO"
        );
      }

      if (this.signal?.aborted) {
        throw new ErroRequisicaoExterna(
          "IMPORTACAO_CANCELADA",
          "A importação foi cancelada."
        );
      }

      /* ===================================================
         PREVENIR CICLOS DE REDIRECIONAMENTO
      =================================================== */

      if (
        urlsVisitadas.has(
          destino.dados.url
        )
      ) {
        return resultadoFalha(
          "REDIRECIONAMENTO_NAO_PERMITIDO",
          "Foi detectado um ciclo de redirecionamento."
        );
      }

      urlsVisitadas.add(
        destino.dados.url
      );

      /* ===================================================
         CALCULAR TEMPO DISPONÍVEL

         Inclui o tempo gasto na resolução DNS.
      =================================================== */

      const timeoutMs = Math.floor(
        Math.min(
          this.tempoRestante(),
          prazoRequisicao -
            performance.now()
        )
      );

      if (timeoutMs <= 0) {
        return resultadoFalha(
          "TEMPO_LIMITE_EXCEDIDO",
          "Tempo disponível para conexão esgotado.",
          true
        );
      }

      /* ===================================================
         EXECUTAR CONEXÃO HTTPS
      =================================================== */

      const resposta =
        await this.executarRequisicao(
          destino.dados,

          tiposAceitos,

          timeoutMs
        );

      /* ===================================================
         PROCESSAR REDIRECIONAMENTO
      =================================================== */

      if (
        resposta.tipo ===
          "redirecionamento"
      ) {
        if (
          this.redirecionamentosRealizados >=
          this.limites.maximoRedirecionamentos
        ) {
          return resultadoFalha(
            "REDIRECIONAMENTO_NAO_PERMITIDO",
            "Limite de redirecionamentos atingido."
          );
        }

        this.redirecionamentosRealizados++;

        const redirecionamento =
          resolverUrlRedirecionamento(
            destino.dados.url,

            resposta.localizacao,

            this.dominiosPermitidos
          );

        if (!redirecionamento.sucesso) {
          return resultadoFalha(
            "REDIRECIONAMENTO_NAO_PERMITIDO",
            redirecionamento.mensagem
          );
        }

        urlAtual =
          redirecionamento.dados.url;

        continue;
      }

      /* ===================================================
         RETORNAR RESPOSTA VALIDADA
      =================================================== */

      const resultado:
        RespostaExternaImportador = {
          urlFinal:
            destino.dados.url,

          statusHttp:
            resposta.statusHttp,

          tipoConteudo:
            resposta.tipoConteudo,

          corpo:
            resposta.corpo,

          tamanhoBytes:
            resposta.tamanhoBytes,

          quantidadeRedirecionamentos:
            this.redirecionamentosRealizados -
            redirecionamentosIniciais,

          duracaoMilissegundos:
            Math.ceil(
              performance.now() -
              iniciadoEm
            ),
        };

      return {
        sucesso: true,

        resposta: resultado,
      };
    }
  }

  /* =======================================================
     MÉTODO PÚBLICO

     Impede requisições simultâneas na mesma instância,
     evitando concorrência no orçamento compartilhado.
  ======================================================= */

  async obter(
    requisicao: RequisicaoExternaImportador
  ): Promise<ResultadoRequisicaoExterna> {
    if (this.executando) {
      return resultadoFalha(
        "LIMITE_EXTERNO_EXCEDIDO",
        "Já existe uma requisição externa em andamento."
      );
    }

    this.executando = true;

    try {
      if (
        typeof requisicao !== "object" ||
        requisicao === null
      ) {
        return resultadoFalha(
          "URL_INVALIDA",
          "Solicitação externa inválida."
        );
      }

      return await this.executar(
        requisicao
      );
    } catch (erro) {
      if (
        erro instanceof
          ErroRequisicaoExterna
      ) {
        return resultadoFalha(
          erro.codigo,

          erro.message,

          erro.permiteNovaTentativa,

          erro.statusHttpExterno
        );
      }

      return resultadoFalha(
        "ERRO_INTERNO",
        "Falha interna na comunicação externa."
      );
    } finally {
      this.executando = false;
    }
  }
}

/* =========================================================
   CRIAR CLIENTE HTTP SEGURO

   Uma nova instância deverá ser criada para
   cada operação de importação.

   Não reutilizar globalmente entre usuários
   ou importações independentes.
========================================================= */

export function criarClienteHttpSeguro(
  opcoes: OpcoesClienteHttpSeguro
): ClienteHttpImportador {
  return new ClienteHttpSeguro(
    opcoes
  );
}

