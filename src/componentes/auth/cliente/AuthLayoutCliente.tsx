import type { ReactNode } from "react";

import { Link } from "react-router-dom";

import {
  ArrowLeft,
  ShieldCheck,
} from "lucide-react";

/* =========================================================
   INNIGER - LAYOUT DE AUTENTICAÇÃO DO CLIENTE
========================================================= */

/* =========================================================
   PROPRIEDADES
========================================================= */

interface AuthLayoutClienteProps {
  children: ReactNode;

  title?: string;

  subtitle?: string;

  mostrarVoltar?: boolean;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function AuthLayoutCliente({
  children,

  title = "Sua intimidade, seu espaço.",

  subtitle = "Entre na sua conta e continue sua experiência de bem-estar e liberdade.",

  mostrarVoltar = true,
}: AuthLayoutClienteProps) {
  return (
    <main
      className="
        min-h-dvh
        w-full
        bg-white
        text-[#1a1719]
        lg:grid
        lg:grid-cols-[46%_54%]
      "
    >

      {/* ===================================================
          PAINEL VISUAL - DESKTOP
      =================================================== */}

      <aside
        className="
          relative
          hidden
          min-h-dvh
          overflow-hidden
          bg-[#3d0c12]
          lg:sticky
          lg:top-0
          lg:flex
          lg:h-dvh
          lg:flex-col
          lg:justify-between
        "
      >

        {/* IMAGEM DE FUNDO */}

        <img
          src="/login-img.webp"

          alt=""

          aria-hidden="true"

          className="
            absolute
            inset-0
            h-full
            w-full
            object-cover
            object-center
          "
        />

        {/* CAMADA DE ESCURECIMENTO */}

        <div
          aria-hidden="true"
          className="
            absolute
            inset-0
            bg-black/25
          "
        />

        {/* GRADIENTE PARA LEGIBILIDADE */}

        <div
          aria-hidden="true"
          className="
            absolute
            inset-0
            bg-linear-to-t
            from-black/85
            via-black/15
            to-black/40
          "
        />

        {/* LOGOTIPO */}

        <div
          className="
            relative
            z-10
            px-10
            pt-10
            xl:px-14
            xl:pt-12
          "
        >
          <Link
            to="/"

            aria-label="Inniger - Página inicial"

            className="
              inline-flex
              rounded-md
              outline-none
              focus-visible:ring-2
              focus-visible:ring-white
            "
          >
            <img
              src="/inniger-logo.png"

              alt="Inniger"

              className="
                block
                h-auto
                w-44
                object-contain
                xl:w-52
              "
            />
          </Link>
        </div>

        {/* CONTEÚDO INSTITUCIONAL */}

        <div
          className="
            relative
            z-10
            px-10
            pb-12
            xl:px-14
            xl:pb-14
          "
        >

          {/* LINHA DECORATIVA */}

          <div
            aria-hidden="true"
            className="
              mb-6
              h-0.5
              w-12
              bg-[#b91f52]
            "
          />

          {/* TÍTULO */}

          <p
            className="
              mb-5
              max-w-xl
              text-4xl
              font-semibold
              leading-[1.15]
              tracking-tight
              text-white
              xl:text-5xl
              2xl:text-6xl
            "
          >
            {title}
          </p>

          {/* SUBTÍTULO */}

          <p
            className="
              max-w-md
              text-sm
              font-normal
              leading-7
              text-white/80
              xl:text-base
            "
          >
            {subtitle}
          </p>

          {/* IDENTIDADE DA MARCA */}

          <div
            className="
              mt-10
              border-t
              border-white/20
              pt-6
            "
          >
            <p
              className="
                text-[10px]
                font-medium
                uppercase
                tracking-[0.25em]
                text-white/70
              "
            >
              Inniger — Bem-estar e liberdade
            </p>
          </div>
        </div>
      </aside>

      {/* ===================================================
          ÁREA DE AUTENTICAÇÃO
      =================================================== */}

      <section
        className="
          relative
          flex
          min-h-dvh
          min-w-0
          flex-col
          bg-white
          px-6
          sm:px-10
          lg:px-14
          xl:px-20
        "
      >

        {/* =================================================
            CABEÇALHO
        ================================================= */}

        <header
          className="
            mx-auto
            flex
            w-full
            max-w-115
            items-center
            justify-between
            gap-4
            py-7
            sm:py-9
          "
        >

          {/* VOLTAR PARA A LOJA */}

          {mostrarVoltar && (
            <Link
              to="/"

              className="
                inline-flex
                items-center
                gap-2
                rounded-sm
                text-sm
                font-medium
                text-[#6f686b]
                outline-none
                transition-colors
                duration-200
                hover:text-[#b91f52]
                focus-visible:ring-2
                focus-visible:ring-[#b91f52]
                focus-visible:ring-offset-4
                motion-reduce:transition-none
              "
            >
              <ArrowLeft
                aria-hidden="true"
                size={17}
                strokeWidth={1.8}
              />

              <span>
                Voltar para a loja
              </span>
            </Link>
          )}

        </header>

        {/* =================================================
            CONTEÚDO CENTRAL
        ================================================= */}

        <div
          className="
            flex
            flex-1
            items-center
            justify-center
            py-8
            sm:py-12
          "
        >
          <div
            className="
              w-full
              max-w-115
            "
          >

            {/* LOGOTIPO - MOBILE */}

            <div
              className="
                mb-10
                flex
                justify-center
                lg:hidden
              "
            >
              <Link
                to="/"

                aria-label="Inniger - Página inicial"

                className="
                  rounded-md
                  outline-none
                  focus-visible:ring-2
                  focus-visible:ring-[#b91f52]
                  focus-visible:ring-offset-4
                "
              >
                <img
                  src="/inniger-logo.png"

                  alt="Inniger"

                  className="
                    block
                    h-auto
                    w-40
                    object-contain
                    sm:w-48
                  "
                />
              </Link>
            </div>

            {/* CONTEÚDO DA PÁGINA */}

            {children}

          </div>
        </div>

        {/* =================================================
            RODAPÉ
        ================================================= */}

        <footer
          className="
            mx-auto
            w-full
            max-w-115
            pb-7
            pt-6
            sm:pb-9
          "
        >

          {/* PRIVACIDADE */}

          <div
            className="
              flex
              items-center
              justify-center
              gap-2
              text-xs
              leading-relaxed
              text-[#6f686b]
            "
          >
            <ShieldCheck
              aria-hidden="true"
              size={15}
              strokeWidth={1.7}
              className="shrink-0"
            />

            <span>
              Respeito à sua privacidade.
            </span>
          </div>

          {/* DIREITOS AUTORAIS */}

          <p
            className="
              mt-3
              text-center
              text-[11px]
              leading-relaxed
              text-[#85777e]
            "
          >
            © {new Date().getFullYear()} INNIGER.
            Todos os direitos reservados.
          </p>

        </footer>
      </section>
    </main>
  );
}