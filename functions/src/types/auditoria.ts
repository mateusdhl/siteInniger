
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
   COLEÇÕES DO FIRESTORE
========================================================= */

export const COLECOES_AUDITORIA = {
  auditoria: "logsAuditoria",
  seguranca: "logsSeguranca",
  operacional: "logsOperacionais",
  analitico: "eventosAnaliticos",
} as const;

/* =========================================================
   PERFIS
========================================================= */

export type PerfilAuditoria =
  | "administrador"
  | "cliente"
  | "sistema"
  | "anonimo"
  | "integracao";

/* =========================================================
   SEVERIDADE
========================================================= */

export type SeveridadeLog =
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
  | "negado"
  | "pendente";

/* =========================================================
   MÓDULOS
========================================================= */

export type ModuloAuditoria =
  | "autenticacao"
  | "autorizacao"
  | "seguranca"
  | "clientes"
  | "administradores"
  | "produtos"
  | "categorias"
  | "estoque"
  | "pedidos"
  | "pagamentos"
  | "entregas"
  | "integracoes"
  | "analitico"
  | "auditoria"
  | "sistema";

/* =========================================================
   ORIGEM
========================================================= */

export type OrigemEvento =
  | "frontend"
  | "backend"
  | "webhook"
  | "agendador"
  | "integracao";

/* =========================================================
   AÇÕES DE AUDITORIA
========================================================= */

export type AcaoAuditoria =
  // Autenticação
  | "LOGIN_SUCESSO"
  | "LOGIN_FALHA"
  | "LOGOUT"
  | "SENHA_ALTERADA"
  | "SENHA_RECUPERACAO_SOLICITADA"
  | "EMAIL_VERIFICADO"
  | "TOKEN_REVOGADO"

  // Segurança
  | "ACESSO_NEGADO"
  | "TOKEN_INVALIDO"
  | "PERMISSAO_INSUFICIENTE"
  | "APP_CHECK_INVALIDO"
  | "LIMITE_REQUISICOES_EXCEDIDO"
  | "ATIVIDADE_SUSPEITA"

  // Clientes
  | "CLIENTE_CRIADO"
  | "CLIENTE_ATUALIZADO"
  | "CLIENTE_BLOQUEADO"
  | "CLIENTE_DESBLOQUEADO"
  | "CLIENTE_EXCLUIDO"

  // Administradores
  | "ADMIN_CRIADO"
  | "ADMIN_ATUALIZADO"
  | "ADMIN_BLOQUEADO"
  | "ADMIN_DESBLOQUEADO"
  | "ADMIN_PERMISSAO_ALTERADA"
  | "ADMIN_EXCLUIDO"

  // Migrações administrativas
  | "MIGRACAO_PERMISSOES_INICIADA"
  | "MIGRACAO_PERMISSOES_CONCLUIDA"
  | "MIGRACAO_PERMISSOES_FALHOU"

  // Produtos
  | "PRODUTO_CRIADO"
  | "PRODUTO_ATUALIZADO"
  | "PRODUTO_EXCLUIDO"
  | "PRODUTO_PUBLICADO"
  | "PRODUTO_DESPUBLICADO"
  | "PRODUTO_PRECO_ALTERADO"

  // Categorias
  | "CATEGORIA_CRIADA"
  | "CATEGORIA_ATUALIZADA"
  | "CATEGORIA_EXCLUIDA"

  // Estoque
  | "ESTOQUE_ENTRADA"
  | "ESTOQUE_SAIDA"
  | "ESTOQUE_AJUSTADO"
  | "ESTOQUE_INSUFICIENTE"

  // Pedidos
  | "PEDIDO_CRIADO"
  | "PEDIDO_ATUALIZADO"
  | "PEDIDO_CANCELADO"
  | "PEDIDO_ENVIADO"
  | "PEDIDO_ENTREGUE"

  // Pagamentos
  | "PAGAMENTO_INICIADO"
  | "PAGAMENTO_APROVADO"
  | "PAGAMENTO_RECUSADO"
  | "PAGAMENTO_CANCELADO"
  | "PAGAMENTO_ESTORNADO"
  | "WEBHOOK_RECEBIDO"
  | "WEBHOOK_INVALIDO"

  // Auditoria
  | "LOG_CONSULTADO"
  | "LOG_EXPORTADO"

  // Indicadores
  | "INDICADOR_ATUALIZADO"
  | "VENDA_REGISTRADA"

  // Sistema
  | "OPERACAO_CONCLUIDA"
  | "ERRO_INTERNO"
  | "INTEGRACAO_FALHA"
  | "CONFIGURACAO_ALTERADA";

/* =========================================================
   VALORES PERMITIDOS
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
   ATOR RESPONSÁVEL
========================================================= */

export interface AtorAuditoria {
  uid: string | null;
  perfil: PerfilAuditoria;
}

/* =========================================================
   ENTIDADE AFETADA
========================================================= */

export interface EntidadeAuditoria {
  tipo: string;
  id: string;
}

/* =========================================================
   ALTERAÇÕES REALIZADAS
========================================================= */

export interface AlteracoesAuditoria {
  camposAlterados: string[];
  antes?: DadosAuditoria;
  depois?: DadosAuditoria;
}

/* =========================================================
   CONTEXTO DA OPERAÇÃO
========================================================= */

export interface ContextoAuditoria {
  requestId: string;
  correlationId?: string;
  idempotencyKey?: string;

  ambiente:
    | "desenvolvimento"
    | "teste"
    | "producao";

  versaoAplicacao?: string;
}

/* =========================================================
   INFORMAÇÕES DE ERRO
========================================================= */

export interface ErroAuditoria {
  codigo: string;
  mensagem: string;
}

/* =========================================================
   NOVO EVENTO DE AUDITORIA
========================================================= */

export interface NovoEventoAuditoria {
  categoria: CategoriaLog;
  modulo: ModuloAuditoria;
  acao: AcaoAuditoria;

  severidade: SeveridadeLog;
  status: StatusLog;
  origem: OrigemEvento;

  descricao: string;

  ator: AtorAuditoria;
  contexto: ContextoAuditoria;

  entidade?: EntidadeAuditoria;
  alteracoes?: AlteracoesAuditoria;
  metadados?: DadosAuditoria;
  erro?: ErroAuditoria;
}

/* =========================================================
   EVENTO PERSISTIDO
========================================================= */

export interface EventoAuditoria<TData>
  extends NovoEventoAuditoria {
  id: string;
  versaoSchema: number;
  criadoEm: TData;
}

