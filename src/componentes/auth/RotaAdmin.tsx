
import { useEffect, useState } from "react";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import { onIdTokenChanged } from "firebase/auth";

import { auth } from "../../firebase";

/* =========================================================
   TIPAGEM
========================================================= */

type StatusAutenticacao =
  | "carregando"
  | "naoAutenticado"
  | "semPermissao"
  | "autorizado"
  | "erro";

/* =========================================================
   COMPONENTE DE PROTEÇÃO ADMINISTRATIVA
========================================================= */

export default function RotaAdmin() {
  const location = useLocation();

  const [status, setStatus] =
    useState<StatusAutenticacao>("carregando");

  /* =======================================================
     MONITORAR AUTENTICAÇÃO
  ======================================================= */

  useEffect(() => {
    let ativo = true;
    let verificacao = 0;

    const unsubscribe = onIdTokenChanged(
      auth,

      async (usuario) => {
        const verificacaoAtual = ++verificacao;

        if (!ativo) return;

        if (!usuario) {
          setStatus("naoAutenticado");
          return;
        }

        setStatus("carregando");

        try {
          const token = await usuario.getIdTokenResult();

          if (
            !ativo ||
            verificacaoAtual !== verificacao
          ) {
            return;
          }

          const administrador =
            token.claims.admin === true;

          if (!administrador) {
            setStatus("semPermissao");
            return;
          }

          setStatus("autorizado");

        } catch (error) {

          if (
            !ativo ||
            verificacaoAtual !== verificacao
          ) {
            return;
          }

          console.error(
            "Erro ao verificar administrador:",
            error
          );

          setStatus("erro");
        }
      }
    );

    /* LIMPAR OBSERVADOR */

    return () => {
      ativo = false;
      unsubscribe();
    };

  }, []);

  /* =======================================================
     CARREGAMENTO
  ======================================================= */

  if (status === "carregando") {
    return (
      <main
        className="
          flex min-h-screen items-center
          justify-center bg-[#faf7f5] px-5
        "
      >
        <div
          role="status"
          className="
            flex flex-col items-center
            gap-5 text-center
          "
        >
          <div
            className="
              h-12 w-12 animate-spin
              rounded-full border-4
              border-[#eae6e4]
              border-t-[#b91f52]
            "
          />

          <h2
            className="
              text-lg font-semibold
              text-[#1a1719]
            "
          >
            Verificando acesso
          </h2>

          <p className="text-sm text-[#6f686b]">
            Aguarde enquanto verificamos suas permissões.
          </p>
        </div>
      </main>
    );
  }

  /* =======================================================
     USUÁRIO NÃO AUTENTICADO
  ======================================================= */

  if (status === "naoAutenticado") {
    return (
      <Navigate
        to="/login"
        state={{ from: location }}
        replace
      />
    );
  }

  /* =======================================================
     USUÁRIO SEM PERMISSÃO
  ======================================================= */

  if (status === "semPermissao") {
    return (
      <main
        className="
          flex min-h-screen items-center
          justify-center bg-[#faf7f5] px-5
        "
      >
        <section
          className="
            w-full max-w-md rounded-3xl
            border border-[#eae6e4]
            bg-white p-8 text-center
            shadow-sm sm:p-10
          "
        >
          <div
            className="
              mx-auto mb-6 flex h-16 w-16
              items-center justify-center
              rounded-full bg-[#b91f52]/10
              text-[#b91f52]
            "
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-8 w-8"
              aria-hidden="true"
            >
              <rect
                x="3"
                y="11"
                width="18"
                height="11"
                rx="2"
              />

              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>

          <span
            className="
              text-xs font-bold uppercase
              tracking-widest text-[#b91f52]
            "
          >
            Erro 403
          </span>

          <h1
            className="
              mt-3 text-2xl font-bold
              text-[#1a1719]
            "
          >
            Acesso restrito
          </h1>

          <p
            className="
              mt-3 text-sm leading-relaxed
              text-[#6f686b]
            "
          >
            Sua conta não possui permissão para acessar
            o painel administrativo da Inniger.
          </p>

          <a
            href="/"
            className="
              mt-7 inline-flex w-full
              items-center justify-center
              rounded-xl bg-[#b91f52]
              px-6 py-3 text-sm font-semibold
              text-white transition
              hover:bg-[#92153e]
            "
          >
            Voltar para a loja
          </a>
        </section>
      </main>
    );
  }

  /* =======================================================
     ERRO NA VERIFICAÇÃO
  ======================================================= */

  if (status === "erro") {
    return (
      <main
        className="
          flex min-h-screen items-center
          justify-center bg-[#faf7f5] px-5
        "
      >
        <section
          className="
            w-full max-w-md rounded-2xl
            border border-[#eae6e4]
            bg-white p-8 text-center
          "
        >
          <h1 className="text-xl font-bold text-[#1a1719]">
            Não foi possível verificar seu acesso
          </h1>

          <p className="mt-3 text-sm text-[#6f686b]">
            Verifique sua conexão e tente novamente.
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="
              mt-6 w-full rounded-xl
              bg-[#b91f52] px-5 py-3
              text-sm font-semibold
              text-white transition
              hover:bg-[#92153e]
            "
          >
            Tentar novamente
          </button>
        </section>
      </main>
    );
  }

  /* =======================================================
     ADMINISTRADOR AUTORIZADO
  ======================================================= */

  return <Outlet />;
}
