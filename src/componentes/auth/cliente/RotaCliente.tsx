import {
  Navigate,
  Outlet,
} from "react-router-dom";

import {
  LoaderCircle,
  ShieldAlert,
  LogOut,
} from "lucide-react";

import { useState, useRef } from "react";

import { useAuth } from "../../../hooks/useAuth";

import BotaoAuth from "../compartilhados/BotaoAuth";

import MensagemAuth from "../compartilhados/MensagemAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - PROTEÇÃO DAS ROTAS DO CLIENTE
========================================================= */

export default function RotaCliente() {
  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    inicializando,
    carregando,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS LOCAIS
  ======================================================= */

  const [saindo, setSaindo] =
    useState(false);

  const [erroLogout, setErroLogout] =
    useState<ErroAutenticacao | null>(null);

  const saindoRef = useRef(false);

  /* =======================================================
     ENCERRAR SESSÃO
  ======================================================= */

  async function handleLogout() {
    if (
      saindoRef.current ||
      carregando
    ) {
      return;
    }

    saindoRef.current = true;

    setSaindo(true);
    setErroLogout(null);

    try {
      const resultado = await logout();

      if (!resultado.sucesso) {
        setErroLogout(resultado.erro);
      }

    } catch (erro: unknown) {
      setErroLogout(
        tratarErroAuth(
          erro,
          "logout",
        ),
      );

    } finally {
      saindoRef.current = false;

      setSaindo(false);
    }
  }

  /* =======================================================
     1. AGUARDAR VALIDAÇÃO DA SESSÃO
  ======================================================= */

  if (
    inicializando ||
    carregando ||
    saindo ||
    estado.status === "inicializando" ||
    estado.status === "validando"
  ) {
    return (
      <main
        className="
          flex
          min-h-dvh
          items-center
          justify-center
          bg-white
          px-6
        "
      >
        <div
          role="status"

          aria-live="polite"

          className="
            flex
            w-full
            max-w-sm
            flex-col
            items-center
            text-center
          "
        >

          {/* LOGOTIPO */}

          <img
            src="/inniger-logo.png"

            alt="Inniger"

            className="
              mb-10
              h-auto
              w-40
              object-contain
            "
          />

          {/* CARREGAMENTO */}

          <LoaderCircle
            size={38}

            strokeWidth={1.8}

            aria-hidden="true"

            className="
              mb-5
              animate-spin
              text-[#b91f52]
              motion-reduce:animate-none
            "
          />

          <h1
            className="
              mb-2
              text-xl
              font-semibold
              text-[#1a1719]
            "
          >
            {saindo
              ? "Encerrando sessão"
              : "Validando seu acesso"}
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#6f686b]
            "
          >
            Aguarde enquanto verificamos
            sua sessão.
          </p>

        </div>
      </main>
    );
  }

  /* =======================================================
     2. USUÁRIO NÃO AUTENTICADO
  ======================================================= */

  if (estado.status === "nao_autenticado") {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  /* =======================================================
     3. E-MAIL PENDENTE DE VERIFICAÇÃO
  ======================================================= */

  if (estado.status === "email_pendente") {
    return (
      <Navigate
        to="/verificar-email"
        replace
      />
    );
  }

  /* =======================================================
     4. SESSÃO AUTENTICADA
  ======================================================= */

  if (estado.status === "autenticado") {

    /* IMPEDIR ACESSO DE ADMINISTRADORES */

    if (
      estado.usuario.perfil === "administrador"
    ) {
      return (
        <Navigate
          to="/"
          replace
        />
      );
    }

    /* EXIGIR CONFIRMAÇÃO DO E-MAIL */

    if (
      estado.usuario.perfil === "cliente" &&
      !estado.usuario.emailVerificado
    ) {
      return (
        <Navigate
          to="/verificar-email"
          replace
        />
      );
    }

    /* LIBERAR ACESSO DO CLIENTE */

    if (
      estado.usuario.perfil === "cliente" &&
      estado.usuario.emailVerificado
    ) {
      return <Outlet />;
    }
  }

  /* =======================================================
     5. ACESSO NEGADO OU SESSÃO INVÁLIDA

     Qualquer estado não autorizado permanece bloqueado.
  ======================================================= */

  const erroSessao =
    estado.status === "erro" ||
    estado.status === "acesso_negado"
      ? estado.erro
      : null;

  const mensagemErro =
    erroLogout ?? erroSessao;

  return (
    <main
      className="
        flex
        min-h-dvh
        items-center
        justify-center
        bg-[#faf8f9]
        px-6
        py-12
      "
    >

      <section
        className="
          w-full
          max-w-md
          rounded-2xl
          border
          border-[#eae6e4]
          bg-white
          p-6
          shadow-sm
          sm:p-10
        "
      >

        {/* LOGOTIPO */}

        <img
          src="/inniger-logo.png"

          alt="Inniger"

          className="
            mx-auto
            mb-8
            h-auto
            w-40
            object-contain
          "
        />

        {/* ÍCONE DE SEGURANÇA */}

        <div
          className="
            mx-auto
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
          <ShieldAlert
            size={32}

            strokeWidth={1.7}

            aria-hidden="true"
          />
        </div>

        {/* CABEÇALHO */}

        <div className="mb-6 text-center">

          <h1
            className="
              mb-3
              text-2xl
              font-semibold
              tracking-tight
              text-[#1a1719]
            "
          >
            Acesso indisponível
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#6f686b]
            "
          >
            Não foi possível validar seu acesso.
            Por segurança, encerre sua sessão
            e realize uma nova autenticação.
          </p>

        </div>

        {/* MENSAGEM DE ERRO */}

        {mensagemErro && (
          <div className="mb-6">

            <MensagemAuth
              tipo="erro"

              titulo="Falha na autenticação"

              mensagem={mensagemErro.mensagem}

              requestId={mensagemErro.requestId}

              tema="cliente"
            />

          </div>
        )}

        {/* ENCERRAR SESSÃO */}

        <BotaoAuth
          type="button"

          variante="primario"

          tamanho="medio"

          tema="cliente"

          icone={LogOut}

          carregando={saindo}

          textoCarregando="Encerrando sessão..."

          disabled={carregando}

          onClick={handleLogout}

          larguraTotal
        >
          Sair e voltar para o login
        </BotaoAuth>

        {/* INFORMAÇÃO COMPLEMENTAR */}

        <p
          className="
            mt-6
            text-center
            text-xs
            leading-6
            text-[#6f686b]
          "
        >
          Inniger — Segurança e respeito
          à sua privacidade.
        </p>

      </section>
    </main>
  );
}