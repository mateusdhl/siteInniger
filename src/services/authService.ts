import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  getIdTokenResult,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  onIdTokenChanged,
  updateProfile,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reload,
  type User,
} from "firebase/auth";

import { auth } from "../firebase";

import { api } from "./apiService";

import {
  PERMISSOES,
  type Permissao,
  type CargoAdministrativo,
  type UsuarioAutenticado,
  type ClienteAutenticado,
  type AdministradorAutenticado,
  type IdentidadeAdministradorBackend,
  type DadosLoginCliente,
  type DadosLoginAdministrador,
  type DadosCadastroCliente,
  type DadosRecuperacaoSenha,
  type DadosAlteracaoSenha,
  type ResultadoAutenticacao,
  type ResultadoCadastro,
  type ResultadoOperacaoAuth,
} from "../types/autenticacao";

import {
  validarLoginCliente,
  validarLoginAdministrador,
  validarCadastroCliente,
  validarRecuperacaoSenha,
  validarAlteracaoSenha,
} from "../utils/validacaoAuth";

import {
  AuthError,
  tratarErroAuth,
  resultadoFalhaAuth,
  resultadoSucessoAuth,
  MENSAGEM_RECUPERACAO_SENHA,
} from "../utils/errosAuth";

/* =========================================================
   INNIGER - SERVIÇO DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO_AUTH = Object.freeze({
  endpointVerificarAdministrador:
    "verificarAdministrador",
});

/* =========================================================
   CARGOS ADMINISTRATIVOS
========================================================= */

const CARGOS_ADMINISTRATIVOS: readonly CargoAdministrativo[] =
  Object.freeze([
    "super_admin",
    "administrador",
    "gerente",
    "operador",
    "financeiro",
    "auditor",
    "suporte",
  ]);

/* =========================================================
   PERMISSÕES CONHECIDAS
========================================================= */

const PERMISSOES_VALIDAS: ReadonlySet<string> =
  new Set(Object.values(PERMISSOES));

/* =========================================================
   CONTROLE DE OPERAÇÕES SIMULTÂNEAS
========================================================= */

let operacaoAuthEmAndamento = false;

async function executarOperacaoExclusiva<T>(
  operacao: () => Promise<T>,
): Promise<T> {
  if (operacaoAuthEmAndamento) {
    throw new AuthError(
      "LIMITE_REQUISICOES_EXCEDIDO",
    );
  }

  operacaoAuthEmAndamento = true;

  try {
    return await operacao();
  } finally {
    operacaoAuthEmAndamento = false;
  }
}

/* =========================================================
   VALIDAÇÃO DE OBJETOS
========================================================= */

function objetoValido(
  valor: unknown,
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

/* =========================================================
   VALIDAÇÃO DE CARGO
========================================================= */

function cargoValido(
  cargo: unknown,
): cargo is CargoAdministrativo {
  return (
    typeof cargo === "string" &&
    CARGOS_ADMINISTRATIVOS.some(
      (item) => item === cargo,
    )
  );
}

/* =========================================================
   VALIDAÇÃO DE PERMISSÃO
========================================================= */

function permissaoValida(
  permissao: unknown,
): permissao is Permissao {
  return (
    typeof permissao === "string" &&
    PERMISSOES_VALIDAS.has(permissao)
  );
}

/* =========================================================
   VALIDAÇÃO DA LISTA DE PERMISSÕES
========================================================= */

function listaPermissoesValida(
  permissoes: unknown,
): permissoes is Permissao[] {
  if (!Array.isArray(permissoes)) {
    return false;
  }

  if (
    permissoes.length >
    PERMISSOES_VALIDAS.size
  ) {
    return false;
  }

  if (!permissoes.every(permissaoValida)) {
    return false;
  }

  return (
    new Set(permissoes).size ===
    permissoes.length
  );
}

/* =========================================================
   VALIDAÇÃO DA IDENTIDADE ADMINISTRATIVA

   Os dados recebidos do backend precisam ser
   validados em tempo de execução.
========================================================= */

export function validarIdentidadeAdministrador(
  dados: unknown,
): dados is IdentidadeAdministradorBackend {
  if (!objetoValido(dados)) {
    return false;
  }

  return (
    typeof dados.uid === "string" &&
    dados.uid.length > 0 &&
    dados.uid.length <= 128 &&

    dados.perfil === "administrador" &&

    dados.emailVerificado === true &&

    typeof dados.autenticadoEm === "number" &&
    Number.isSafeInteger(dados.autenticadoEm) &&
    dados.autenticadoEm > 0 &&

    cargoValido(dados.cargo) &&

    listaPermissoesValida(dados.permissoes) &&

    typeof dados.versaoPermissoes === "number" &&
    Number.isSafeInteger(dados.versaoPermissoes) &&
    dados.versaoPermissoes > 0
  );
}

/* =========================================================
   VERIFICAR SESSÃO ATUAL
========================================================= */

function garantirSessaoAtual(
  usuario: User,
): void {
  if (auth.currentUser !== usuario) {
    throw new AuthError(
      "SESSAO_EXPIRADA",
    );
  }
}

/* =========================================================
   OBTER USUÁRIO FIREBASE
========================================================= */

async function obterUsuarioFirebase():
  Promise<User> {
  await auth.authStateReady();

  const usuario = auth.currentUser;

  if (!usuario) {
    throw new AuthError(
      "TOKEN_AUSENTE",
    );
  }

  return usuario;
}

/* =========================================================
   ENCERRAR SESSÃO EM CASO DE FALHA
========================================================= */

async function encerrarSessaoInvalida(
  usuario: User,
): Promise<void> {
  if (auth.currentUser === usuario) {
    await signOut(auth);
  }
}

/* =========================================================
   VERIFICAR AUTENTICAÇÃO ADMINISTRATIVA
   NO BACKEND
========================================================= */

async function obterAdministradorBackend(
  usuario: User,
): Promise<IdentidadeAdministradorBackend> {
  garantirSessaoAtual(usuario);

  const resultado = await api.get(
    CONFIGURACAO_AUTH
      .endpointVerificarAdministrador,

    validarIdentidadeAdministrador,

    {
      exigirAutenticacao: true,

      exigirAppCheck: true,

      atualizarTokenAutenticacao: false,
    },
  );

  garantirSessaoAtual(usuario);

  const identidade =
    resultado.resposta?.dados;

  if (
    !identidade ||
    identidade.uid !== usuario.uid
  ) {
    throw new AuthError(
      "ADMIN_NAO_AUTORIZADO",
    );
  }

  return identidade;
}

/* =========================================================
   IDENTIFICAR USUÁRIO AUTENTICADO
========================================================= */

export async function obterUsuarioAutenticado(
  usuario: User,
  atualizarToken = false,
): Promise<UsuarioAutenticado> {
  garantirSessaoAtual(usuario);

  const token = await getIdTokenResult(
    usuario,
    atualizarToken,
  );

  garantirSessaoAtual(usuario);

  const autenticadoEm =
    token.claims.auth_time;

  if (
    typeof autenticadoEm !== "number" ||
    !Number.isSafeInteger(autenticadoEm) ||
    autenticadoEm <= 0
  ) {
    throw new AuthError(
      "TOKEN_INVALIDO",
    );
  }

  const emailVerificado =
    token.claims.email_verified === true;

  /* -------------------------------------------------------
     IDENTIDADE ADMINISTRATIVA
  ------------------------------------------------------- */

  if (token.claims.admin === true) {
    if (!emailVerificado) {
      throw new AuthError(
        "EMAIL_NAO_VERIFICADO",
      );
    }

    const identidade =
      await obterAdministradorBackend(
        usuario,
      );

    garantirSessaoAtual(usuario);

    const administrador:
      AdministradorAutenticado = {
        uid: identidade.uid,

        nome: usuario.displayName,

        email: usuario.email,

        emailVerificado: true,

        autenticadoEm:
          identidade.autenticadoEm,

        perfil: "administrador",

        cargo: identidade.cargo,

        status: "ativo",

        permissoes: Object.freeze([
          ...identidade.permissoes,
        ]),

        versaoPermissoes:
          identidade.versaoPermissoes,

        validadoPeloBackendEm:
          Date.now(),
      };

    return administrador;
  }

  /* -------------------------------------------------------
     IMPEDIR CLASSIFICAÇÃO DE CLAIMS ADMINISTRATIVAS
     INCONSISTENTES COMO CLIENTE
  ------------------------------------------------------- */

  if (
    (
      token.claims.admin !== undefined &&
      token.claims.admin !== false
    ) ||
    token.claims.cargo !== undefined ||
    token.claims.versaoPermissoes !== undefined
  ) {
    throw new AuthError(
      "ACESSO_NEGADO",
    );
  }

  /* -------------------------------------------------------
     IDENTIDADE DO CLIENTE
  ------------------------------------------------------- */

  const cliente: ClienteAutenticado = {
    uid: usuario.uid,

    nome: usuario.displayName,

    email: usuario.email,

    emailVerificado,

    autenticadoEm,

    perfil: "cliente",
  };

  return cliente;
}

/* =========================================================
   LOGIN EXCLUSIVO DE CLIENTES
========================================================= */

export async function loginCliente(
  dados: DadosLoginCliente,
): Promise<
  ResultadoAutenticacao<ClienteAutenticado>
> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const validacao =
          validarLoginCliente(dados);

        if (!validacao.valido) {
          throw new AuthError(
            "DADOS_INVALIDOS",
          );
        }

        await auth.authStateReady();

        // Evita modificar a persistência
        // de uma sessão anterior.

        if (auth.currentUser) {
          await signOut(auth);
        }

        await setPersistence(
          auth,

          validacao.dados.lembrarSessao
            ? browserLocalPersistence
            : browserSessionPersistence,
        );

        const credencial =
          await signInWithEmailAndPassword(
            auth,
            validacao.dados.email,
            validacao.dados.senha,
          );

        try {
          const token =
            await getIdTokenResult(
              credencial.user,
              true,
            );

          garantirSessaoAtual(
            credencial.user,
          );

          if (token.claims.admin === true) {
            throw new AuthError(
              "ACESSO_NEGADO",
            );
          }

          const usuario =
            await obterUsuarioAutenticado(
              credencial.user,
            );

          if (usuario.perfil !== "cliente") {
            throw new AuthError(
              "ACESSO_NEGADO",
            );
          }

          return resultadoSucessoAuth(
            usuario,
          );
        } catch (erro) {
          await encerrarSessaoInvalida(
            credencial.user,
          );

          throw erro;
        }
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "login_cliente",
    );
  }
}

/* =========================================================
   LOGIN EXCLUSIVO DE ADMINISTRADORES
========================================================= */

export async function loginAdministrador(
  dados: DadosLoginAdministrador,
): Promise<
  ResultadoAutenticacao<AdministradorAutenticado>
> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const validacao =
          validarLoginAdministrador(dados);

        if (!validacao.valido) {
          throw new AuthError(
            "DADOS_INVALIDOS",
          );
        }

        await auth.authStateReady();

        if (auth.currentUser) {
          await signOut(auth);
        }

        // Administradores não possuem a opção
        // de permanecer conectados indefinidamente.

        await setPersistence(
          auth,
          browserSessionPersistence,
        );

        const credencial =
          await signInWithEmailAndPassword(
            auth,
            validacao.dados.email,
            validacao.dados.senha,
          );

        try {
          const token =
            await getIdTokenResult(
              credencial.user,
              true,
            );

          garantirSessaoAtual(
            credencial.user,
          );

          if (token.claims.admin !== true) {
            throw new AuthError(
              "ADMIN_NAO_AUTORIZADO",
            );
          }

          if (
            token.claims.email_verified !== true
          ) {
            throw new AuthError(
              "EMAIL_NAO_VERIFICADO",
            );
          }

          const usuario =
            await obterUsuarioAutenticado(
              credencial.user,
            );

          if (
            usuario.perfil !== "administrador"
          ) {
            throw new AuthError(
              "ADMIN_NAO_AUTORIZADO",
            );
          }

          return resultadoSucessoAuth(
            usuario,
          );
        } catch (erro) {
          await encerrarSessaoInvalida(
            credencial.user,
          );

          throw erro;
        }
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "login_administrador",
    );
  }
}

/* =========================================================
   CADASTRO EXCLUSIVO DE CLIENTES
========================================================= */

export async function cadastrarCliente(
  dados: DadosCadastroCliente,
): Promise<ResultadoCadastro> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const validacao =
          validarCadastroCliente(dados);

        if (!validacao.valido) {
          throw new AuthError(
            "DADOS_INVALIDOS",
          );
        }

        await auth.authStateReady();

        if (auth.currentUser) {
          await signOut(auth);
        }

        await setPersistence(
          auth,
          browserSessionPersistence,
        );

        const credencial =
          await createUserWithEmailAndPassword(
            auth,
            validacao.dados.email,
            validacao.dados.senha,
          );

        let verificacaoEmailEnviada: boolean;

        try {
          garantirSessaoAtual(
            credencial.user,
          );

          await updateProfile(
            credencial.user,
            {
              displayName:
                validacao.dados.nome,
            },
          );

          garantirSessaoAtual(
            credencial.user,
          );

          const usuario =
            await obterUsuarioAutenticado(
              credencial.user,
              true,
            );

          if (usuario.perfil !== "cliente") {
            throw new AuthError(
              "ACESSO_NEGADO",
            );
          }

          try {
            await sendEmailVerification(
              credencial.user,
            );

            verificacaoEmailEnviada = true;
          } catch {
            // A conta já foi criada.
            // O cliente poderá solicitar
            // o reenvio posteriormente.

            verificacaoEmailEnviada = false;
          }

          garantirSessaoAtual(
            credencial.user,
          );

          return resultadoSucessoAuth({
            usuario,

            verificacaoEmailEnviada,
          });
        } catch (erro) {
          await encerrarSessaoInvalida(
            credencial.user,
          );

          throw erro;
        }
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "cadastro",
    );
  }
}

/* =========================================================
   VERIFICAR ADMINISTRADOR
========================================================= */

export async function verificarAdministrador(
  usuario: User | null = auth.currentUser,
): Promise<boolean> {
  if (!usuario) {
    return false;
  }

  try {
    const identidade =
      await obterUsuarioAutenticado(
        usuario,
        true,
      );

    return (
      identidade.perfil === "administrador"
    );
  } catch {
    return false;
  }
}

/* =========================================================
   RESTAURAR SESSÃO
========================================================= */

export async function restaurarSessao():
  Promise<
    ResultadoAutenticacao<
      UsuarioAutenticado | null
    >
  > {
  try {
    await auth.authStateReady();

    const usuario = auth.currentUser;

    if (!usuario) {
      return resultadoSucessoAuth(null);
    }

    const identidade =
      await obterUsuarioAutenticado(
        usuario,
      );

    return resultadoSucessoAuth(
      identidade,
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "validacao_sessao",
    );
  }
}

/* =========================================================
   ATUALIZAR IDENTIDADE AUTENTICADA
========================================================= */

export async function atualizarSessao():
  Promise<
    ResultadoAutenticacao<UsuarioAutenticado>
  > {
  try {
    const usuario =
      await obterUsuarioFirebase();

    await reload(usuario);

    garantirSessaoAtual(usuario);

    const identidade =
      await obterUsuarioAutenticado(
        usuario,
        true,
      );

    return resultadoSucessoAuth(
      identidade,
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "validacao_sessao",
    );
  }
}

/* =========================================================
   MONITORAR ALTERAÇÕES DE AUTENTICAÇÃO

   O callback recebe o usuário Firebase.
   Isso não representa autorização administrativa.
========================================================= */

export function observarAutenticacao(
  callback: (usuario: User | null) => void,
): () => void {
  return onIdTokenChanged(
    auth,
    callback,
  );
}

/* =========================================================
   RECUPERAÇÃO DE SENHA
========================================================= */

export async function recuperarSenha(
  dados: DadosRecuperacaoSenha,
): Promise<
  ResultadoAutenticacao<{
    mensagem: string;
  }>
> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const validacao =
          validarRecuperacaoSenha(dados);

        if (!validacao.valido) {
          throw new AuthError(
            "EMAIL_INVALIDO",
          );
        }

        try {
          await sendPasswordResetEmail(
            auth,
            validacao.dados.email,
          );
        } catch (erro) {
          const erroIdentificado =
            tratarErroAuth(erro);

          if (
            erroIdentificado.codigo !==
              "USUARIO_NAO_ENCONTRADO" &&
            erroIdentificado.codigo !==
              "USUARIO_DESABILITADO"
          ) {
            throw erro;
          }
        }

        return resultadoSucessoAuth({
          mensagem:
            MENSAGEM_RECUPERACAO_SENHA,
        });
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "recuperacao_senha",
    );
  }
}

/* =========================================================
   REENVIAR VERIFICAÇÃO DE E-MAIL
========================================================= */

export async function reenviarVerificacaoEmail():
  Promise<ResultadoOperacaoAuth> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const usuario =
          await obterUsuarioFirebase();

        await reload(usuario);

        garantirSessaoAtual(usuario);

        if (!usuario.emailVerified) {
          await sendEmailVerification(
            usuario,
          );
        }

        return resultadoSucessoAuth(null);
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "verificacao_email",
    );
  }
}

/* =========================================================
   VERIFICAR STATUS DO E-MAIL
========================================================= */

export async function verificarStatusEmail():
  Promise<ResultadoAutenticacao<boolean>> {
  try {
    const usuario =
      await obterUsuarioFirebase();

    await reload(usuario);

    garantirSessaoAtual(usuario);

    const token = await getIdTokenResult(
      usuario,
      true,
    );

    garantirSessaoAtual(usuario);

    return resultadoSucessoAuth(
      token.claims.email_verified === true,
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "verificacao_email",
    );
  }
}

/* =========================================================
   ALTERAÇÃO DE SENHA DO CLIENTE
========================================================= */

export async function alterarSenha(
  dados: DadosAlteracaoSenha,
): Promise<ResultadoOperacaoAuth> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        const validacao =
          validarAlteracaoSenha(dados);

        if (!validacao.valido) {
          throw new AuthError(
            "DADOS_INVALIDOS",
          );
        }

        const usuario =
          await obterUsuarioFirebase();

        const identidade =
          await obterUsuarioAutenticado(
            usuario,
            true,
          );

        // A alteração administrativa terá
        // um fluxo de segurança específico.

        if (
          identidade.perfil !== "cliente"
        ) {
          throw new AuthError(
            "ACESSO_NEGADO",
          );
        }

        if (!identidade.emailVerificado) {
          throw new AuthError(
            "EMAIL_NAO_VERIFICADO",
          );
        }

        if (!usuario.email) {
          throw new AuthError(
            "EMAIL_INVALIDO",
          );
        }

        const credencial =
          EmailAuthProvider.credential(
            usuario.email,
            validacao.dados.senhaAtual,
          );

        await reauthenticateWithCredential(
          usuario,
          credencial,
        );

        garantirSessaoAtual(usuario);

        await updatePassword(
          usuario,
          validacao.dados.novaSenha,
        );

        await encerrarSessaoInvalida(
          usuario,
        );

        return resultadoSucessoAuth(null);
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "alteracao_senha",
    );
  }
}

/* =========================================================
   VERIFICAR PERMISSÃO NA INTERFACE

   Esta função não substitui a autorização
   realizada pelo backend.
========================================================= */

export function possuiPermissao(
  usuario: UsuarioAutenticado | null,
  permissao: Permissao,
): boolean {
  if (
    !usuario ||
    usuario.perfil !== "administrador" ||
    !usuario.emailVerificado ||
    usuario.status !== "ativo"
  ) {
    return false;
  }

  return usuario.permissoes.includes(
    permissao,
  );
}

/* =========================================================
   VERIFICAR TODAS AS PERMISSÕES
========================================================= */

export function possuiTodasPermissoes(
  usuario: UsuarioAutenticado | null,
  permissoes: readonly Permissao[],
): boolean {
  if (permissoes.length === 0) {
    return false;
  }

  return permissoes.every(
    (permissao) =>
      possuiPermissao(
        usuario,
        permissao,
      ),
  );
}

/* =========================================================
   VERIFICAR ALGUMA PERMISSÃO
========================================================= */

export function possuiAlgumaPermissao(
  usuario: UsuarioAutenticado | null,
  permissoes: readonly Permissao[],
): boolean {
  return permissoes.some(
    (permissao) =>
      possuiPermissao(
        usuario,
        permissao,
      ),
  );
}

/* =========================================================
   ENCERRAR SESSÃO
========================================================= */

export async function logout():
  Promise<ResultadoOperacaoAuth> {
  try {
    return await executarOperacaoExclusiva(
      async () => {
        await signOut(auth);

        return resultadoSucessoAuth(null);
      },
    );
  } catch (erro) {
    return resultadoFalhaAuth(
      erro,
      "logout",
    );
  }
}