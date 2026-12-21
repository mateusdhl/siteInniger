
import type { DecodedIdToken } from "firebase-admin/auth";

import type {
  ContextoAuditoria,
} from "./auditoria";

/* =========================================================
   INNIGER - TIPOS DE AUTENTICAÇÃO E AUTORIZAÇÃO
========================================================= */

/* =========================================================
   PERFIS DE ACESSO
========================================================= */

export type PerfilAcesso =
  | "cliente"
  | "administrador";

/* =========================================================
   PERMISSÕES ADMINISTRATIVAS

   Catálogo central de permissões do backend.
========================================================= */

export const PERMISSOES = Object.freeze({

  /* =======================================================
     DASHBOARD
  ======================================================= */

  DASHBOARD_VISUALIZAR:
    "dashboard:visualizar",

  /* =======================================================
     PRODUTOS
  ======================================================= */

  PRODUTOS_VISUALIZAR:
    "produtos:visualizar",

  PRODUTOS_CRIAR:
    "produtos:criar",

  PRODUTOS_EDITAR:
    "produtos:editar",

  PRODUTOS_EXCLUIR:
    "produtos:excluir",

  PRODUTOS_PUBLICAR:
    "produtos:publicar",

  PRODUTOS_DESPUBLICAR:
    "produtos:despublicar",

  PRODUTOS_IMPORTAR:
    "produtos:importar",

  PRODUTOS_REVISAR:
    "produtos:revisar",

  PRODUTOS_ARQUIVAR:
    "produtos:arquivar",

  PRODUTOS_RESTAURAR:
    "produtos:restaurar",

  /* =======================================================
     CATEGORIAS
  ======================================================= */

  CATEGORIAS_VISUALIZAR:
    "categorias:visualizar",

  CATEGORIAS_GERENCIAR:
    "categorias:gerenciar",

  /* =======================================================
     FORNECEDORES
  ======================================================= */

  FORNECEDORES_VISUALIZAR:
    "fornecedores:visualizar",

  FORNECEDORES_CRIAR:
    "fornecedores:criar",

  FORNECEDORES_EDITAR:
    "fornecedores:editar",

  FORNECEDORES_GERENCIAR:
    "fornecedores:gerenciar",

  FORNECEDORES_VINCULAR:
    "fornecedores:vincular",

  FORNECEDORES_CONFIGURAR_INTEGRACAO:
    "fornecedores:configurar_integracao",

  FORNECEDORES_SINCRONIZAR:
    "fornecedores:sincronizar",

  /* =======================================================
     IMPORTAÇÕES
  ======================================================= */

  IMPORTACOES_VISUALIZAR:
    "importacoes:visualizar",

  /* =======================================================
     PRECIFICAÇÃO
  ======================================================= */

  PRECIFICACAO_VISUALIZAR:
    "precificacao:visualizar",

  PRECIFICACAO_EDITAR:
    "precificacao:editar",

  /* =======================================================
     ESTOQUE
  ======================================================= */

  ESTOQUE_VISUALIZAR:
    "estoque:visualizar",

  ESTOQUE_AJUSTAR:
    "estoque:ajustar",

  ESTOQUE_MOVIMENTACOES:
    "estoque:movimentacoes",

  /* =======================================================
     MÍDIAS
  ======================================================= */

  MIDIAS_VISUALIZAR:
    "midias:visualizar",

  MIDIAS_ENVIAR:
    "midias:enviar",

  MIDIAS_EDITAR:
    "midias:editar",

  MIDIAS_EXCLUIR:
    "midias:excluir",

  /* =======================================================
     CLIENTES
  ======================================================= */

  CLIENTES_VISUALIZAR:
    "clientes:visualizar",

  CLIENTES_GERENCIAR:
    "clientes:gerenciar",

  /* =======================================================
     PEDIDOS
  ======================================================= */

  PEDIDOS_VISUALIZAR:
    "pedidos:visualizar",

  PEDIDOS_GERENCIAR:
    "pedidos:gerenciar",

  PEDIDOS_CANCELAR:
    "pedidos:cancelar",

  /* =======================================================
     PAGAMENTOS
  ======================================================= */

  PAGAMENTOS_VISUALIZAR:
    "pagamentos:visualizar",

  PAGAMENTOS_ESTORNAR:
    "pagamentos:estornar",

  /* MARKETING, ATENDIMENTO, FINANCEIRO E AVALIAÇÕES */

  MARKETING_VISUALIZAR: "marketing:visualizar",
  MARKETING_GERENCIAR: "marketing:gerenciar",
  ATENDIMENTO_VISUALIZAR: "atendimento:visualizar",
  ATENDIMENTO_RESPONDER: "atendimento:responder",
  FINANCEIRO_VISUALIZAR: "financeiro:visualizar",
  FINANCEIRO_EXPORTAR: "financeiro:exportar",
  AVALIACOES_MODERAR: "avaliacoes:moderar",


  /* =======================================================
     ADMINISTRADORES
  ======================================================= */

  ADMINISTRADORES_VISUALIZAR:
    "administradores:visualizar",

  ADMINISTRADORES_CRIAR:
    "administradores:criar",

  ADMINISTRADORES_EDITAR:
    "administradores:editar",

  ADMINISTRADORES_BLOQUEAR:
    "administradores:bloquear",

  ADMINISTRADORES_PERMISSOES:
    "administradores:permissoes",

  /* =======================================================
     AUDITORIA
  ======================================================= */

  AUDITORIA_VISUALIZAR:
    "auditoria:visualizar",

  AUDITORIA_EXPORTAR:
    "auditoria:exportar",

  /* =======================================================
     SEGURANÇA
  ======================================================= */

  SEGURANCA_VISUALIZAR:
    "seguranca:visualizar",

  SEGURANCA_GERENCIAR:
    "seguranca:gerenciar",

  /* =======================================================
     INDICADORES
  ======================================================= */

  INDICADORES_VISUALIZAR:
    "indicadores:visualizar",

  /* =======================================================
     CONFIGURAÇÕES
  ======================================================= */

  CONFIGURACOES_VISUALIZAR:
    "configuracoes:visualizar",

  CONFIGURACOES_EDITAR:
    "configuracoes:editar",

} as const);

/* =========================================================
   TIPO DE PERMISSÃO
========================================================= */

export type Permissao =
  (typeof PERMISSOES)[keyof typeof PERMISSOES];

/* =========================================================
   CARGOS ADMINISTRATIVOS
========================================================= */

export type CargoAdministrativo =
  | "super_admin"
  | "administrador"
  | "gerente"
  | "operador"
  | "financeiro"
  | "auditor"
  | "suporte";

/* =========================================================
   STATUS DA CONTA
========================================================= */

export type StatusConta =
  | "ativo"
  | "inativo"
  | "bloqueado"
  | "pendente";

/* =========================================================
   CUSTOM CLAIMS
========================================================= */

export interface ClaimsInniger {
  admin?: boolean;
  cargo?: CargoAdministrativo;
  versaoPermissoes?: number;
}

/* =========================================================
   TOKEN DECODIFICADO
========================================================= */

export type TokenInniger =
  DecodedIdToken & ClaimsInniger;

/* =========================================================
   USUÁRIO AUTENTICADO
========================================================= */

export interface UsuarioAutenticado {
  uid: string;
  perfil: PerfilAcesso;
  emailVerificado: boolean;
  autenticadoEm: number;
}

/* =========================================================
   CLIENTE AUTENTICADO
========================================================= */

export interface ClienteAutenticado
  extends UsuarioAutenticado {
  perfil: "cliente";
}

/* =========================================================
   ADMINISTRADOR AUTENTICADO
========================================================= */

export interface AdministradorAutenticado
  extends UsuarioAutenticado {
  perfil: "administrador";
  cargo: CargoAdministrativo;
  permissoes: readonly Permissao[];
  versaoPermissoes: number;
}

/* =========================================================
   IDENTIDADE AUTENTICADA
========================================================= */

export type IdentidadeAutenticada =
  | ClienteAutenticado
  | AdministradorAutenticado;

/* =========================================================
   REGISTRO ADMINISTRATIVO NO FIRESTORE
========================================================= */

export interface RegistroAdministrador {
  uid: string;
  cargo: CargoAdministrativo;
  status: StatusConta;
  permissoes: Permissao[];
  versaoPermissoes: number;
}

/* =========================================================
   CONTEXTO DE AUTENTICAÇÃO
========================================================= */

export interface ContextoAutenticacao {
  usuario: IdentidadeAutenticada;
  auditoria: ContextoAuditoria;
  appCheckValidado: boolean;
}

/* =========================================================
   CÓDIGOS DE ERROS DE AUTENTICAÇÃO
========================================================= */

export type CodigoErroAutenticacao =
  | "TOKEN_AUSENTE"
  | "TOKEN_INVALIDO"
  | "TOKEN_EXPIRADO"
  | "TOKEN_REVOGADO"
  | "USUARIO_NAO_ENCONTRADO"
  | "USUARIO_DESABILITADO"
  | "EMAIL_NAO_VERIFICADO"
  | "ADMIN_NAO_AUTORIZADO"
  | "ADMIN_NAO_ENCONTRADO"
  | "CONTA_INATIVA"
  | "CONTA_BLOQUEADA"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"
  | "APP_CHECK_AUSENTE"
  | "APP_CHECK_INVALIDO"
  | "AUTENTICACAO_RECENTE_NECESSARIA"
  | "ERRO_INTERNO";

/* =========================================================
   RESULTADO DA AUTENTICAÇÃO
========================================================= */

export type ResultadoAutenticacao =
  | {
      sucesso: true;
      contexto: ContextoAutenticacao;
    }
  | {
      sucesso: false;
      codigo: CodigoErroAutenticacao;
      mensagem: string;
    };
