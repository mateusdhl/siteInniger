import {
  createHash,
} from "node:crypto";

import {
  Timestamp,
  type Transaction,
} from "firebase-admin/firestore";

import {
  adminDb,
} from "../config/firebaseAdmin";

import {
  PERMISSOES,
  type ContextoAutenticacao,
  type AdministradorAutenticado,
} from "../types/autenticacao";

import {
  VERSAO_SCHEMA_IMPORTACAO,
  type ImportacaoProduto,
  type SolicitarImportacaoProduto,
  type ImportacaoProdutoSolicitada,
  type ResultadoImportacaoProdutoApi,
  type MetricasImportacao,
  type ErroImportacaoProduto,
} from "../types/importacaoProduto";

import {
  type NovoEventoAuditoria,
} from "../types/auditoria";

import {
  registrarAuditoriaEmTransacao,
  registrarAuditoria,
} from "./auditoriaService";

import {
  ErroServicoImportacao,
  validarSolicitacaoImportacao,
  executarImportacaoProduto,
  gerarIdImportacao,
  type ResultadoExecucaoImportacao,
} from "./importacaoProdutoService";

/* =========================================================
   INNIGER — PERSISTÊNCIA DE IMPORTAÇÕES

   Responsabilidades:
   - Reservar identificadores.
   - Controlar idempotência.
   - Persistir solicitações.
   - Controlar estados da importação.
   - Confirmar permissões administrativas.
   - Confirmar versão do fornecedor.
   - Armazenar resultados normalizados.
   - Registrar auditoria transacional.
   - Controlar validade das importações.

   Não realiza:
   - Publicação de produtos.
   - Cadastro automático de produtos.
   - Exclusão automática de auditorias.
   - Alteração de estoque.
   - Alteração de preços internos.
========================================================= */

/* =========================================================
   COLEÇÕES
========================================================= */

const COLECOES = Object.freeze({
  importacoes: "importacoesProdutos",

  idempotencia: "idempotenciaImportacoes",

  administradores: "administradores",

  fornecedores: "fornecedores",
});

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO = Object.freeze({
  validadeImportacaoMs:
    24 * 60 * 60 * 1000,

  validadeProcessamentoMs:
    2 * 60 * 1000,

  maximoBytesResultado:
    500 * 1024,

  maximoProfundidade: 20,

  maximoElementos: 20000,
});

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface ReservaImportacao {
  readonly id: string;

  readonly nova: boolean;

  readonly importacao:
    ImportacaoProduto;
}

interface RegistroIdempotencia {
  readonly importacaoId: string;

  readonly solicitadoPor: string;

  readonly hashSolicitacao: string;

  readonly criadoEm: Timestamp;
}

/* =========================================================
   REFERÊNCIAS DO FIRESTORE
========================================================= */

const importacoesRef =
  adminDb.collection(
    COLECOES.importacoes,
  );

const idempotenciaRef =
  adminDb.collection(
    COLECOES.idempotencia,
  );

const administradoresRef =
  adminDb.collection(
    COLECOES.administradores,
  );

const fornecedoresRef =
  adminDb.collection(
    COLECOES.fornecedores,
  );

/* =========================================================
   VALIDAR ADMINISTRADOR
========================================================= */

function obterAdministrador(
  contexto: ContextoAutenticacao,
): AdministradorAutenticado {
  const usuario = contexto.usuario;

  if (
    usuario.perfil !== "administrador"
  ) {
    throw new ErroServicoImportacao(
      "ACESSO_NEGADO",
      "Acesso exclusivamente administrativo.",
      403,
    );
  }

  if (
    !usuario.permissoes.includes(
      PERMISSOES.PRODUTOS_IMPORTAR,
    )
  ) {
    throw new ErroServicoImportacao(
      "PERMISSAO_INSUFICIENTE",
      "A conta não possui permissão para importar produtos.",
      403,
    );
  }

  return usuario;
}

/* =========================================================
   CONFIRMAR PERMISSÕES EM TRANSAÇÃO

   Impede que alterações administrativas
   concorrentes sejam ignoradas.
========================================================= */

async function confirmarAdministrador(
  transacao: Transaction,

  administrador:
    AdministradorAutenticado,
): Promise<void> {
  const documento =
    await transacao.get(
      administradoresRef.doc(
        administrador.uid,
      ),
    );

  const registro =
    documento.data();

  if (
    !documento.exists ||

    !registro ||

    registro.uid !== administrador.uid ||

    registro.status !== "ativo" ||

    registro.cargo !== administrador.cargo
  ) {
    throw new ErroServicoImportacao(
      "ACESSO_NEGADO",
      "A conta administrativa não está autorizada.",
      403,
    );
  }

  if (
    registro.versaoPermissoes !==
      administrador.versaoPermissoes
  ) {
    throw new ErroServicoImportacao(
      "PERMISSOES_DESATUALIZADAS",
      "As permissões administrativas foram atualizadas.",
      403,
    );
  }

  if (
    !Array.isArray(
      registro.permissoes,
    ) ||

    !registro.permissoes.includes(
      PERMISSOES.PRODUTOS_IMPORTAR,
    )
  ) {
    throw new ErroServicoImportacao(
      "PERMISSAO_INSUFICIENTE",
      "Permissão de importação indisponível.",
      403,
    );
  }
}

/* =========================================================
   GERAR HASH
========================================================= */

function gerarHash(
  valor: string,
): string {
  return createHash("sha256")
    .update(valor, "utf8")
    .digest("hex");
}

/* =========================================================
   GERAR IDENTIFICADOR DE IDEMPOTÊNCIA

   A mesma chave pode ser utilizada por
   administradores diferentes sem conflito.

   A chave original não será utilizada
   diretamente como caminho do Firestore.
========================================================= */

function gerarIdIdempotencia(
  uid: string,

  chave: string,
): string {
  return gerarHash(
    JSON.stringify([
      "importacao_produto",
      uid,
      chave,
    ]),
  );
}

/* =========================================================
   CRIAR MÉTRICAS INICIAIS
========================================================= */

function criarMetricasIniciais():
  MetricasImportacao {
  return {
    duracaoMilissegundos: null,

    quantidadeRequisicoes: 0,

    quantidadeRedirecionamentos: 0,

    bytesRecebidos: 0,

    imagensEncontradas: 0,

    variacoesEncontradas: 0,

    tentativas: 0,
  };
}

/* =========================================================
   CRIAR EVENTO DE AUDITORIA

   Utiliza as ações já existentes no
   contrato original de auditoria.

   Não registra:
   - HTML externo.
   - Descrições completas.
   - URLs com parâmetros.
   - Tokens.
   - Senhas.
   - Chaves de idempotência originais.
========================================================= */

function criarEventoAuditoria(
  contexto: ContextoAutenticacao,

  importacaoId: string,

  fornecedorId: string,

  evento: string,

  status:
    NovoEventoAuditoria["status"],

  codigoErro?: string,
): NovoEventoAuditoria {
  return {
    categoria: "auditoria",

    modulo: "integracoes",

    acao:
      status === "falha"

        ? "INTEGRACAO_FALHA"

        : status === "pendente"

          ? "CONFIGURACAO_ALTERADA"

          : "OPERACAO_CONCLUIDA",

    severidade:
      status === "falha"
        ? "erro"
        : status === "negado"
          ? "aviso"
          : "info",

    status,

    origem: "backend",

    descricao:
      "Evento de importação de produto.",

    ator: {
      uid:
        contexto.usuario.uid,

      perfil:
        contexto.usuario.perfil,
    },

    contexto: {
      requestId:
        contexto.auditoria.requestId,

      ambiente:
        contexto.auditoria.ambiente,

      correlationId:
        importacaoId,
    },

    entidade: {
      tipo: "importacaoProduto",

      id: importacaoId,
    },

    metadados: {
      evento,

      fornecedorId,

      ...(codigoErro
        ? { codigoErro }
        : {}),
    },

    ...(codigoErro
      ? {
          erro: {
            codigo: codigoErro,

            mensagem:
              "Falha na importação de produto.",
          },
        }
      : {}),
  };
}

/* =========================================================
   VALIDAR ESTRUTURA SERIALIZÁVEL

   Impede:
   - Valores undefined.
   - Funções.
   - Objetos não convencionais.
   - Números não finitos.
   - Referências circulares.
   - Estruturas excessivamente profundas.
   - Chaves perigosas.

   Esta validação estrutural não substitui
   a validação semântica dos campos.
========================================================= */

function validarEstruturaResultado(
  valor: unknown,
): void {
  let elementos = 0;

  const visitados =
    new WeakSet<object>();

  function visitar(
    item: unknown,

    profundidade: number,
  ): void {
    elementos += 1;

    if (
      elementos >
        CONFIGURACAO.maximoElementos ||

      profundidade >
        CONFIGURACAO.maximoProfundidade
    ) {
      throw new ErroServicoImportacao(
        "FALHA_PERSISTENCIA",
        "O resultado possui uma estrutura excessivamente complexa.",
        422,
      );
    }

    if (
      item === null ||

      typeof item === "string" ||

      typeof item === "boolean"
    ) {
      return;
    }

    if (typeof item === "number") {
      if (!Number.isFinite(item)) {
        throw new ErroServicoImportacao(
          "FALHA_PERSISTENCIA",
          "O resultado contém um número inválido.",
          422,
        );
      }

      return;
    }

    if (
      typeof item !== "object"
    ) {
      throw new ErroServicoImportacao(
        "FALHA_PERSISTENCIA",
        "O resultado contém um tipo não permitido.",
        422,
      );
    }

    if (visitados.has(item)) {
      throw new ErroServicoImportacao(
        "FALHA_PERSISTENCIA",
        "O resultado contém uma referência circular.",
        422,
      );
    }

    visitados.add(item);

    if (Array.isArray(item)) {
      for (const elemento of item) {
        visitar(
          elemento,
          profundidade + 1,
        );
      }

    } else {
      const prototipo =
        Object.getPrototypeOf(item);

      if (
        prototipo !== Object.prototype &&

        prototipo !== null
      ) {
        throw new ErroServicoImportacao(
          "FALHA_PERSISTENCIA",
          "O resultado contém um objeto não permitido.",
          422,
        );
      }

      for (
        const [chave, conteudo]
          of Object.entries(item)
      ) {
        if (
          chave === "__proto__" ||

          chave === "constructor" ||

          chave === "prototype"
        ) {
          throw new ErroServicoImportacao(
            "FALHA_PERSISTENCIA",
            "O resultado contém uma chave não permitida.",
            422,
          );
        }

        visitar(
          conteudo,
          profundidade + 1,
        );
      }
    }

    visitados.delete(item);
  }

  visitar(valor, 0);

  const tamanhoBytes =
    Buffer.byteLength(
      JSON.stringify(valor),
      "utf8",
    );

  if (
    tamanhoBytes >
      CONFIGURACAO.maximoBytesResultado
  ) {
    throw new ErroServicoImportacao(
      "RESPOSTA_MUITO_GRANDE",
      "O resultado excede o limite de armazenamento.",
      422,
    );
  }
}

/* =========================================================
   RESERVAR IMPORTAÇÃO

   A reserva e a chave de idempotência
   são criadas na mesma transação.

   Solicitações concorrentes com a mesma
   chave não iniciam novas importações.
========================================================= */

async function reservarImportacao(
  dados: SolicitarImportacaoProduto,

  contexto: ContextoAutenticacao,
): Promise<ReservaImportacao> {
  const administrador =
    obterAdministrador(contexto);

  const solicitacao =
    validarSolicitacaoImportacao(dados);

  const id =
    gerarIdImportacao();

  const idIdempotencia =
    gerarIdIdempotencia(
      administrador.uid,

      solicitacao.chaveIdempotencia,
    );

  const hashSolicitacao =
    gerarHash(
      JSON.stringify({
        url: solicitacao.url,

        fornecedorId:
          solicitacao.fornecedorId,

        finalidade:
          solicitacao.finalidade,
      }),
    );

  const referenciaIdempotencia =
    idempotenciaRef.doc(
      idIdempotencia,
    );

  return adminDb.runTransaction(
    async (transacao) => {
      await confirmarAdministrador(
        transacao,

        administrador,
      );

      /* ===================================================
         VERIFICAR SOLICITAÇÃO ANTERIOR
      =================================================== */

      const documentoIdempotencia =
        await transacao.get(
          referenciaIdempotencia,
        );

      if (documentoIdempotencia.exists) {
        const registro =
          documentoIdempotencia.data() as
            RegistroIdempotencia;

        if (
          registro.solicitadoPor !==
            administrador.uid ||

          registro.hashSolicitacao !==
            hashSolicitacao
        ) {
          throw new ErroServicoImportacao(
            "DADOS_INVALIDOS",
            "A chave de idempotência já foi utilizada em outra solicitação.",
            409,
          );
        }

        const documentoImportacao =
          await transacao.get(
            importacoesRef.doc(
              registro.importacaoId,
            ),
          );

        if (!documentoImportacao.exists) {
          throw new ErroServicoImportacao(
            "FALHA_PERSISTENCIA",
            "A solicitação anterior está indisponível.",
            500,
          );
        }

        const importacao =
          documentoImportacao.data() as
            ImportacaoProduto;

        if (
          importacao.solicitadoPor !==
            administrador.uid
        ) {
          throw new ErroServicoImportacao(
            "ACESSO_NEGADO",
            "Importação não autorizada.",
            403,
          );
        }

        return {
          id: importacao.id,

          nova: false,

          importacao,
        };
      }

      /* ===================================================
         CONFIRMAR EXISTÊNCIA DO FORNECEDOR
      =================================================== */

      const documentoFornecedor =
        await transacao.get(
          fornecedoresRef.doc(
            solicitacao.fornecedorId,
          ),
        );

      if (!documentoFornecedor.exists) {
        throw new ErroServicoImportacao(
          "FORNECEDOR_NAO_ENCONTRADO",
          "Fornecedor não encontrado.",
          404,
        );
      }

      const fornecedor =
        documentoFornecedor.data();

      if (
        fornecedor?.status !== "ativo"
      ) {
        throw new ErroServicoImportacao(
          "FORNECEDOR_INATIVO",
          "O fornecedor não está ativo.",
          403,
        );
      }

      if (
        fornecedor.importacao
          ?.habilitada !== true
      ) {
        throw new ErroServicoImportacao(
          "IMPORTACAO_DESABILITADA",
          "A importação está desabilitada.",
          403,
        );
      }

      /* ===================================================
         CONSTRUIR REGISTRO INICIAL
      =================================================== */

      const agora =
        Timestamp.now();

      const importacao:
        ImportacaoProduto = {
          id,

          versaoSchema:
            VERSAO_SCHEMA_IMPORTACAO,

          versao: 1,

          status: "processando",

          origem: {
            tipoIntegracao: "url",

            fornecedorId:
              solicitacao.fornecedorId,

            urlOriginal:
              solicitacao.url,

            urlFinal: null,

            dominio:
              solicitacao.dominio,

            plataforma:
              "desconhecida",

            adaptadorId: "",

            versaoAdaptador: "",

            metodosExtracao: [],

            coletadoEm: null,
          },

          destino: {
            finalidade:
              "novo_produto",

            produtoId: null,

            variacaoId: null,

            vinculoFornecedorId: null,
          },

          dados: null,

          rastreabilidade: [],

          avisos: [],

          duplicidades: [],

          qualidade: null,

          metricas:
            criarMetricasIniciais(),

          revisao: {
            status: "pendente",

            camposRevisados: [],

            camposCorrigidos: [],

            revisadoPor: null,

            iniciadoEm: null,

            concluidoEm: null,

            observacao: null,
          },

          erro: null,

          chaveIdempotencia:
            idIdempotencia,

          requestId:
            contexto.auditoria.requestId,

          solicitadoPor:
            administrador.uid,

          criadoEm: agora,

          atualizadoEm: agora,

          iniciadoEm: agora,

          concluidoEm: null,

          expiraEm:
            Timestamp.fromMillis(
              agora.toMillis() +
                CONFIGURACAO
                  .validadeProcessamentoMs,
            ),

          consumidoEm: null,

          consumidoPor: null,
        };

      /* ===================================================
         CRIAR IMPORTAÇÃO
      =================================================== */

      transacao.create(
        importacoesRef.doc(id),

        importacao,
      );

      /* ===================================================
         RESERVAR IDEMPOTÊNCIA
      =================================================== */

      const registroIdempotencia:
        RegistroIdempotencia = {
          importacaoId: id,

          solicitadoPor:
            administrador.uid,

          hashSolicitacao,

          criadoEm: agora,
        };

      transacao.create(
        referenciaIdempotencia,

        registroIdempotencia,
      );

      /* ===================================================
         REGISTRAR AUDITORIA INICIAL
      =================================================== */

      registrarAuditoriaEmTransacao(
        transacao,

        criarEventoAuditoria(
          contexto,

          id,

          solicitacao.fornecedorId,

          "IMPORTACAO_INICIADA",

          "pendente",
        ),
      );

      return {
        id,

        nova: true,

        importacao,
      };
    },
  );
}

/* =========================================================
   PERSISTIR RESULTADO

   Antes de salvar os dados externos:

   - Confirma permissões atuais.
   - Confirma propriedade da importação.
   - Confirma estado do processamento.
   - Confirma prazo de execução.
   - Confirma versão do fornecedor.
   - Valida tamanho e estrutura.
========================================================= */

async function persistirResultado(
  execucao: ResultadoExecucaoImportacao,

  contexto: ContextoAutenticacao,
): Promise<ImportacaoProduto> {
  const administrador =
    obterAdministrador(contexto);

  validarEstruturaResultado(
    execucao.resultado,
  );

  const referencia =
    importacoesRef.doc(
      execucao.importacaoId,
    );

  return adminDb.runTransaction(
    async (transacao) => {
      await confirmarAdministrador(
        transacao,

        administrador,
      );

      const documento =
        await transacao.get(
          referencia,
        );

      if (!documento.exists) {
        throw new ErroServicoImportacao(
          "FALHA_PERSISTENCIA",
          "Importação não encontrada.",
          404,
        );
      }

      const atual =
        documento.data() as
          ImportacaoProduto;

      if (
        atual.solicitadoPor !==
          administrador.uid ||

        execucao.solicitadoPor !==
          administrador.uid ||

        atual.requestId !==
          execucao.requestId ||

        atual.origem.fornecedorId !==
          execucao.fornecedorId ||

        atual.origem.urlOriginal !==
          execucao.urlOriginal ||

        atual.chaveIdempotencia !==
          gerarIdIdempotencia(
            administrador.uid,

            execucao.chaveIdempotencia,
          )
      ) {
        throw new ErroServicoImportacao(
          "ACESSO_NEGADO",
          "O resultado não pertence à importação reservada.",
          403,
        );
      }

      if (
        atual.status !== "processando" ||

        atual.consumidoEm !== null
      ) {
        throw new ErroServicoImportacao(
          "IMPORTACAO_CANCELADA",
          "A importação não está disponível para conclusão.",
          409,
        );
      }

      const agora =
        Timestamp.now();

      if (
        !atual.expiraEm ||

        atual.expiraEm.toMillis() <=
          agora.toMillis()
      ) {
        throw new ErroServicoImportacao(
          "IMPORTACAO_EXPIRADA",
          "O prazo de processamento foi excedido.",
          409,
        );
      }

      /* ===================================================
         CONFIRMAR FORNECEDOR

         Caso a configuração tenha sido alterada
         durante a extração, o resultado não
         será aceito.
      =================================================== */

      const documentoFornecedor =
        await transacao.get(
          fornecedoresRef.doc(
            execucao.fornecedorId,
          ),
        );

      const fornecedor =
        documentoFornecedor.data();

      if (
        !documentoFornecedor.exists ||

        !fornecedor ||

        fornecedor.status !== "ativo" ||

        fornecedor.importacao
          ?.habilitada !== true ||

        fornecedor.versao !==
          execucao.versaoFornecedor
      ) {
        throw new ErroServicoImportacao(
          "IMPORTACAO_DESABILITADA",
          "A configuração do fornecedor foi alterada durante a importação.",
          409,
        );
      }

      /* ===================================================
         CONSTRUIR RESULTADO PERSISTIDO
      =================================================== */

      const resultado =
        execucao.resultado;

      const atualizado:
        ImportacaoProduto = {
          ...atual,

          versao:
            atual.versao + 1,

          status:
            resultado.sucesso
              ? resultado.status
              : "falhou",

          origem: {
            ...atual.origem,

            adaptadorId:
              execucao.adaptadorId,

            versaoAdaptador:
              execucao.versaoAdaptador,

            plataforma:
              resultado.sucesso

                ? resultado.plataforma

                : "desconhecida",

            metodosExtracao:
              resultado.sucesso

                ? resultado.metodosExtracao

                : [],

            coletadoEm:
              resultado.sucesso

                ? Timestamp.fromDate(
                    execucao.concluidoEm,
                  )

                : null,
          },

          dados:
            resultado.sucesso

              ? resultado.dados

              : null,

          rastreabilidade:
            resultado.sucesso

              ? resultado.rastreabilidade

              : [],

          avisos:
            resultado.avisos,

          qualidade:
            resultado.sucesso

              ? resultado.qualidade

              : null,

          metricas:
            resultado.metricas,

          erro:
            resultado.sucesso

              ? null

              : resultado.erro,

          atualizadoEm: agora,

          concluidoEm: agora,

          expiraEm:
            resultado.sucesso

              ? Timestamp.fromMillis(
                  agora.toMillis() +
                    CONFIGURACAO
                      .validadeImportacaoMs,
                )

              : null,
        };

      /* ===================================================
         SALVAR RESULTADO
      =================================================== */

      transacao.set(
        referencia,

        atualizado,
      );

      /* ===================================================
         AUDITORIA ATÔMICA
      =================================================== */

      registrarAuditoriaEmTransacao(
        transacao,

        criarEventoAuditoria(
          contexto,

          atualizado.id,

          atualizado.origem.fornecedorId,

          resultado.sucesso

            ? "IMPORTACAO_CONCLUIDA"

            : "IMPORTACAO_FALHOU",

          resultado.sucesso

            ? "sucesso"

            : "falha",

          resultado.sucesso

            ? undefined

            : resultado.erro.codigo,
        ),
      );

      return atualizado;
    },
  );
}

/* =========================================================
   NORMALIZAR ERRO PARA PERSISTÊNCIA

   Não armazena stack traces, respostas
   externas completas ou mensagens internas.
========================================================= */

function normalizarErroPersistencia(
  erro: unknown,
): ErroImportacaoProduto {
  if (
    erro instanceof ErroServicoImportacao
  ) {
    switch (erro.codigo) {
      case "TEMPO_LIMITE_EXCEDIDO":
        return {
          codigo:
            "TEMPO_LIMITE_EXCEDIDO",

          mensagem:
            "O tempo limite da importação foi excedido.",

          permiteNovaTentativa: true,

          statusHttpExterno: null,
        };

      case "IMPORTACAO_CANCELADA":
        return {
          codigo:
            "IMPORTACAO_CANCELADA",

          mensagem:
            "A importação foi cancelada.",

          permiteNovaTentativa: false,

          statusHttpExterno: null,
        };

      case "IMPORTACAO_EXPIRADA":
        return {
          codigo:
            "IMPORTACAO_EXPIRADA",

          mensagem:
            "A importação expirou.",

          permiteNovaTentativa: true,

          statusHttpExterno: null,
        };

      case "IMPORTACAO_DESABILITADA":
      case "FORNECEDOR_INATIVO":
      case "DOMINIO_NAO_AUTORIZADO":
        return {
          codigo: erro.codigo,

          mensagem:
            "A importação não está autorizada.",

          permiteNovaTentativa: false,

          statusHttpExterno: null,
        };

      case "FALHA_EXTRACAO":
      case "RESPOSTA_MUITO_GRANDE":
      case "LIMITE_EXTERNO_EXCEDIDO":
        return {
          codigo: erro.codigo,

          mensagem:
            "Não foi possível processar os dados externos.",

          permiteNovaTentativa: false,

          statusHttpExterno: null,
        };

      default:
        break;
    }
  }

  return {
    codigo:
      "FALHA_PERSISTENCIA",

    mensagem:
      "Não foi possível concluir a importação.",

    permiteNovaTentativa: true,

    statusHttpExterno: null,
  };
}

/* =========================================================
   REGISTRAR FALHA DA IMPORTAÇÃO

   Esta função somente encerra uma reserva
   existente.

   Não concede acesso aos dados importados
   nem depende de uma nova autorização para
   registrar a falha operacional.
========================================================= */

async function registrarFalhaImportacao(
  importacaoId: string,

  contexto: ContextoAutenticacao,

  erro: unknown,
): Promise<void> {
  const referencia =
    importacoesRef.doc(
      importacaoId,
    );

  const erroNormalizado =
    normalizarErroPersistencia(
      erro,
    );

  await adminDb.runTransaction(
    async (transacao) => {
      const documento =
        await transacao.get(
          referencia,
        );

      if (!documento.exists) {
        return;
      }

      const importacao =
        documento.data() as
          ImportacaoProduto;

      if (
        importacao.solicitadoPor !==
          contexto.usuario.uid ||

        importacao.requestId !==
          contexto.auditoria.requestId ||

        importacao.status !==
          "processando"
      ) {
        return;
      }

      const agora =
        Timestamp.now();

      const status:
        ImportacaoProduto["status"] =

          erroNormalizado.codigo ===
            "IMPORTACAO_CANCELADA"

            ? "cancelada"

            : erroNormalizado.codigo ===
                "IMPORTACAO_EXPIRADA"

              ? "expirada"

              : "falhou";

      transacao.update(
        referencia,

        {
          status,

          versao:
            importacao.versao + 1,

          dados: null,

          erro:
            erroNormalizado,

          atualizadoEm: agora,

          concluidoEm: agora,

          expiraEm: null,
        },
      );

      registrarAuditoriaEmTransacao(
        transacao,

        criarEventoAuditoria(
          contexto,

          importacao.id,

          importacao.origem.fornecedorId,

          "IMPORTACAO_FALHOU",

          "falha",

          erro instanceof
            ErroServicoImportacao

              ? erro.codigo

              : erroNormalizado.codigo,
        ),
      );
    },
  );
}

/* =========================================================
   VERIFICAR EXPIRAÇÃO

   A expiração será aplicada quando a
   importação for consultada.

   Não exclui documentos nem auditorias.
========================================================= */

async function verificarExpiracao(
  importacaoId: string,

  contexto: ContextoAutenticacao,
): Promise<ImportacaoProduto> {
  const administrador =
    obterAdministrador(contexto);

  const referencia =
    importacoesRef.doc(
      importacaoId,
    );

  return adminDb.runTransaction(
    async (transacao) => {
      await confirmarAdministrador(
        transacao,

        administrador,
      );

      const documento =
        await transacao.get(
          referencia,
        );

      if (!documento.exists) {
        throw new ErroServicoImportacao(
          "DADOS_INVALIDOS",
          "Importação não encontrada.",
          404,
        );
      }

      const importacao =
        documento.data() as
          ImportacaoProduto;

      if (
        importacao.solicitadoPor !==
          administrador.uid
      ) {
        throw new ErroServicoImportacao(
          "ACESSO_NEGADO",
          "Importação não autorizada.",
          403,
        );
      }

      const agora =
        Timestamp.now();

      const statusExpiravel =
        importacao.status === "pendente" ||

        importacao.status === "processando" ||

        importacao.status === "parcial" ||

        importacao.status === "concluida";

      const expirou =
        statusExpiravel &&

        importacao.consumidoEm === null &&

        importacao.expiraEm !== null &&

        importacao.expiraEm.toMillis() <=
          agora.toMillis();

      if (!expirou) {
        return importacao;
      }

      const atualizado:
        ImportacaoProduto = {
          ...importacao,

          status: "expirada",

          versao:
            importacao.versao + 1,

          atualizadoEm: agora,

          concluidoEm:
            importacao.concluidoEm ??
              agora,

          erro: {
            codigo:
              "IMPORTACAO_EXPIRADA",

            mensagem:
              "O prazo de utilização da importação foi excedido.",

            permiteNovaTentativa: true,

            statusHttpExterno: null,
          },
        };

      transacao.set(
        referencia,

        atualizado,
      );

      registrarAuditoriaEmTransacao(
        transacao,

        criarEventoAuditoria(
          contexto,

          importacao.id,

          importacao.origem.fornecedorId,

          "IMPORTACAO_EXPIRADA",

          "sucesso",
        ),
      );

      return atualizado;
    },
  );
}

/* =========================================================
   CONVERTER DATA PARA API
========================================================= */

function converterData(
  data: Timestamp | null,
): string | null {
  return data
    ? data.toDate().toISOString()
    : null;
}

/* =========================================================
   CONVERTER RESPOSTA RESUMIDA
========================================================= */

function converterRespostaSolicitacao(
  importacao: ImportacaoProduto,
): ImportacaoProdutoSolicitada {
  return {
    id: importacao.id,

    status: importacao.status,

    versao: importacao.versao,

    fornecedorId:
      importacao.origem.fornecedorId,

    criadoEm:
      importacao.criadoEm
        .toDate()
        .toISOString(),
  };
}

/* =========================================================
   CONVERTER RESPOSTA DETALHADA

   Não expõe:
   - Chave de idempotência.
   - Request ID interno.
   - Identificação de outros administradores.
   - Configurações internas do fornecedor.
========================================================= */

function converterRespostaDetalhada(
  importacao: ImportacaoProduto,
): ResultadoImportacaoProdutoApi {
  const dadosDisponiveis =
    importacao.status === "parcial" ||

    importacao.status === "concluida";

  return {
    id: importacao.id,

    versao: importacao.versao,

    status: importacao.status,

    origem: {
      ...importacao.origem,

      coletadoEm:
        converterData(
          importacao.origem.coletadoEm,
        ),
    },

    destino:
      importacao.destino,

    dados:
      dadosDisponiveis

        ? importacao.dados

        : null,

    rastreabilidade:
      dadosDisponiveis

        ? importacao.rastreabilidade

        : [],

    avisos:
      importacao.avisos,

    duplicidades:
      dadosDisponiveis

        ? importacao.duplicidades

        : [],

    qualidade:
      dadosDisponiveis

        ? importacao.qualidade

        : null,

    revisao: {
      ...importacao.revisao,

      iniciadoEm:
        converterData(
          importacao.revisao.iniciadoEm,
        ),

      concluidoEm:
        converterData(
          importacao.revisao.concluidoEm,
        ),
    },

    erro:
      importacao.erro,

    criadoEm:
      importacao.criadoEm
        .toDate()
        .toISOString(),

    atualizadoEm:
      importacao.atualizadoEm
        .toDate()
        .toISOString(),

    concluidoEm:
      converterData(
        importacao.concluidoEm,
      ),

    expiraEm:
      converterData(
        importacao.expiraEm,
      ),

    consumidoEm:
      converterData(
        importacao.consumidoEm,
      ),
  };
}

/* =========================================================
   SOLICITAR IMPORTAÇÃO

   Ponto de entrada do serviço.

   Fluxo:
   1. Reservar importação.
   2. Registrar auditoria inicial.
   3. Executar adaptador.
   4. Persistir resultado.
   5. Registrar auditoria final.

   Uma solicitação repetida não executa
   novamente o importador.
========================================================= */

export async function solicitarImportacaoProduto(
  dados: SolicitarImportacaoProduto,

  contexto: ContextoAutenticacao,

  signal?: AbortSignal,
): Promise<ImportacaoProdutoSolicitada> {
  let reserva: ReservaImportacao;

  /* =======================================================
     RESERVAR SOLICITAÇÃO
  ======================================================= */

  try {
    reserva =
      await reservarImportacao(
        dados,

        contexto,
      );

  } catch (erro) {
    await registrarAuditoria({
      categoria: "auditoria",

      modulo: "integracoes",

      acao: "INTEGRACAO_FALHA",

      severidade: "aviso",

      status: "falha",

      origem: "backend",

      descricao:
        "Falha na reserva de importação.",

      ator: {
        uid:
          contexto.usuario.uid,

        perfil:
          contexto.usuario.perfil,
      },

      contexto: {
        requestId:
          contexto.auditoria.requestId,

        ambiente:
          contexto.auditoria.ambiente,
      },

      erro: {
        codigo:
          erro instanceof
            ErroServicoImportacao

              ? erro.codigo

              : "FALHA_PERSISTENCIA",

        mensagem:
          "Solicitação de importação não reservada.",
      },
    });

    throw erro;
  }

  /* =======================================================
     REUTILIZAR SOLICITAÇÃO EXISTENTE
  ======================================================= */

  if (!reserva.nova) {
    const existente =
      await verificarExpiracao(
        reserva.id,

        contexto,
      );

    return converterRespostaSolicitacao(
      existente,
    );
  }

  /* =======================================================
     EXECUTAR IMPORTAÇÃO
  ======================================================= */

  try {
    const execucao =
      await executarImportacaoProduto(
        dados,

        contexto,

        reserva.id,

        contexto.auditoria.requestId,

        signal,
      );

    const importacao =
      await persistirResultado(
        execucao,

        contexto,
      );

    return converterRespostaSolicitacao(
      importacao,
    );

  } catch (erro) {
    await registrarFalhaImportacao(
      reserva.id,

      contexto,

      erro,
    );

    throw erro;
  }
}

/* =========================================================
   CONSULTAR IMPORTAÇÃO

   Inicialmente, somente o administrador
   responsável pela solicitação pode
   consultar seus dados importados.
========================================================= */

export async function consultarImportacaoProduto(
  importacaoId: string,

  contexto: ContextoAutenticacao,
): Promise<ResultadoImportacaoProdutoApi> {
  if (
    typeof importacaoId !== "string" ||

    !/^[a-zA-Z0-9_-]{1,128}$/
      .test(importacaoId)
  ) {
    throw new ErroServicoImportacao(
      "DADOS_INVALIDOS",
      "Identificador de importação inválido.",
      400,
    );
  }

  const importacao =
    await verificarExpiracao(
      importacaoId,

      contexto,
    );

  return converterRespostaDetalhada(
    importacao,
  );
}