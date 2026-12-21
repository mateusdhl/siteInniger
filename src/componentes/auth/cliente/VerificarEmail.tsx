import {
  useState,
  useEffect,
  useRef,
} from "react";

import {
  Navigate,
  useLocation,
} from "react-router-dom";

import {
  MailCheck,
  RefreshCw,
  Send,
  LogOut,
  Clock3,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";

import AuthLayoutCliente from "./AuthLayoutCliente";

import MensagemAuth from "../compartilhados/MensagemAuth";
import BotaoAuth from "../compartilhados/BotaoAuth";

import { useAuth } from "../../../hooks/useAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - VERIFICAÇÃO DE E-MAIL DO CLIENTE
========================================================= */

const INTERVALO_REENVIO_MS = 60_000;

type OperacaoVerificacao =
  | "verificar"
  | "reenviar"
  | "logout";

interface MensagemVerificacao {
  tipo: "sucesso" | "aviso" | "informacao";
  titulo: string;
  mensagem: string;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function VerificarEmail() {
  /* =======================================================
     NAVEGAÇÃO
  ======================================================= */

  const location = useLocation();

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    cliente,
    carregando,
    inicializando,
    verificarStatusEmail,
    reenviarVerificacaoEmail,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS LOCAIS
  ======================================================= */

  const [operacao, setOperacao] =
    useState<OperacaoVerificacao | null>(
      null,
    );

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(
      null,
    );

  const [mensagem, setMensagem] =
    useState<MensagemVerificacao | null>(
      null,
    );

  const [logoutConcluido, setLogoutConcluido] =
    useState(false);

  /* =======================================================
     INFORMAÇÕES DO CADASTRO

     O estado da navegação é utilizado somente
     para apresentação de mensagens.

     Ele não concede acesso à conta.
  ======================================================= */

  const estadoNavegacao = location.state as {
    cadastroConcluido?: boolean;
    verificacaoEmailEnviada?: boolean;
  } | null;

  const cadastroConcluido =
    estadoNavegacao?.cadastroConcluido === true;

  const emailEnviadoNoCadastro =
    estadoNavegacao?.verificacaoEmailEnviada === true;

  const falhaEnvioNoCadastro =
    cadastroConcluido &&
    estadoNavegacao?.verificacaoEmailEnviada === false;

  /* =======================================================
     CONTROLE DE REENVIO
  ======================================================= */

  const [proximoReenvioEm, setProximoReenvioEm] =
    useState(() =>
      cadastroConcluido && emailEnviadoNoCadastro
        ? Date.now() + INTERVALO_REENVIO_MS
        : 0,
    );

  const [segundosRestantes, setSegundosRestantes] =
    useState(() =>
      cadastroConcluido && emailEnviadoNoCadastro
        ? INTERVALO_REENVIO_MS / 1000
        : 0,
    );

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const operacaoRef =
    useRef<OperacaoVerificacao | null>(
      null,
    );

  const ocupado =
    carregando ||
    operacao !== null;

  /* =======================================================
     TEMPORIZADOR DE REENVIO
  ======================================================= */

  useEffect(() => {
    if (proximoReenvioEm === 0) {
      return;
    }

    function atualizarContador() {
      const restante = Math.max(
        0,
        Math.ceil(
          (proximoReenvioEm - Date.now()) / 1000,
        ),
      );

      setSegundosRestantes(restante);
    }

    const intervalo = window.setInterval(
      atualizarContador,
      1000,
    );

    return () => {
      window.clearInterval(intervalo);
    };
  }, [proximoReenvioEm]);

  /* =======================================================
     INICIAR OPERAÇÃO
  ======================================================= */

  function iniciarOperacao(
    tipo: OperacaoVerificacao,
  ): boolean {
    if (
      ocupado ||
      operacaoRef.current !== null
    ) {
      return false;
    }

    operacaoRef.current = tipo;

    setOperacao(tipo);
    setErroGeral(null);
    setMensagem(null);

    return true;
  }

  /* =======================================================
     FINALIZAR OPERAÇÃO
  ======================================================= */

  function finalizarOperacao() {
    operacaoRef.current = null;

    setOperacao(null);
  }

  /* =======================================================
     VERIFICAR STATUS DO E-MAIL
  ======================================================= */

  async function handleVerificarEmail() {
    if (
      estado.status !== "email_pendente" ||
      !iniciarOperacao("verificar")
    ) {
      return;
    }

    try {
      const resultado =
        await verificarStatusEmail();

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      if (!resultado.dados) {
        setMensagem({
          tipo: "aviso",

          titulo: "E-mail ainda não confirmado",

          mensagem:
            "Acesse o link enviado ao seu e-mail e tente novamente.",
        });

        return;
      }

      /*
       * O redirecionamento será realizado somente
       * quando o AuthProvider confirmar a sessão
       * autenticada do cliente.
       */

      setMensagem({
        tipo: "sucesso",

        titulo: "E-mail confirmado",

        mensagem:
          "Aguarde enquanto finalizamos a validação da sua sessão.",
      });

    } catch (erro: unknown) {
      setErroGeral(
        tratarErroAuth(
          erro,
          "verificacao_email",
        ),
      );

    } finally {
      finalizarOperacao();
    }
  }

  /* =======================================================
     REENVIAR E-MAIL DE VERIFICAÇÃO
  ======================================================= */

  async function handleReenviarEmail() {
    if (
      estado.status !== "email_pendente" ||
      Date.now() < proximoReenvioEm ||
      !iniciarOperacao("reenviar")
    ) {
      return;
    }

    /*
     * Intervalo local aplicado antes da solicitação
     * para reduzir envios repetidos, inclusive
     * quando ocorre uma falha de comunicação.
     */

    setProximoReenvioEm(
      Date.now() + INTERVALO_REENVIO_MS,
    );

    setSegundosRestantes(
      INTERVALO_REENVIO_MS / 1000,
    );

    try {
      const resultado =
        await reenviarVerificacaoEmail();

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      setMensagem({
        tipo: "sucesso",

        titulo: "E-mail reenviado",

        mensagem:
          "Uma nova mensagem de confirmação foi solicitada. Verifique sua caixa de entrada e a pasta de spam.",
      });

    } catch (erro: unknown) {
      setErroGeral(
        tratarErroAuth(
          erro,
          "verificacao_email",
        ),
      );

    } finally {
      finalizarOperacao();
    }
  }

  /* =======================================================
     ENCERRAR SESSÃO
  ======================================================= */

  async function handleLogout() {
    if (!iniciarOperacao("logout")) {
      return;
    }

    try {
      const resultado = await logout();

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      setLogoutConcluido(true);

    } catch (erro: unknown) {
      setErroGeral(
        tratarErroAuth(
          erro,
          "logout",
        ),
      );

    } finally {
      finalizarOperacao();
    }
  }

  /* =======================================================
     REDIRECIONAMENTOS
  ======================================================= */

  if (!ocupado) {
    if (
      logoutConcluido ||
      estado.status === "nao_autenticado"
    ) {
      return (
        <Navigate
          to="/login"
          replace
        />
      );
    }

    if (
      estado.status === "autenticado" &&
      estado.usuario.perfil === "cliente" &&
      estado.usuario.emailVerificado
    ) {
      return (
        <Navigate
          to="/"
          replace
        />
      );
    }

    if (
      estado.status === "autenticado" &&
      estado.usuario.perfil === "administrador"
    ) {
      return (
        <Navigate
          to="/admin"
          replace
        />
      );
    }
  }

  /* =======================================================
     MENSAGEM DE ERRO DA SESSÃO
  ======================================================= */

  const mensagemErro =
    erroGeral ??
    (
      estado.status === "erro" ||
      estado.status === "acesso_negado"
        ? estado.erro
        : null
    );

  /* =======================================================
     PERMISSÃO PARA VERIFICAÇÃO
  ======================================================= */

  const podeVerificar =
    estado.status === "email_pendente" &&
    cliente !== null &&
    !ocupado;

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <AuthLayoutCliente
      title="Sua segurança vem primeiro."

      subtitle="Confirme seu endereço de e-mail para proteger sua conta e aproveitar sua experiência com a Inniger."
    >
      <div className="w-full">

        {/* ===============================================
            ÍCONE PRINCIPAL
        =============================================== */}

        <div
          className="
            mb-6
            flex
            h-16
            w-16
            items-center
            justify-center
            rounded-2xl
            bg-[#fff0f4]
            text-[#b91f52]
          "
        >
          <MailCheck
            size={30}
            strokeWidth={1.7}
            aria-hidden="true"
          />
        </div>

        {/* ===============================================
            CABEÇALHO
        =============================================== */}

        <div className="mb-6">

          <h1
            className="
              mb-3
              text-3xl
              font-semibold
              tracking-tight
              text-[#1a1719]
              sm:text-[32px]
            "
          >
            Confirme seu e-mail
          </h1>

          <p
            className="
              text-sm
              leading-7
              text-[#6f686b]
            "
          >
            Para concluir seu cadastro e acessar
            sua conta, confirme seu endereço
            de e-mail.
          </p>

        </div>

        {/* ===============================================
            INICIALIZAÇÃO DA SESSÃO
        =============================================== */}

        {inicializando && (
          <div
            role="status"

            className="
              mb-6
              flex
              items-center
              gap-3
              rounded-xl
              border
              border-[#eae6e4]
              bg-[#faf8f9]
              p-4
              text-sm
              text-[#6f686b]
            "
          >
            <LoaderCircle
              size={20}

              aria-hidden="true"

              className="
                shrink-0
                animate-spin
                text-[#b91f52]
                motion-reduce:animate-none
              "
            />

            Verificando sua sessão...
          </div>
        )}

        {/* ===============================================
            E-MAIL CADASTRADO
        =============================================== */}

        {cliente?.email && (
          <div
            className="
              mb-6
              rounded-xl
              border
              border-[#eae6e4]
              bg-[#faf8f9]
              p-4
            "
          >

            <p
              className="
                mb-1
                text-xs
                font-medium
                text-[#6f686b]
              "
            >
              E-mail cadastrado
            </p>

            <p
              className="
                break-all
                text-sm
                font-semibold
                text-[#1a1719]
              "
            >
              {cliente.email}
            </p>

          </div>
        )}

        {/* ===============================================
            MENSAGEM INICIAL DO CADASTRO
        =============================================== */}

        {!mensagem &&
          !mensagemErro &&
          cadastroConcluido &&
          estado.status === "email_pendente" && (

            <div className="mb-6">

              {falhaEnvioNoCadastro ? (

                <MensagemAuth
                  tipo="aviso"

                  titulo="Conta criada"

                  mensagem="Sua conta foi criada, mas não foi possível solicitar o envio do e-mail de confirmação. Utilize a opção de reenvio abaixo."

                  tema="cliente"
                />

              ) : emailEnviadoNoCadastro ? (

                <MensagemAuth
                  tipo="sucesso"

                  titulo="Cadastro concluído"

                  mensagem="Sua conta foi criada. Verifique sua caixa de entrada para confirmar seu e-mail."

                  tema="cliente"
                />

              ) : null}

            </div>
          )}

        {/* ===============================================
            ORIENTAÇÕES
        =============================================== */}

        <div
          className="
            mb-6
            rounded-xl
            border
            border-[#eae6e4]
            p-5
          "
        >

          <h2
            className="
              mb-4
              text-sm
              font-semibold
              text-[#1a1719]
            "
          >
            Como confirmar sua conta
          </h2>

          <ol className="space-y-4">

            {[
              "Acesse sua caixa de entrada.",

              "Abra o e-mail de confirmação da Inniger.",

              "Clique no link de verificação.",

              "Retorne a esta página e confirme seu acesso.",
            ].map((instrucao, indice) => (

              <li
                key={instrucao}

                className="
                  flex
                  items-start
                  gap-3
                "
              >

                <span
                  aria-hidden="true"

                  className="
                    flex
                    h-7
                    w-7
                    shrink-0
                    items-center
                    justify-center
                    rounded-full
                    bg-[#fff0f4]
                    text-xs
                    font-semibold
                    text-[#b91f52]
                  "
                >
                  {indice + 1}
                </span>

                <span
                  className="
                    pt-1
                    text-sm
                    leading-6
                    text-[#6f686b]
                  "
                >
                  {instrucao}
                </span>

              </li>

            ))}

          </ol>

        </div>

        {/* ===============================================
            MENSAGENS DE RETORNO
        =============================================== */}

        {mensagemErro && (
          <div className="mb-5">

            <MensagemAuth
              tipo="erro"

              titulo="Não foi possível continuar"

              mensagem={mensagemErro.mensagem}

              requestId={mensagemErro.requestId}

              tema="cliente"
            />

          </div>
        )}

        {mensagem && !mensagemErro && (
          <div className="mb-5">

            <MensagemAuth
              tipo={mensagem.tipo}

              titulo={mensagem.titulo}

              mensagem={mensagem.mensagem}

              tema="cliente"
            />

          </div>
        )}

        {/* ===============================================
            AÇÕES DE VERIFICAÇÃO
        =============================================== */}

        <div
          aria-busy={ocupado}

          className="space-y-3"
        >

          {/* VERIFICAR E-MAIL */}

          <BotaoAuth
            type="button"

            variante="primario"

            tamanho="medio"

            tema="cliente"

            icone={RefreshCw}

            carregando={operacao === "verificar"}

            textoCarregando="Verificando confirmação..."

            disabled={!podeVerificar}

            onClick={handleVerificarEmail}

            larguraTotal
          >
            Já confirmei meu e-mail
          </BotaoAuth>

          {/* REENVIAR E-MAIL */}

          <BotaoAuth
            type="button"

            variante="secundario"

            tamanho="medio"

            tema="cliente"

            icone={Send}

            carregando={operacao === "reenviar"}

            textoCarregando="Reenviando e-mail..."

            disabled={
              !podeVerificar ||
              segundosRestantes > 0
            }

            onClick={handleReenviarEmail}

            larguraTotal
          >
            Reenviar e-mail de confirmação
          </BotaoAuth>

          {/* CONTADOR DE REENVIO */}

          {segundosRestantes > 0 && (
            <div
              className="
                flex
                items-center
                justify-center
                gap-2
                py-2
                text-xs
                text-[#6f686b]
              "
            >

              <Clock3
                size={15}
                aria-hidden="true"
              />

              <span>
                Novo reenvio disponível em{" "}

                <strong
                  className="
                    font-semibold
                    tabular-nums
                    text-[#b91f52]
                  "
                >
                  {segundosRestantes}s
                </strong>
              </span>

            </div>
          )}

        </div>

        {/* ===============================================
            ORIENTAÇÃO COMPLEMENTAR
        =============================================== */}

        <p
          className="
            mt-5
            text-center
            text-xs
            leading-6
            text-[#6f686b]
          "
        >
          Não encontrou a mensagem?
          Verifique também a pasta de spam
          ou lixo eletrônico.
        </p>

        {/* ===============================================
            ENCERRAR SESSÃO
        =============================================== */}

        <div
          className="
            mt-8
            border-t
            border-[#eae6e4]
            pt-6
          "
        >

          <BotaoAuth
            type="button"

            variante="terciario"

            tamanho="medio"

            tema="cliente"

            icone={LogOut}

            carregando={operacao === "logout"}

            textoCarregando="Encerrando sessão..."

            disabled={ocupado}

            onClick={handleLogout}

            larguraTotal
          >
            Sair e voltar para o login
          </BotaoAuth>

        </div>

        {/* ===============================================
            INFORMAÇÃO DE SEGURANÇA
        =============================================== */}

        <div
          className="
            mt-5
            flex
            items-center
            justify-center
            gap-2
            text-xs
            text-[#6f686b]
          "
        >

          <ShieldCheck
            size={16}

            aria-hidden="true"

            className="shrink-0 text-[#b91f52]"
          />

          <span>
            A confirmação ajuda a proteger sua conta.
          </span>

        </div>

      </div>
    </AuthLayoutCliente>
  );
}