import { createContext } from "react";

import type {
  EstadoAutenticacao,
  UsuarioAutenticado,
  ClienteAutenticado,
  AdministradorAutenticado,
  Permissao,
  DadosLoginCliente,
  DadosLoginAdministrador,
  DadosCadastroCliente,
  DadosRecuperacaoSenha,
  DadosAlteracaoSenha,
  ResultadoAutenticacao,
  ResultadoCadastro,
  ResultadoOperacaoAuth,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - CONTEXTO GLOBAL DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   ESTADO INICIAL DA AUTENTICAÇÃO
========================================================= */

export const ESTADO_INICIAL_AUTH: EstadoAutenticacao =
  Object.freeze({
    status: "inicializando",
    usuario: null,
    erro: null,
  });

/* =========================================================
   OPERAÇÕES DE AUTENTICAÇÃO
========================================================= */

export type OperacaoAutenticacao =
  | "login_cliente"
  | "login_administrador"
  | "cadastro"
  | "recuperacao_senha"
  | "alteracao_senha"
  | "verificacao_email"
  | "atualizacao_sessao"
  | "logout";

/* =========================================================
   CONTRATO DO CONTEXTO GLOBAL
========================================================= */

export interface AuthContextValue {
  /* -------------------------------------------------------
     ESTADO GLOBAL
  ------------------------------------------------------- */

  readonly estado: EstadoAutenticacao;

  readonly usuario: UsuarioAutenticado | null;

  readonly cliente: ClienteAutenticado | null;

  readonly administrador:
    AdministradorAutenticado | null;

  /* -------------------------------------------------------
     ESTADOS DE CONTROLE
  ------------------------------------------------------- */

  readonly inicializando: boolean;

  readonly carregando: boolean;

  readonly operacaoEmAndamento:
    OperacaoAutenticacao | null;

  /* -------------------------------------------------------
     ESTADOS DE AUTENTICAÇÃO
  ------------------------------------------------------- */

  readonly autenticado: boolean;

  readonly isCliente: boolean;

  readonly isAdministrador: boolean;

  readonly emailVerificado: boolean;

  readonly emailPendente: boolean;

  /* -------------------------------------------------------
     LOGIN DO CLIENTE
  ------------------------------------------------------- */

  loginCliente(
    dados: DadosLoginCliente,
  ): Promise<
    ResultadoAutenticacao<ClienteAutenticado>
  >;

  /* -------------------------------------------------------
     LOGIN ADMINISTRATIVO
  ------------------------------------------------------- */

  loginAdministrador(
    dados: DadosLoginAdministrador,
  ): Promise<
    ResultadoAutenticacao<AdministradorAutenticado>
  >;

  /* -------------------------------------------------------
     CADASTRO DO CLIENTE
  ------------------------------------------------------- */

  cadastrarCliente(
    dados: DadosCadastroCliente,
  ): Promise<ResultadoCadastro>;

  /* -------------------------------------------------------
     RECUPERAÇÃO DE SENHA
  ------------------------------------------------------- */

  recuperarSenha(
    dados: DadosRecuperacaoSenha,
  ): Promise<
    ResultadoAutenticacao<{
      mensagem: string;
    }>
  >;

  /* -------------------------------------------------------
     ALTERAÇÃO DE SENHA
  ------------------------------------------------------- */

  alterarSenha(
    dados: DadosAlteracaoSenha,
  ): Promise<ResultadoOperacaoAuth>;

  /* -------------------------------------------------------
     VERIFICAÇÃO DE E-MAIL
  ------------------------------------------------------- */

  reenviarVerificacaoEmail():
    Promise<ResultadoOperacaoAuth>;

  verificarStatusEmail():
    Promise<ResultadoAutenticacao<boolean>>;

  /* -------------------------------------------------------
     ATUALIZAÇÃO DA SESSÃO
  ------------------------------------------------------- */

  atualizarSessao():
    Promise<
      ResultadoAutenticacao<UsuarioAutenticado>
    >;

  /* -------------------------------------------------------
     CONTROLE DE PERMISSÕES DA INTERFACE
  ------------------------------------------------------- */

  possuiPermissao(
    permissao: Permissao,
  ): boolean;

  possuiTodasPermissoes(
    permissoes: readonly Permissao[],
  ): boolean;

  possuiAlgumaPermissao(
    permissoes: readonly Permissao[],
  ): boolean;

  /* -------------------------------------------------------
     ENCERRAMENTO DA SESSÃO
  ------------------------------------------------------- */

  logout(): Promise<ResultadoOperacaoAuth>;
}

/* =========================================================
   CRIAÇÃO DO CONTEXTO

   O valor undefined permite identificar componentes
   utilizados fora do AuthProvider.

   Nenhuma identidade ou permissão é concedida
   automaticamente pelo contexto.
========================================================= */

export const AuthContext = createContext<
  AuthContextValue | undefined
>(undefined);

AuthContext.displayName = "InnigerAuthContext";