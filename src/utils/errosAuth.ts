import { FirebaseError } from "firebase/app";

import type {
  CodigoErroAutenticacao,
  ErroAutenticacao,
  ResultadoAutenticacao,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - TRATAMENTO DE ERROS DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   CONTEXTO DA OPERAÇÃO
========================================================= */

export type OperacaoAuth =
  | "login_cliente"
  | "login_administrador"
  | "cadastro"
  | "recuperacao_senha"
  | "alteracao_senha"
  | "verificacao_email"
  | "validacao_sessao"
  | "logout";

/* =========================================================
   MENSAGENS PADRONIZADAS
========================================================= */

const MENSAGENS_AUTH: Readonly<
  Record<CodigoErroAutenticacao, string>
> = Object.freeze({
  // Validação
  DADOS_INVALIDOS:
    "Verifique os dados informados e tente novamente.",

  EMAIL_INVALIDO:
    "Informe um endereço de e-mail válido.",

  SENHA_INVALIDA:
    "Verifique a senha informada.",

  SENHA_FRACA:
    "A senha não atende aos requisitos de segurança.",

  SENHAS_DIFERENTES:
    "As senhas informadas não coincidem.",

  TERMOS_NAO_ACEITOS:
    "Você precisa aceitar os termos de uso.",

  // Autenticação
  CREDENCIAIS_INVALIDAS:
    "E-mail ou senha incorretos. Tente novamente.",

  EMAIL_JA_CADASTRADO:
    "Não foi possível concluir o cadastro. Verifique os dados ou utilize a recuperação de senha.",

  USUARIO_NAO_ENCONTRADO:
    "Não foi possível autenticar com os dados informados.",

  USUARIO_DESABILITADO:
    "Não foi possível acessar sua conta. Entre em contato com o suporte.",

  EMAIL_NAO_VERIFICADO:
    "Verifique seu e-mail antes de continuar.",

  AUTENTICACAO_RECENTE_NECESSARIA:
    "Por segurança, confirme sua identidade novamente.",

  SESSAO_EXPIRADA:
    "Sua sessão expirou. Entre novamente para continuar.",

  // Tokens
  TOKEN_AUSENTE:
    "Entre na sua conta para continuar.",

  TOKEN_INVALIDO:
    "Não foi possível validar sua sessão. Entre novamente.",

  TOKEN_EXPIRADO:
    "Sua sessão expirou. Entre novamente.",

  TOKEN_REVOGADO:
    "Sua sessão foi encerrada. Entre novamente.",

  // Autorização
  ACESSO_NEGADO:
    "Você não possui autorização para acessar este recurso.",

  ADMIN_NAO_AUTORIZADO:
    "Não foi possível autorizar o acesso administrativo.",

  ADMIN_NAO_ENCONTRADO:
    "Não foi possível autorizar o acesso administrativo.",

  CONTA_INATIVA:
    "Não foi possível autorizar o acesso à conta.",

  CONTA_BLOQUEADA:
    "Não foi possível autorizar o acesso à conta.",

  PERMISSAO_INSUFICIENTE:
    "Você não possui permissão para realizar esta operação.",

  PERMISSOES_DESATUALIZADAS:
    "Sua sessão precisa ser atualizada. Entre novamente.",

  // Autenticação multifator
  MFA_NECESSARIO:
    "Confirme sua identidade para continuar.",

  MFA_INVALIDO:
    "O código de verificação informado é inválido.",

  MFA_EXPIRADO:
    "O código de verificação expirou. Solicite um novo código.",

  // Segurança
  APP_CHECK_AUSENTE:
    "Não foi possível validar a segurança da aplicação. Atualize a página.",

  APP_CHECK_INVALIDO:
    "Não foi possível validar a segurança da aplicação. Atualize a página.",

  LIMITE_REQUISICOES_EXCEDIDO:
    "Muitas tentativas realizadas. Aguarde alguns instantes e tente novamente.",

  // Comunicação
  ERRO_REDE:
    "Não foi possível estabelecer uma conexão. Verifique sua internet.",

  TIMEOUT:
    "A solicitação demorou mais que o esperado. Tente novamente.",

  SERVICO_INDISPONIVEL:
    "O serviço está temporariamente indisponível. Tente novamente mais tarde.",

  ERRO_INTERNO:
    "Não foi possível concluir a operação. Tente novamente mais tarde.",

  ERRO_DESCONHECIDO:
    "Ocorreu um erro inesperado. Tente novamente.",
});

/* =========================================================
   MAPEAMENTO DOS ERROS DO FIREBASE
========================================================= */

const ERROS_FIREBASE: Readonly<
  Partial<Record<string, CodigoErroAutenticacao>>
> = Object.freeze({
  // Credenciais
  "auth/invalid-credential":
    "CREDENCIAIS_INVALIDAS",

  "auth/invalid-login-credentials":
    "CREDENCIAIS_INVALIDAS",

  "auth/wrong-password":
    "CREDENCIAIS_INVALIDAS",

  "auth/user-not-found":
    "USUARIO_NAO_ENCONTRADO",

  "auth/user-disabled":
    "USUARIO_DESABILITADO",

  // E-mail
  "auth/invalid-email":
    "EMAIL_INVALIDO",

  "auth/missing-email":
    "EMAIL_INVALIDO",

  "auth/email-already-in-use":
    "EMAIL_JA_CADASTRADO",

  "auth/account-exists-with-different-credential":
    "CREDENCIAIS_INVALIDAS",

  // Senha
  "auth/missing-password":
    "SENHA_INVALIDA",

  "auth/weak-password":
    "SENHA_FRACA",

  "auth/password-does-not-meet-requirements":
    "SENHA_FRACA",

  // Sessão
  "auth/requires-recent-login":
    "AUTENTICACAO_RECENTE_NECESSARIA",

  "auth/user-token-expired":
    "SESSAO_EXPIRADA",

  "auth/invalid-user-token":
    "TOKEN_INVALIDO",

  "auth/id-token-expired":
    "TOKEN_EXPIRADO",

  "auth/id-token-revoked":
    "TOKEN_REVOGADO",

  "auth/user-mismatch":
    "ACESSO_NEGADO",

  "auth/null-user":
    "SESSAO_EXPIRADA",

  // Limite de requisições
  "auth/too-many-requests":
    "LIMITE_REQUISICOES_EXCEDIDO",

  "auth/quota-exceeded":
    "SERVICO_INDISPONIVEL",

  // Verificação de e-mail e recuperação de senha
  "auth/expired-action-code":
    "SESSAO_EXPIRADA",

  "auth/invalid-action-code":
    "TOKEN_INVALIDO",

  "auth/invalid-continue-uri":
    "ERRO_INTERNO",

  "auth/unauthorized-continue-uri":
    "ERRO_INTERNO",

  "auth/missing-continue-uri":
    "ERRO_INTERNO",

  // Autenticação multifator
  "auth/multi-factor-auth-required":
    "MFA_NECESSARIO",

  "auth/invalid-verification-code":
    "MFA_INVALIDO",

  "auth/missing-verification-code":
    "MFA_INVALIDO",

  "auth/code-expired":
    "MFA_EXPIRADO",

  "auth/invalid-multi-factor-session":
    "MFA_EXPIRADO",

  "auth/missing-multi-factor-session":
    "MFA_EXPIRADO",

  // App Check
  "appCheck/recaptcha-error":
    "APP_CHECK_INVALIDO",

  "appCheck/fetch-status-error":
    "APP_CHECK_INVALIDO",

  "appCheck/fetch-network-error":
    "ERRO_REDE",

  "appCheck/throttled":
    "LIMITE_REQUISICOES_EXCEDIDO",

  "appCheck/use-before-activation":
    "APP_CHECK_AUSENTE",

  // Comunicação
  "auth/network-request-failed":
    "ERRO_REDE",

  "auth/timeout":
    "TIMEOUT",

  // Configuração
  "auth/invalid-api-key":
    "ERRO_INTERNO",

  "auth/app-not-authorized":
    "ERRO_INTERNO",

  "auth/operation-not-allowed":
    "SERVICO_INDISPONIVEL",

  "auth/internal-error":
    "ERRO_INTERNO",

  "auth/unauthorized-domain":
    "ERRO_INTERNO",

  "auth/invalid-app-credential":
    "APP_CHECK_INVALIDO",
});

/* =========================================================
   ERROS QUE PODEM REVELAR A EXISTÊNCIA DE CONTAS
========================================================= */

const ERROS_SENSIVEIS: ReadonlySet<
  CodigoErroAutenticacao
> = new Set([
  "CREDENCIAIS_INVALIDAS",
  "USUARIO_NAO_ENCONTRADO",
  "USUARIO_DESABILITADO",
  "EMAIL_JA_CADASTRADO",
  "ADMIN_NAO_AUTORIZADO",
  "ADMIN_NAO_ENCONTRADO",
  "CONTA_INATIVA",
  "CONTA_BLOQUEADA",
  "PERMISSAO_INSUFICIENTE",
  "ACESSO_NEGADO",
]);

/* =========================================================
   VALIDAÇÃO DO CÓDIGO DE ERRO
========================================================= */

export function codigoErroAuthValido(
  codigo: unknown,
): codigo is CodigoErroAutenticacao {
  return (
    typeof codigo === "string" &&
    Object.prototype.hasOwnProperty.call(
      MENSAGENS_AUTH,
      codigo,
    )
  );
}

/* =========================================================
   VALIDAÇÃO DO REQUEST ID
========================================================= */

function validarRequestId(
  requestId: unknown,
): string | undefined {
  if (typeof requestId !== "string") {
    return undefined;
  }

  if (
    !/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)
  ) {
    return undefined;
  }

  return requestId;
}

/* =========================================================
   PROTEÇÃO CONTRA ENUMERAÇÃO DE CONTAS
========================================================= */

function protegerCodigoErro(
  codigo: CodigoErroAutenticacao,
  operacao?: OperacaoAuth,
): CodigoErroAutenticacao {
  if (!ERROS_SENSIVEIS.has(codigo)) {
    return codigo;
  }

  switch (operacao) {
    case "login_cliente":
    case "login_administrador":
      return "CREDENCIAIS_INVALIDAS";

    case "cadastro":
      return "DADOS_INVALIDOS";

    case "recuperacao_senha":
      return "DADOS_INVALIDOS";

    default:
      return codigo;
  }
}

/* =========================================================
   OBTENÇÃO DA MENSAGEM PÚBLICA
========================================================= */

export function obterMensagemErroAuth(
  codigo: CodigoErroAutenticacao,
  operacao?: OperacaoAuth,
): string {
  const codigoProtegido = protegerCodigoErro(
    codigo,
    operacao,
  );

  if (
    operacao === "login_administrador" &&
    codigoProtegido === "CREDENCIAIS_INVALIDAS"
  ) {
    return "Não foi possível autorizar o acesso. Verifique suas credenciais.";
  }

  if (
    operacao === "cadastro" &&
    ERROS_SENSIVEIS.has(codigo)
  ) {
    return "Não foi possível concluir o cadastro. Verifique os dados ou utilize a recuperação de senha.";
  }

  if (
    operacao === "recuperacao_senha" &&
    ERROS_SENSIVEIS.has(codigo)
  ) {
    return "Não foi possível concluir a solicitação. Tente novamente.";
  }

  return MENSAGENS_AUTH[codigoProtegido];
}

/* =========================================================
   CRIAÇÃO DE ERRO PADRONIZADO
========================================================= */

export function criarErroAuth(
  codigo: CodigoErroAutenticacao,
  operacao?: OperacaoAuth,
  requestId?: string,
): ErroAutenticacao {
  const codigoProtegido = protegerCodigoErro(
    codigo,
    operacao,
  );

  const identificador = validarRequestId(requestId);

  return {
    codigo: codigoProtegido,

    mensagem: obterMensagemErroAuth(
      codigo,
      operacao,
    ),

    ...(identificador
      ? { requestId: identificador }
      : {}),
  };
}

/* =========================================================
   CLASSE DE ERRO DA AUTENTICAÇÃO
========================================================= */

export class AuthError extends Error {
  public readonly codigo: CodigoErroAutenticacao;

  public readonly requestId?: string;

  constructor(
    codigo: CodigoErroAutenticacao,
    requestId?: string,
  ) {
    super(obterMensagemErroAuth(codigo));

    this.name = "AuthError";

    this.codigo = codigo;

    const identificador = validarRequestId(
      requestId,
    );

    if (identificador) {
      this.requestId = identificador;
    }
  }
}

/* =========================================================
   TRATAMENTO DOS ERROS DO FIREBASE
========================================================= */

export function tratarErroFirebaseAuth(
  erro: FirebaseError,
  operacao?: OperacaoAuth,
): ErroAutenticacao {
  const codigo = Object.prototype.hasOwnProperty.call(
    ERROS_FIREBASE,
    erro.code,
  )
    ? ERROS_FIREBASE[erro.code]
    : undefined;

  return criarErroAuth(
    codigo ?? "ERRO_DESCONHECIDO",
    operacao,
  );
}

/* =========================================================
   TRATAMENTO DOS ERROS DO BACKEND
========================================================= */

export function tratarErroBackendAuth(
  codigo: unknown,
  operacao?: OperacaoAuth,
  requestId?: unknown,
): ErroAutenticacao {
  const codigoValidado = codigoErroAuthValido(
    codigo,
  )
    ? codigo
    : "ERRO_INTERNO";

  return criarErroAuth(
    codigoValidado,
    operacao,
    validarRequestId(requestId),
  );
}

/* =========================================================
   TRATAMENTO CENTRALIZADO
========================================================= */

export function tratarErroAuth(
  erro: unknown,
  operacao?: OperacaoAuth,
): ErroAutenticacao {
  // Erros internos padronizados
  if (erro instanceof AuthError) {
    return criarErroAuth(
      erro.codigo,
      operacao,
      erro.requestId,
    );
  }

  // Erros do Firebase
  if (erro instanceof FirebaseError) {
    return tratarErroFirebaseAuth(
      erro,
      operacao,
    );
  }

  // Requisições interrompidas
  if (
    erro instanceof Error &&
    erro.name === "AbortError"
  ) {
    return criarErroAuth(
      "TIMEOUT",
      operacao,
    );
  }

  // Erros de timeout
  if (
    erro instanceof Error &&
    erro.name === "TimeoutError"
  ) {
    return criarErroAuth(
      "TIMEOUT",
      operacao,
    );
  }

  // Erros não identificados
  return criarErroAuth(
    "ERRO_DESCONHECIDO",
    operacao,
  );
}

/* =========================================================
   CRIAÇÃO DE RESULTADO DE FALHA
========================================================= */

export function resultadoFalhaAuth<T>(
  erro: unknown,
  operacao?: OperacaoAuth,
): ResultadoAutenticacao<T> {
  return {
    sucesso: false,
    erro: tratarErroAuth(
      erro,
      operacao,
    ),
  };
}

/* =========================================================
   CRIAÇÃO DE RESULTADO DE SUCESSO
========================================================= */

export function resultadoSucessoAuth<T>(
  dados: T,
): ResultadoAutenticacao<T> {
  return {
    sucesso: true,
    dados,
  };
}

/* =========================================================
   ERROS QUE EXIGEM NOVA AUTENTICAÇÃO
========================================================= */

export function exigeNovaAutenticacao(
  codigo: CodigoErroAutenticacao,
): boolean {
  switch (codigo) {
    case "TOKEN_AUSENTE":
    case "TOKEN_INVALIDO":
    case "TOKEN_EXPIRADO":
    case "TOKEN_REVOGADO":
    case "SESSAO_EXPIRADA":
    case "PERMISSOES_DESATUALIZADAS":
    case "AUTENTICACAO_RECENTE_NECESSARIA":
      return true;

    default:
      return false;
  }
}

/* =========================================================
   ERROS TEMPORÁRIOS
========================================================= */

export function erroAuthTemporario(
  codigo: CodigoErroAutenticacao,
): boolean {
  switch (codigo) {
    case "ERRO_REDE":
    case "TIMEOUT":
    case "SERVICO_INDISPONIVEL":
    case "LIMITE_REQUISICOES_EXCEDIDO":
      return true;

    default:
      return false;
  }
}

/* =========================================================
   MENSAGEM DE RECUPERAÇÃO DE SENHA

   A mesma mensagem deverá ser apresentada para
   contas existentes e inexistentes.
========================================================= */

export const MENSAGEM_RECUPERACAO_SENHA =
  "Se existir uma conta vinculada ao e-mail informado, você receberá as instruções para redefinir sua senha. Verifique também sua caixa de spam.";