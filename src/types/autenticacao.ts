
/* =========================================================
   INNIGER - TIPAGENS DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   PERFIS DE ACESSO
========================================================= */

export type PerfilAcesso =
  | "cliente"
  | "administrador";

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
   PERMISSÕES ADMINISTRATIVAS

   Este catálogo deve permanecer sincronizado com:

   functions/src/types/autenticacao.ts

   As permissões do frontend são utilizadas exclusivamente
   para controle da interface e proteção visual das rotas.

   A autorização definitiva é realizada pelo backend.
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

  PRODUTOS_IMPORTAR:
    "produtos:importar",

  PRODUTOS_REVISAR:
    "produtos:revisar",

  PRODUTOS_PUBLICAR:
    "produtos:publicar",

  PRODUTOS_DESPUBLICAR:
    "produtos:despublicar",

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

  FORNECEDORES_SINCRONIZAR:
    "fornecedores:sincronizar",

  FORNECEDORES_CONFIGURAR_INTEGRACAO:
    "fornecedores:configurar_integracao",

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
   CATÁLOGO DE PERMISSÕES RECONHECIDAS

   Esta lista não representa permissões concedidas
   ao usuário autenticado.
========================================================= */

export const TODAS_PERMISSOES:
  readonly Permissao[] = Object.freeze(
    Object.values(PERMISSOES),
  );

/* =========================================================
   CUSTOM CLAIMS

   As claims não substituem a validação administrativa
   realizada pelo backend.
========================================================= */

export interface ClaimsInniger {
  admin?: boolean;

  cargo?: CargoAdministrativo;

  versaoPermissoes?: number;
}

/* =========================================================
   IDENTIDADE BASE
========================================================= */

export interface UsuarioBase {
  readonly uid: string;

  readonly nome: string | null;

  readonly email: string | null;

  readonly emailVerificado: boolean;

  readonly autenticadoEm: number;
}

/* =========================================================
   CLIENTE AUTENTICADO
========================================================= */

export interface ClienteAutenticado
  extends UsuarioBase {

  readonly perfil: "cliente";
}

/* =========================================================
   ADMINISTRADOR AUTENTICADO
========================================================= */

export interface AdministradorAutenticado
  extends UsuarioBase {

  readonly perfil: "administrador";

  readonly cargo: CargoAdministrativo;

  readonly status: "ativo";

  readonly permissoes: readonly Permissao[];

  readonly versaoPermissoes: number;

  readonly validadoPeloBackendEm: number;
}

/* =========================================================
   IDENTIDADE AUTENTICADA
========================================================= */

export type UsuarioAutenticado =
  | ClienteAutenticado
  | AdministradorAutenticado;

/* =========================================================
   IDENTIDADE RETORNADA PELO BACKEND
========================================================= */

export interface IdentidadeClienteBackend {
  readonly uid: string;

  readonly perfil: "cliente";

  readonly emailVerificado: boolean;

  readonly autenticadoEm: number;
}

export interface IdentidadeAdministradorBackend {
  readonly uid: string;

  readonly perfil: "administrador";

  readonly emailVerificado: boolean;

  readonly autenticadoEm: number;

  readonly cargo: CargoAdministrativo;

  readonly permissoes: readonly Permissao[];

  readonly versaoPermissoes: number;
}

export type IdentidadeBackend =
  | IdentidadeClienteBackend
  | IdentidadeAdministradorBackend;

/* =========================================================
   FORMULÁRIO DE LOGIN DO CLIENTE
========================================================= */

export interface DadosLoginCliente {
  email: string;

  senha: string;

  lembrarSessao: boolean;
}

/* =========================================================
   FORMULÁRIO DE LOGIN ADMINISTRATIVO
========================================================= */

export interface DadosLoginAdministrador {
  email: string;

  senha: string;
}

/* =========================================================
   FORMULÁRIO DE CADASTRO
========================================================= */

export interface DadosCadastroCliente {
  nome: string;

  email: string;

  senha: string;

  confirmarSenha: string;

  aceitarTermos: boolean;
}

/* =========================================================
   FORMULÁRIO DE RECUPERAÇÃO DE SENHA
========================================================= */

export interface DadosRecuperacaoSenha {
  email: string;
}

/* =========================================================
   FORMULÁRIO DE ALTERAÇÃO DE SENHA
========================================================= */

export interface DadosAlteracaoSenha {
  senhaAtual: string;

  novaSenha: string;

  confirmarNovaSenha: string;
}

/* =========================================================
   ESTADOS DA AUTENTICAÇÃO
========================================================= */

export type StatusAutenticacao =
  | "inicializando"
  | "nao_autenticado"
  | "validando"
  | "email_pendente"
  | "mfa_pendente"
  | "autenticado"
  | "acesso_negado"
  | "erro";

/* =========================================================
   ESTADO GLOBAL DA AUTENTICAÇÃO
========================================================= */

export type EstadoAutenticacao =
  | {
      status:
        | "inicializando"
        | "nao_autenticado"
        | "validando"
        | "mfa_pendente";

      usuario: null;

      erro: null;
    }
  | {
      status: "email_pendente";

      usuario: ClienteAutenticado;

      erro: null;
    }
  | {
      status: "autenticado";

      usuario: UsuarioAutenticado;

      erro: null;
    }
  | {
      status: "acesso_negado" | "erro";

      usuario: null;

      erro: ErroAutenticacao;
    };

/* =========================================================
   CÓDIGOS DE ERROS DE AUTENTICAÇÃO
========================================================= */

export type CodigoErroAutenticacao =

  // Validação
  | "DADOS_INVALIDOS"
  | "EMAIL_INVALIDO"
  | "SENHA_INVALIDA"
  | "SENHA_FRACA"
  | "SENHAS_DIFERENTES"
  | "TERMOS_NAO_ACEITOS"

  // Autenticação
  | "CREDENCIAIS_INVALIDAS"
  | "EMAIL_JA_CADASTRADO"
  | "USUARIO_NAO_ENCONTRADO"
  | "USUARIO_DESABILITADO"
  | "EMAIL_NAO_VERIFICADO"
  | "AUTENTICACAO_RECENTE_NECESSARIA"
  | "SESSAO_EXPIRADA"

  // Tokens
  | "TOKEN_AUSENTE"
  | "TOKEN_INVALIDO"
  | "TOKEN_EXPIRADO"
  | "TOKEN_REVOGADO"

  // Autorização
  | "ACESSO_NEGADO"
  | "ADMIN_NAO_AUTORIZADO"
  | "ADMIN_NAO_ENCONTRADO"
  | "CONTA_INATIVA"
  | "CONTA_BLOQUEADA"
  | "PERMISSAO_INSUFICIENTE"
  | "PERMISSOES_DESATUALIZADAS"

  // Autenticação multifator
  | "MFA_NECESSARIO"
  | "MFA_INVALIDO"
  | "MFA_EXPIRADO"

  // Segurança
  | "APP_CHECK_AUSENTE"
  | "APP_CHECK_INVALIDO"
  | "LIMITE_REQUISICOES_EXCEDIDO"

  // Comunicação
  | "ERRO_REDE"
  | "TIMEOUT"
  | "SERVICO_INDISPONIVEL"
  | "ERRO_INTERNO"
  | "ERRO_DESCONHECIDO";

/* =========================================================
   ESTRUTURA DE ERRO
========================================================= */

export interface ErroAutenticacao {
  readonly codigo: CodigoErroAutenticacao;

  readonly mensagem: string;

  readonly campo?: string;

  readonly requestId?: string;
}

/* =========================================================
   RESULTADO PADRONIZADO DOS SERVIÇOS
========================================================= */

export type ResultadoAutenticacao<T> =
  | {
      sucesso: true;

      dados: T;
    }
  | {
      sucesso: false;

      erro: ErroAutenticacao;
    };

/* =========================================================
   RESULTADO DO LOGIN
========================================================= */

export type ResultadoLogin =
  ResultadoAutenticacao<UsuarioAutenticado>;

/* =========================================================
   RESULTADO DO CADASTRO
========================================================= */

export interface CadastroClienteConcluido {
  readonly usuario: ClienteAutenticado;

  readonly verificacaoEmailEnviada: boolean;
}

export type ResultadoCadastro =
  ResultadoAutenticacao<CadastroClienteConcluido>;

/* =========================================================
   RESULTADO DE OPERAÇÕES SEM RETORNO
========================================================= */

export type ResultadoOperacaoAuth =
  ResultadoAutenticacao<null>;

/* =========================================================
   VALIDAÇÃO DOS FORMULÁRIOS
========================================================= */

export type ErrosFormulario<T> = Partial<
  Record<keyof T, string>
>;

export type ResultadoValidacaoAuth<T> =
  | {
      valido: true;

      dados: T;
    }
  | {
      valido: false;

      erros: ErrosFormulario<T>;
    };

/* =========================================================
   CONFIGURAÇÕES DE PROTEÇÃO DE ROTAS
========================================================= */

export interface OpcoesRotaProtegida {
  readonly perfil: PerfilAcesso;

  readonly exigirEmailVerificado?: boolean;

  readonly permissoes?: readonly Permissao[];
}

/* =========================================================
   METADADOS DA RESPOSTA DO BACKEND
========================================================= */

export interface MetadadosRespostaAuth {
  readonly requestId: string;

  readonly timestamp: string;

  readonly versaoApi: string;
}

/* =========================================================
   RESPOSTA DA API DE AUTENTICAÇÃO
========================================================= */

export type RespostaApiAuth<T> =
  | {
      sucesso: true;

      mensagem: string;

      dados: T;

      metadados: MetadadosRespostaAuth;
    }
  | {
      sucesso: false;

      erro: {
        codigo: CodigoErroAutenticacao;

        mensagem: string;
      };

      metadados: MetadadosRespostaAuth;
    };
