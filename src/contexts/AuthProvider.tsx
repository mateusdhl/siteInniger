import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

import type { User } from "firebase/auth";

import { auth } from "../firebase";

import {
  AuthContext,
  ESTADO_INICIAL_AUTH,
  type AuthContextValue,
  type OperacaoAutenticacao,
} from "./authContext";

import * as authService from "../services/authService";

import {
  AuthError,
  tratarErroAuth,
  resultadoFalhaAuth,
} from "../utils/errosAuth";

import type {
  EstadoAutenticacao,
  UsuarioAutenticado,
  ErroAutenticacao,
  Permissao,
  DadosLoginCliente,
  DadosLoginAdministrador,
  DadosCadastroCliente,
  DadosRecuperacaoSenha,
  DadosAlteracaoSenha,
  ResultadoAutenticacao,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - PROVIDER GLOBAL DE AUTENTICAÇÃO
========================================================= */

interface AuthProviderProps {
  children: ReactNode;
}

/* =========================================================
   CONFIGURAÇÕES
========================================================= */

const CONFIGURACAO_SESSAO = Object.freeze({
  intervaloValidacaoAdminMs: 60_000,
  intervaloMinimoValidacaoMs: 5_000,
});

/* =========================================================
   ESTADOS PADRÃO
========================================================= */

const ESTADO_NAO_AUTENTICADO: EstadoAutenticacao =
  Object.freeze({
    status: "nao_autenticado",
    usuario: null,
    erro: null,
  });

const ESTADO_VALIDANDO: EstadoAutenticacao =
  Object.freeze({
    status: "validando",
    usuario: null,
    erro: null,
  });

/* =========================================================
   CONSTRUIR ESTADO DE USUÁRIO
========================================================= */

function criarEstadoUsuario(
  usuario: UsuarioAutenticado,
): EstadoAutenticacao {
  if (!usuario.emailVerificado) {
    if (usuario.perfil === "administrador") {
      return {
        status: "acesso_negado",
        usuario: null,
        erro: tratarErroAuth(
          new AuthError("EMAIL_NAO_VERIFICADO"),
        ),
      };
    }

    return {
      status: "email_pendente",
      usuario,
      erro: null,
    };
  }

  return {
    status: "autenticado",
    usuario,
    erro: null,
  };
}

/* =========================================================
   CONSTRUIR ESTADO DE ERRO
========================================================= */

function criarEstadoErro(
  erro: ErroAutenticacao,
): EstadoAutenticacao {
  switch (erro.codigo) {
    case "ACESSO_NEGADO":
    case "ADMIN_NAO_AUTORIZADO":
    case "ADMIN_NAO_ENCONTRADO":
    case "CONTA_INATIVA":
    case "CONTA_BLOQUEADA":
    case "PERMISSAO_INSUFICIENTE":
    case "PERMISSOES_DESATUALIZADAS":
    case "EMAIL_NAO_VERIFICADO":
    case "USUARIO_DESABILITADO":
    case "TOKEN_REVOGADO":
    case "TOKEN_INVALIDO":
    case "TOKEN_EXPIRADO":
      return {
        status: "acesso_negado",
        usuario: null,
        erro,
      };

    default:
      return {
        status: "erro",
        usuario: null,
        erro,
      };
  }
}

/* =========================================================
   PROVIDER
========================================================= */

export default function AuthProvider({
  children,
}: AuthProviderProps) {
  /* =======================================================
     ESTADOS
  ======================================================= */

  const [estado, setEstado] =
    useState<EstadoAutenticacao>(
      ESTADO_INICIAL_AUTH,
    );

  const [
    operacaoEmAndamento,
    setOperacaoEmAndamento,
  ] = useState<OperacaoAutenticacao | null>(
    null,
  );

  /* =======================================================
     REFERÊNCIAS DE CONTROLE
  ======================================================= */

  const montadoRef = useRef(false);

  const estadoRef =
    useRef<EstadoAutenticacao>(
      ESTADO_INICIAL_AUTH,
    );

  const versaoSessaoRef = useRef(0);

  const cicloProviderRef = useRef(0);

  const operacaoRef =
    useRef<OperacaoAutenticacao | null>(
      null,
    );

  const validacaoEmAndamentoRef =
    useRef<number | null>(null);

  const sincronizacaoPendenteRef =
    useRef(false);

  const usuarioValidadoRef =
    useRef<User | null>(null);

  const ultimaValidacaoRef =
    useRef(0);

  const sessaoBloqueadaRef =
    useRef(false);

  /* =======================================================
     ATUALIZAR ESTADO
  ======================================================= */

  const atualizarEstado = useCallback(
    (novoEstado: EstadoAutenticacao) => {
      if (!montadoRef.current) {
        return;
      }

      estadoRef.current = novoEstado;

      setEstado(novoEstado);
    },
    [],
  );

  /* =======================================================
     INVALIDAR VALIDAÇÕES ANTIGAS
  ======================================================= */

  const invalidarValidacoes = useCallback(
    (): number => {
      versaoSessaoRef.current += 1;

      validacaoEmAndamentoRef.current =
        null;

      return versaoSessaoRef.current;
    },
    [],
  );

  /* =======================================================
     SINCRONIZAR USUÁRIO
  ======================================================= */

  const sincronizarUsuario = useCallback(
    async (
      usuarioFirebase: User | null,
      segundoPlano = false,
    ): Promise<EstadoAutenticacao | null> => {
      if (!montadoRef.current) {
        return null;
      }

      const versao =
        invalidarValidacoes();

      const ciclo =
        cicloProviderRef.current;

      function validacaoAtual(): boolean {
        return (
          montadoRef.current &&
          cicloProviderRef.current === ciclo &&
          versaoSessaoRef.current === versao &&
          auth.currentUser === usuarioFirebase
        );
      }

      /* USUÁRIO NÃO AUTENTICADO
         Sessões anônimas (compra como visitante) não são
         contas: a interface as trata como não autenticadas. */

      if (!usuarioFirebase || usuarioFirebase.isAnonymous) {
        usuarioValidadoRef.current = null;

        sessaoBloqueadaRef.current = false;

        atualizarEstado(
          ESTADO_NAO_AUTENTICADO,
        );

        return ESTADO_NAO_AUTENTICADO;
      }

      /* SESSÃO BLOQUEADA APÓS FALHA SENSÍVEL */

      if (sessaoBloqueadaRef.current) {
        const novoEstado = criarEstadoErro(
          tratarErroAuth(
            new AuthError("ACESSO_NEGADO"),
          ),
        );

        atualizarEstado(novoEstado);

        return novoEstado;
      }

      validacaoEmAndamentoRef.current =
        versao;

      /* PRESERVAR IDENTIDADE EM REVALIDAÇÕES */

      const preservarInterface =
        segundoPlano &&
        estadoRef.current.status ===
          "autenticado" &&
        usuarioValidadoRef.current ===
          usuarioFirebase;

      if (!preservarInterface) {
        atualizarEstado(
          ESTADO_VALIDANDO,
        );
      }

      try {
        const usuario =
          await authService
            .obterUsuarioAutenticado(
              usuarioFirebase,
            );

        if (!validacaoAtual()) {
          return null;
        }

        if (
          usuario.uid !==
          usuarioFirebase.uid
        ) {
          throw new AuthError(
            "TOKEN_INVALIDO",
          );
        }

        const novoEstado =
          criarEstadoUsuario(usuario);

        usuarioValidadoRef.current =
          usuarioFirebase;

        ultimaValidacaoRef.current =
          Date.now();

        atualizarEstado(novoEstado);

        return novoEstado;
      } catch (erro: unknown) {
        if (!validacaoAtual()) {
          return null;
        }

        usuarioValidadoRef.current = null;

        const novoEstado =
          criarEstadoErro(
            tratarErroAuth(
              erro,
              "validacao_sessao",
            ),
          );

        atualizarEstado(novoEstado);

        return novoEstado;
      } finally {
        if (
          validacaoEmAndamentoRef.current ===
          versao
        ) {
          validacaoEmAndamentoRef.current =
            null;
        }
      }
    },
    [
      atualizarEstado,
      invalidarValidacoes,
    ],
  );

  /* =======================================================
     OBSERVAR AUTENTICAÇÃO DO FIREBASE
  ======================================================= */

  useEffect(() => {
    montadoRef.current = true;

    const ciclo =
      ++cicloProviderRef.current;

    const cancelarObservacao =
      authService.observarAutenticacao(
        (usuarioFirebase) => {
          if (
            !montadoRef.current ||
            cicloProviderRef.current !== ciclo
          ) {
            return;
          }

          /* IGNORAR EVENTOS DESATUALIZADOS */

          if (
            usuarioFirebase !==
            auth.currentUser
          ) {
            return;
          }

          /* OPERAÇÃO EM ANDAMENTO */

          if (operacaoRef.current !== null) {
            sincronizacaoPendenteRef.current =
              true;

            return;
          }

          /* INVALIDAR IDENTIDADE ANTERIOR */

          const mesmaSessao =
            usuarioFirebase !== null &&
            usuarioValidadoRef.current ===
              usuarioFirebase;

          if (!mesmaSessao) {
            usuarioValidadoRef.current =
              null;
          }

          void sincronizarUsuario(
            usuarioFirebase,
            mesmaSessao,
          );
        },
      );

    return () => {
      montadoRef.current = false;

      cicloProviderRef.current += 1;

      invalidarValidacoes();

      cancelarObservacao();
    };
  }, [
    sincronizarUsuario,
    invalidarValidacoes,
  ]);

  /* =======================================================
     EXECUTAR OPERAÇÃO CONTROLADA
  ======================================================= */

  const executarOperacao = useCallback(
    async <T,>(
      tipo: OperacaoAutenticacao,

      operacao: () => Promise<
        ResultadoAutenticacao<T>
      >,

      validarResultado?: (
        dados: T,
        sessao: EstadoAutenticacao,
      ) => boolean,
    ): Promise<ResultadoAutenticacao<T>> => {
      if (!montadoRef.current) {
        return resultadoFalhaAuth<T>(
          new AuthError("ERRO_INTERNO"),
        );
      }

      /* IMPEDIR OPERAÇÕES SIMULTÂNEAS */

      if (operacaoRef.current !== null) {
        return resultadoFalhaAuth<T>(
          new AuthError(
            "LIMITE_REQUISICOES_EXCEDIDO",
          ),
        );
      }

      const ciclo =
        cicloProviderRef.current;

      const usuarioAnterior =
        auth.currentUser;

      const estadoAnterior =
        estadoRef.current;

      const alteraIdentidade =
        tipo === "login_cliente" ||
        tipo === "login_administrador" ||
        tipo === "cadastro" ||
        tipo === "logout" ||
        tipo === "alteracao_senha";

      operacaoRef.current = tipo;

      sincronizacaoPendenteRef.current =
        false;

      setOperacaoEmAndamento(tipo);

      invalidarValidacoes();

      if (alteraIdentidade) {
        atualizarEstado(
          ESTADO_VALIDANDO,
        );
      }

      let resultado: ResultadoAutenticacao<T>;

      try {
        try {
          resultado = await operacao();
        } catch (erro: unknown) {
          resultado =
            resultadoFalhaAuth<T>(erro);
        }

        if (
          !montadoRef.current ||
          cicloProviderRef.current !== ciclo
        ) {
          return resultadoFalhaAuth<T>(
            new AuthError("ERRO_INTERNO"),
          );
        }

        /* ===============================================
           TRATAR FALHAS SENSÍVEIS
        =============================================== */

        if (
          !resultado.sucesso &&
          alteraIdentidade
        ) {
          const usuarioAtual =
            auth.currentUser;

          if (
            tipo === "login_cliente" ||
            tipo === "login_administrador" ||
            tipo === "cadastro" ||
            tipo === "logout" ||
            usuarioAtual !== usuarioAnterior
          ) {
            sessaoBloqueadaRef.current =
              usuarioAtual !== null;

            usuarioValidadoRef.current =
              null;

            atualizarEstado(
              usuarioAtual
                ? criarEstadoErro(
                    resultado.erro,
                  )
                : ESTADO_NAO_AUTENTICADO,
            );

            return resultado;
          }
        }

        /* ===============================================
           LIBERAR SESSÃO APÓS LOGIN VÁLIDO
        =============================================== */

        if (
          resultado.sucesso &&
          (
            tipo === "login_cliente" ||
            tipo === "login_administrador" ||
            tipo === "cadastro"
          )
        ) {
          sessaoBloqueadaRef.current =
            false;
        }

        /* ===============================================
           SINCRONIZAR SESSÃO FINAL
        =============================================== */

        let sessaoFinal:
          EstadoAutenticacao | null = null;

        const precisaSincronizar =
          alteraIdentidade ||
          tipo === "atualizacao_sessao" ||
          tipo === "verificacao_email" ||
          sincronizacaoPendenteRef.current ||
          auth.currentUser !== usuarioAnterior;

        if (precisaSincronizar) {
          /*
           * Eventos recebidos durante a operação
           * não invalidam a sincronização diretamente.
           * São processados de maneira controlada.
           */

          for (
            let tentativa = 0;
            tentativa < 3;
            tentativa += 1
          ) {
            sincronizacaoPendenteRef.current =
              false;

            sessaoFinal =
              await sincronizarUsuario(
                auth.currentUser,
              );

            if (
              sessaoFinal !== null &&
              !sincronizacaoPendenteRef.current
            ) {
              break;
            }
          }

          if (
            sessaoFinal === null ||
            sincronizacaoPendenteRef.current
          ) {
            invalidarValidacoes();

            const erro = tratarErroAuth(
              new AuthError(
                "SESSAO_EXPIRADA",
              ),
            );

            atualizarEstado(
              criarEstadoErro(erro),
            );

            return {
              sucesso: false,
              erro,
            };
          }
        } else {
          /*
           * Recuperação de senha não precisa
           * modificar uma sessão existente.
           */

          sessaoFinal = estadoAnterior;

          atualizarEstado(
            estadoAnterior,
          );
        }

        /* ===============================================
           VALIDAR RESULTADO COM A SESSÃO FINAL
        =============================================== */

        if (
          resultado.sucesso &&
          validarResultado &&
          !validarResultado(
            resultado.dados,
            sessaoFinal,
          )
        ) {
          return resultadoFalhaAuth<T>(
            new AuthError(
              "ACESSO_NEGADO",
            ),
          );
        }

        return resultado;
      } finally {
        operacaoRef.current = null;

        if (
          montadoRef.current &&
          cicloProviderRef.current === ciclo
        ) {
          setOperacaoEmAndamento(null);

          if (
            sincronizacaoPendenteRef.current
          ) {
            sincronizacaoPendenteRef.current =
              false;

            void sincronizarUsuario(
              auth.currentUser,
              true,
            );
          }
        }
      }
    },
    [
      atualizarEstado,
      invalidarValidacoes,
      sincronizarUsuario,
    ],
  );

  /* =======================================================
     LOGIN DO CLIENTE
  ======================================================= */

  const loginCliente = useCallback(
    (dados: DadosLoginCliente) =>
      executarOperacao(
        "login_cliente",

        () =>
          authService.loginCliente(dados),

        (usuario, sessao) =>
          (
            sessao.status === "autenticado" ||
            sessao.status === "email_pendente"
          ) &&
          sessao.usuario.perfil === "cliente" &&
          sessao.usuario.uid === usuario.uid &&
          sessao.usuario.emailVerificado ===
            usuario.emailVerificado,
      ),
    [executarOperacao],
  );

  /* =======================================================
     LOGIN ADMINISTRATIVO
  ======================================================= */

  const loginAdministrador = useCallback(
    (dados: DadosLoginAdministrador) =>
      executarOperacao(
        "login_administrador",

        () =>
          authService.loginAdministrador(
            dados,
          ),

        (usuario, sessao) =>
          sessao.status === "autenticado" &&
          sessao.usuario.perfil ===
            "administrador" &&
          sessao.usuario.uid === usuario.uid &&
          sessao.usuario.versaoPermissoes ===
            usuario.versaoPermissoes,
      ),
    [executarOperacao],
  );

  /* =======================================================
     CADASTRO DO CLIENTE
  ======================================================= */

  const cadastrarCliente = useCallback(
    (dados: DadosCadastroCliente) =>
      executarOperacao(
        "cadastro",

        () =>
          authService.cadastrarCliente(
            dados,
          ),

        (resultado, sessao) =>
          (
            sessao.status === "autenticado" ||
            sessao.status === "email_pendente"
          ) &&
          sessao.usuario.perfil === "cliente" &&
          sessao.usuario.uid ===
            resultado.usuario.uid,
      ),
    [executarOperacao],
  );

  /* =======================================================
     RECUPERAÇÃO DE SENHA
  ======================================================= */

  const recuperarSenha = useCallback(
    (dados: DadosRecuperacaoSenha) =>
      executarOperacao(
        "recuperacao_senha",

        () =>
          authService.recuperarSenha(
            dados,
          ),
      ),
    [executarOperacao],
  );

  /* =======================================================
     ALTERAÇÃO DE SENHA
  ======================================================= */

  const alterarSenha = useCallback(
    (dados: DadosAlteracaoSenha) =>
      executarOperacao(
        "alteracao_senha",

        () =>
          authService.alterarSenha(
            dados,
          ),

        (_, sessao) =>
          sessao.status ===
            "nao_autenticado",
      ),
    [executarOperacao],
  );

  /* =======================================================
     REENVIAR VERIFICAÇÃO DE E-MAIL
  ======================================================= */

  const reenviarVerificacaoEmail =
    useCallback(
      () =>
        executarOperacao(
          "verificacao_email",

          () =>
            authService
              .reenviarVerificacaoEmail(),
        ),
      [executarOperacao],
    );

  /* =======================================================
     VERIFICAR STATUS DO E-MAIL
  ======================================================= */

  const verificarStatusEmail =
    useCallback(
      () =>
        executarOperacao(
          "verificacao_email",

          () =>
            authService
              .verificarStatusEmail(),

          (verificado, sessao) =>
            (
              sessao.status ===
                "autenticado" ||
              sessao.status ===
                "email_pendente"
            ) &&
            sessao.usuario.perfil ===
              "cliente" &&
            sessao.usuario.emailVerificado ===
              verificado,
        ),
      [executarOperacao],
    );

  /* =======================================================
     ATUALIZAR SESSÃO
  ======================================================= */

  const atualizarSessao = useCallback(
    () =>
      executarOperacao(
        "atualizacao_sessao",

        () =>
          authService.atualizarSessao(),

        (usuario, sessao) =>
          (
            sessao.status === "autenticado" ||
            sessao.status === "email_pendente"
          ) &&
          sessao.usuario.uid === usuario.uid &&
          sessao.usuario.perfil ===
            usuario.perfil,
      ),
    [executarOperacao],
  );

  /* =======================================================
     LOGOUT
  ======================================================= */

  const logout = useCallback(
    () =>
      executarOperacao(
        "logout",

        () =>
          authService.logout(),

        (_, sessao) =>
          sessao.status ===
            "nao_autenticado",
      ),
    [executarOperacao],
  );

  /* =======================================================
     ESTADOS DERIVADOS
  ======================================================= */

  const usuario =
    estado.status === "autenticado" ||
    estado.status === "email_pendente"
      ? estado.usuario
      : null;

  const cliente =
    usuario?.perfil === "cliente"
      ? usuario
      : null;

  const administrador =
    estado.status === "autenticado" &&
    estado.usuario.perfil ===
      "administrador"
      ? estado.usuario
      : null;

  const inicializando =
    estado.status === "inicializando";

  const carregando =
    inicializando ||
    estado.status === "validando" ||
    operacaoEmAndamento !== null;

  const autenticado =
    estado.status === "autenticado";

  const isCliente =
    autenticado &&
    cliente !== null;

  const isAdministrador =
    autenticado &&
    administrador !== null;

  const emailVerificado =
    usuario?.emailVerificado === true;

  const emailPendente =
    estado.status === "email_pendente";

  /* =======================================================
     REVALIDAÇÃO ADMINISTRATIVA
  ======================================================= */

  const uidAdministrador =
    administrador?.uid ?? null;

  useEffect(() => {
    if (!uidAdministrador) {
      return;
    }

    function revalidarAdministrador() {
      if (
        !montadoRef.current ||
        operacaoRef.current !== null ||
        validacaoEmAndamentoRef.current !==
          null
      ) {
        return;
      }

      const usuarioFirebase =
        auth.currentUser;

      if (
        !usuarioFirebase ||
        usuarioFirebase.uid !==
          uidAdministrador
      ) {
        void sincronizarUsuario(
          usuarioFirebase,
        );

        return;
      }

      const tempoDesdeValidacao =
        Date.now() -
        ultimaValidacaoRef.current;

      if (
        tempoDesdeValidacao <
        CONFIGURACAO_SESSAO
          .intervaloMinimoValidacaoMs
      ) {
        return;
      }

      void sincronizarUsuario(
        usuarioFirebase,
        true,
      );
    }

    const intervalo =
      window.setInterval(
        revalidarAdministrador,

        CONFIGURACAO_SESSAO
          .intervaloValidacaoAdminMs,
      );

    function verificarVisibilidade() {
      if (
        document.visibilityState ===
        "visible"
      ) {
        revalidarAdministrador();
      }
    }

    window.addEventListener(
      "focus",
      revalidarAdministrador,
    );

    document.addEventListener(
      "visibilitychange",
      verificarVisibilidade,
    );

    return () => {
      window.clearInterval(intervalo);

      window.removeEventListener(
        "focus",
        revalidarAdministrador,
      );

      document.removeEventListener(
        "visibilitychange",
        verificarVisibilidade,
      );
    };
  }, [
    uidAdministrador,
    sincronizarUsuario,
  ]);

  /* =======================================================
     VERIFICAR PERMISSÃO INDIVIDUAL
  ======================================================= */

  const possuiPermissao = useCallback(
    (permissao: Permissao): boolean => {
      if (
        !administrador ||
        !autenticado ||
        carregando ||
        sessaoBloqueadaRef.current ||
        auth.currentUser !==
          usuarioValidadoRef.current
      ) {
        return false;
      }

      return authService.possuiPermissao(
        administrador,
        permissao,
      );
    },
    [
      administrador,
      autenticado,
      carregando,
    ],
  );

  /* =======================================================
     VERIFICAR TODAS AS PERMISSÕES
  ======================================================= */

  const possuiTodasPermissoes = useCallback(
    (
      permissoes: readonly Permissao[],
    ): boolean => {
      if (
        !administrador ||
        !autenticado ||
        carregando ||
        sessaoBloqueadaRef.current ||
        auth.currentUser !==
          usuarioValidadoRef.current
      ) {
        return false;
      }

      return authService
        .possuiTodasPermissoes(
          administrador,
          permissoes,
        );
    },
    [
      administrador,
      autenticado,
      carregando,
    ],
  );

  /* =======================================================
     VERIFICAR ALGUMA PERMISSÃO
  ======================================================= */

  const possuiAlgumaPermissao = useCallback(
    (
      permissoes: readonly Permissao[],
    ): boolean => {
      if (
        !administrador ||
        !autenticado ||
        carregando ||
        sessaoBloqueadaRef.current ||
        auth.currentUser !==
          usuarioValidadoRef.current
      ) {
        return false;
      }

      return authService
        .possuiAlgumaPermissao(
          administrador,
          permissoes,
        );
    },
    [
      administrador,
      autenticado,
      carregando,
    ],
  );

  /* =======================================================
     VALOR DO CONTEXTO
  ======================================================= */

  const valorContexto =
    useMemo<AuthContextValue>(
      () => ({
        estado,

        usuario,

        cliente,

        administrador,

        inicializando,

        carregando,

        operacaoEmAndamento,

        autenticado,

        isCliente,

        isAdministrador,

        emailVerificado,

        emailPendente,

        loginCliente,

        loginAdministrador,

        cadastrarCliente,

        recuperarSenha,

        alterarSenha,

        reenviarVerificacaoEmail,

        verificarStatusEmail,

        atualizarSessao,

        possuiPermissao,

        possuiTodasPermissoes,

        possuiAlgumaPermissao,

        logout,
      }),
      [
        estado,
        usuario,
        cliente,
        administrador,
        inicializando,
        carregando,
        operacaoEmAndamento,
        autenticado,
        isCliente,
        isAdministrador,
        emailVerificado,
        emailPendente,
        loginCliente,
        loginAdministrador,
        cadastrarCliente,
        recuperarSenha,
        alterarSenha,
        reenviarVerificacaoEmail,
        verificarStatusEmail,
        atualizarSessao,
        possuiPermissao,
        possuiTodasPermissoes,
        possuiAlgumaPermissao,
        logout,
      ],
    );

  /* =======================================================
     DISPONIBILIZAR CONTEXTO GLOBAL
  ======================================================= */

  return (
    <AuthContext.Provider value={valorContexto}>
      {children}
    </AuthContext.Provider>
  );
}