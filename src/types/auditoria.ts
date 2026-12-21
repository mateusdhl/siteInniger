
/* =========================================================
   INNIGER — TIPAGENS DE AUDITORIA

   Padronização dos eventos de segurança, auditoria,
   monitoramento operacional e análise de negócio.
========================================================= */

/* =========================================================
   VERSÃO DO SCHEMA
========================================================= */

export const VERSAO_SCHEMA_AUDITORIA = 1;

/* =========================================================
   CATEGORIAS
========================================================= */

export type CategoriaLog =
  | "auditoria"
  | "seguranca"
  | "operacional"
  | "analitico";

/* =========================================================
   PERFIS
========================================================= */

export type PerfilAuditoria =
  | "visitante"
  | "cliente"
  | "admin"
  | "auditor"
  | "sistema"
  | "desconhecido";

/* =========================================================
   MÓDULOS
========================================================= */

export type ModuloAuditoria =
  | "autenticacao"
  | "seguranca"
  | "clientes"
  | "administradores"
  | "produtos"
  | "catalogo"
  | "estoque"
  | "precos"
  | "promocoes"
  | "fornecedores"
  | "carrinho"
  | "pedidos"
  | "pagamentos"
  | "entregas"
  | "auditoria"
  | "configuracoes"
  | "integracoes"
  | "sistema";

/* =========================================================
   SEVERIDADE
========================================================= */

export type SeveridadeLog =
  | "debug"
  | "info"
  | "aviso"
  | "erro"
  | "critico";

/* =========================================================
   STATUS
========================================================= */

export type StatusLog =
  | "sucesso"
  | "falha"
  | "bloqueado"
  | "pendente";

/* =========================================================
   ORIGEM
========================================================= */

export type OrigemEvento =
  | "loja"
  | "painel_administrativo"
  | "backend"
  | "webhook"
  | "tarefa_agendada"
  | "integracao_externa"
  | "provedor_autenticacao";

/* =========================================================
   EVENTOS DE AUTENTICAÇÃO
========================================================= */

export type AcaoAutenticacao =
  | "LOGIN_CLIENTE_SUCESSO"
  | "LOGIN_CLIENTE_FALHA"
  | "LOGIN_ADMIN_SUCESSO"
  | "LOGIN_ADMIN_FALHA"
  | "LOGOUT"
  | "SESSAO_REVOGADA"
  | "EMAIL_VERIFICADO"
  | "VERIFICACAO_EMAIL_SOLICITADA"
  | "RECUPERACAO_SENHA_SOLICITADA"
  | "SENHA_ALTERADA"
  | "MFA_ATIVADO"
  | "MFA_DESATIVADO"
  | "MFA_FALHA";

/* =========================================================
   EVENTOS DE SEGURANÇA
========================================================= */

export type AcaoSeguranca =
  | "ACESSO_NEGADO"
  | "ACESSO_ADMIN_NEGADO"
  | "TOKEN_INVALIDO"
  | "TOKEN_EXPIRADO"
  | "PERMISSAO_CONCEDIDA"
  | "PERMISSAO_REVOGADA"
  | "TENTATIVA_ELEVACAO_PRIVILEGIO"
  | "LIMITE_REQUISICOES_EXCEDIDO"
  | "ATIVIDADE_SUSPEITA"
  | "CONTA_BLOQUEADA"
  | "CONTA_DESBLOQUEADA";

/* =========================================================
   EVENTOS DE CLIENTES
========================================================= */

export type AcaoCliente =
  | "CLIENTE_CADASTRADO"
  | "CLIENTE_ATUALIZADO"
  | "CLIENTE_DESATIVADO"
  | "CLIENTE_EXCLUIDO"
  | "ENDERECO_CADASTRADO"
  | "ENDERECO_ATUALIZADO"
  | "ENDERECO_EXCLUIDO"
  | "CONSENTIMENTO_ATUALIZADO"
  | "EXCLUSAO_DADOS_SOLICITADA"
  | "EXPORTACAO_DADOS_SOLICITADA";

/* =========================================================
   EVENTOS ADMINISTRATIVOS
========================================================= */

export type AcaoAdministrador =
  | "ADMIN_CADASTRADO"
  | "ADMIN_ATUALIZADO"
  | "ADMIN_DESATIVADO"
  | "ADMIN_REMOVIDO"
  | "ADMIN_PERMISSAO_ALTERADA";

/* =========================================================
   EVENTOS DE PRODUTOS
========================================================= */

export type AcaoProduto =
  | "PRODUTO_CADASTRADO"
  | "PRODUTO_ATUALIZADO"
  | "PRODUTO_EXCLUIDO"
  | "PRODUTO_PUBLICADO"
  | "PRODUTO_DESPUBLICADO"
  | "PRODUTO_PRECO_ALTERADO"
  | "PRODUTO_CUSTO_ALTERADO"
  | "PRODUTO_IMAGEM_ADICIONADA"
  | "PRODUTO_IMAGEM_REMOVIDA"
  | "PRODUTO_FORNECEDOR_ALTERADO";

/* =========================================================
   EVENTOS DE ESTOQUE
========================================================= */

export type AcaoEstoque =
  | "ESTOQUE_ENTRADA"
  | "ESTOQUE_SAIDA"
  | "ESTOQUE_AJUSTADO"
  | "ESTOQUE_RESERVADO"
  | "ESTOQUE_LIBERADO"
  | "ESTOQUE_INSUFICIENTE";

/* =========================================================
   EVENTOS DE PEDIDOS
========================================================= */

export type AcaoPedido =
  | "PEDIDO_CRIADO"
  | "PEDIDO_CONFIRMADO"
  | "PEDIDO_ATUALIZADO"
  | "PEDIDO_CANCELADO"
  | "PEDIDO_ENVIADO"
  | "PEDIDO_ENTREGUE"
  | "PEDIDO_DEVOLVIDO"
  | "PEDIDO_STATUS_ALTERADO";

/* =========================================================
   EVENTOS FINANCEIROS
========================================================= */

export type AcaoPagamento =
  | "PAGAMENTO_INICIADO"
  | "PAGAMENTO_PENDENTE"
  | "PAGAMENTO_APROVADO"
  | "PAGAMENTO_RECUSADO"
  | "PAGAMENTO_CANCELADO"
  | "PAGAMENTO_ESTORNADO"
  | "REEMBOLSO_SOLICITADO"
  | "REEMBOLSO_REALIZADO"
  | "CHARGEBACK_RECEBIDO"
  | "WEBHOOK_PAGAMENTO_INVALIDO";

/* =========================================================
   EVENTOS ANALÍTICOS
========================================================= */

export type AcaoAnalitica =
  | "PAGINA_VISUALIZADA"
  | "PRODUTO_VISUALIZADO"
  | "PRODUTO_PESQUISADO"
  | "CARRINHO_ADICIONADO"
  | "CARRINHO_REMOVIDO"
  | "CHECKOUT_INICIADO"
  | "CHECKOUT_ABANDONADO"
  | "COMPRA_CONCLUIDA";

/* =========================================================
   EVENTOS DE SISTEMA
========================================================= */

export type AcaoSistema =
  | "ERRO_APLICACAO"
  | "ERRO_BACKEND"
  | "ERRO_FIRESTORE"
  | "ERRO_INTEGRACAO"
  | "SERVICO_INDISPONIVEL"
  | "CONFIGURACAO_ALTERADA"
  | "BACKUP_REALIZADO"
  | "BACKUP_FALHA"
  | "TAREFA_AGENDADA_EXECUTADA";

/* =========================================================
   EVENTOS DE AUDITORIA
========================================================= */

export type AcaoAuditoriaInterna =
  | "LOG_CONSULTADO"
  | "LOG_EXPORTADO"
  | "RELATORIO_GERADO"
  | "TENTATIVA_ALTERACAO_LOG"
  | "RETENCAO_LOG_EXECUTADA";

/* =========================================================
   UNIÃO DE TODOS OS EVENTOS
========================================================= */

export type AcaoAuditoria =
  | AcaoAutenticacao
  | AcaoSeguranca
  | AcaoCliente
  | AcaoAdministrador
  | AcaoProduto
  | AcaoEstoque
  | AcaoPedido
  | AcaoPagamento
  | AcaoAnalitica
  | AcaoSistema
  | AcaoAuditoriaInterna;

/* =========================================================
   VALORES SERIALIZÁVEIS

   Não utilizar senhas, tokens, credenciais ou dados
   financeiros sensíveis nestas estruturas.
========================================================= */

export type ValorAuditoria =
  | string
  | number
  | boolean
  | null
  | ValorAuditoria[]
  | { [chave: string]: ValorAuditoria };

export type DadosAuditoria = Record<
  string,
  ValorAuditoria
>;

/* =========================================================
   RESPONSÁVEL PELO EVENTO
========================================================= */

export type AtorAuditoria = {
  usuarioId: string | null;
  perfil: PerfilAuditoria;
};

/* =========================================================
   RECURSO AFETADO
========================================================= */

export type EntidadeAuditoria = {
  tipo: string;
  id: string;
};

/* =========================================================
   ALTERAÇÕES REALIZADAS
========================================================= */

export type AlteracoesAuditoria = {
  camposAlterados: string[];

  dadosAnteriores?: DadosAuditoria;

  dadosNovos?: DadosAuditoria;
};

/* =========================================================
   CONTEXTO DA OPERAÇÃO
========================================================= */

export type ContextoAuditoria = {
  requestId: string;

  correlationId?: string;

  idempotencyKey?: string;

  ip?: string;

  userAgent?: string;

  ambiente:
    | "desenvolvimento"
    | "homologacao"
    | "producao";

  versaoAplicacao?: string;
};

/* =========================================================
   INFORMAÇÕES DE ERRO
========================================================= */

export type ErroAuditoria = {
  codigo: string;

  mensagem: string;
};

/* =========================================================
   ESTRUTURA BASE DO EVENTO

   Os campos de identidade, origem e contexto devem
   ser determinados ou validados pelo backend.
========================================================= */

export type NovoEventoAuditoria = {
  versaoSchema: number;

  categoria: CategoriaLog;

  modulo: ModuloAuditoria;

  acao: AcaoAuditoria;

  descricao: string;

  ator: AtorAuditoria;

  entidade?: EntidadeAuditoria;

  alteracoes?: AlteracoesAuditoria;

  status: StatusLog;

  severidade: SeveridadeLog;

  origem: OrigemEvento;

  contexto: ContextoAuditoria;

  metadados?: DadosAuditoria;

  erro?: ErroAuditoria;
};

/* =========================================================
   EVENTO PERSISTIDO

   TData permite utilizar o Timestamp do Firebase
   ou outra representação definida pelo backend.
========================================================= */

export type EventoAuditoria<TData = unknown> =
  NovoEventoAuditoria & {
    id: string;

    criadoEm: TData;

    expiraEm?: TData;
  };

/* =========================================================
   FILTROS PARA CONSULTA ADMINISTRATIVA
========================================================= */

export type FiltrosAuditoria = {
  categoria?: CategoriaLog;

  modulo?: ModuloAuditoria;

  acao?: AcaoAuditoria;

  usuarioId?: string;

  entidadeId?: string;

  perfil?: PerfilAuditoria;

  status?: StatusLog;

  severidade?: SeveridadeLog;

  requestId?: string;

  correlationId?: string;

  dataInicial?: Date;

  dataFinal?: Date;

  limite?: number;

  cursor?: string;
};

/* =========================================================
   COLEÇÕES DO FIRESTORE
========================================================= */

export const COLECOES_AUDITORIA = {
  auditoria: "logsAuditoria",
  seguranca: "logsSeguranca",
  operacional: "logsOperacionais",
  analitico: "eventosAnaliticos",
} as const satisfies Record<CategoriaLog, string>;
