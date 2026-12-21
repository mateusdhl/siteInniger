import type { ReactNode } from "react";

import { Link } from "react-router-dom";

import {
  ShieldCheck,
  ShieldAlert,
  LockKeyhole,
  ArrowLeft,
} from "lucide-react";

/* =========================================================
   INNIGER - LAYOUT DE AUTENTICAÇÃO ADMINISTRATIVA
========================================================= */

interface AuthLayoutAdminProps {
  children: ReactNode;

  title?: string;

  subtitle?: string;

  mostrarVoltar?: boolean;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function AuthLayoutAdmin({
  children,

  title = "Controle e segurança.",

  subtitle = "Ambiente exclusivo para a gestão administrativa da Inniger.",

  mostrarVoltar = true,
}: AuthLayoutAdminProps) {

  return (
    <main
      className="
        min-h-dvh
        bg-[#141012]
        text-[#f2ede6]
        lg:grid
        lg:grid-cols-[44%_56%]
      "
    >

      {/* ===============================================
          PAINEL LATERAL - DESKTOP
      =============================================== */}

      <aside
        className="
          relative
          sticky
          top-0
          hidden
          h-dvh
          flex-col
          justify-between
          overflow-hidden
          border-r
          border-[#382b31]
          bg-[#201419]
          p-10
          lg:flex
          xl:p-14
        "
      >

        {/* =============================================
            FUNDO DECORATIVO
        ============================================= */}

        <div
          aria-hidden="true"

          className="
            pointer-events-none
            absolute
            inset-0
            bg-linear-to-br
            from-[#301722]
            via-[#201419]
            to-[#141012]
          "
        />

        <div
          aria-hidden="true"

          className="
            pointer-events-none
            absolute
            -right-40
            -top-40
            h-96
            w-96
            rounded-full
            bg-[#ff2970]/10
            blur-[120px]
          "
        />

        <div
          aria-hidden="true"

          className="
            pointer-events-none
            absolute
            -bottom-40
            -left-40
            h-96
            w-96
            rounded-full
            bg-[#ff2970]/5
            blur-[100px]
          "
        />

        {/* =============================================
            IDENTIDADE VISUAL
        ============================================= */}

        <div className="relative z-10">

          <img
            src="/inniger-logo.png"

            alt="Inniger"

            className="
              h-auto
              w-44
              object-contain
              xl:w-52
            "
          />

          <p
            className="
              mt-5
              text-xs
              font-semibold
              uppercase
              tracking-[0.35em]
              text-[#ff2970]
            "
          >
            Administração
          </p>

        </div>

        {/* =============================================
            ELEMENTO VISUAL DE SEGURANÇA
        ============================================= */}

        <div
          aria-hidden="true"

          className="
            relative
            z-10
            flex
            min-h-56
            flex-1
            items-center
            justify-center
          "
        >

          <div
            className="
              relative
              flex
              h-56
              w-56
              items-center
              justify-center
              xl:h-72
              xl:w-72
            "
          >

            {/* CÍRCULO EXTERNO */}

            <div
              className="
                absolute
                inset-0
                rounded-full
                border
                border-[#ff2970]/10
              "
            />

            {/* CÍRCULO INTERMEDIÁRIO */}

            <div
              className="
                absolute
                inset-[15%]
                rounded-full
                border
                border-[#ff2970]/15
              "
            />

            {/* CÍRCULO INTERNO */}

            <div
              className="
                absolute
                inset-[29%]
                rounded-full
                border
                border-[#ff2970]/25
                bg-[#ff2970]/5
              "
            />

            {/* ESCUDO */}

            <ShieldCheck
              size={76}

              strokeWidth={1.2}

              className="
                relative
                text-[#ff2970]
                drop-shadow-[0_0_20px_rgba(255,41,112,0.25)]
              "
            />

          </div>

        </div>

        {/* =============================================
            TEXTO INSTITUCIONAL
        ============================================= */}

        <div className="relative z-10">

          <div
            className="
              mb-6
              h-0.5
              w-12
              bg-[#ff2970]
            "
          />

          <p
            className="
              mb-5
              max-w-lg
              text-4xl
              font-semibold
              leading-tight
              tracking-tight
              text-[#f2ede6]
              xl:text-5xl
              2xl:text-6xl
            "
          >
            {title}
          </p>

          <p
            className="
              max-w-md
              text-sm
              leading-7
              text-[#b4a4ac]
              xl:text-base
            "
          >
            {subtitle}
          </p>

          <div
            className="
              mt-8
              border-t
              border-[#55434b]/50
              pt-6
            "
          >

            <p
              className="
                text-[10px]
                font-medium
                uppercase
                tracking-[0.2em]
                text-[#b4a4ac]
              "
            >
              Inniger — Gestão administrativa
            </p>

          </div>

        </div>

      </aside>

      {/* ===============================================
          ÁREA DE AUTENTICAÇÃO
      =============================================== */}

      <section
        className="
          flex
          min-h-dvh
          min-w-0
          flex-col
          bg-[#141012]
          px-6
          sm:px-10
          lg:px-14
          xl:px-20
        "
      >

        {/* =============================================
            CABEÇALHO
        ============================================= */}

        <header
          className="
            mx-auto
            flex
            min-h-20
            w-full
            max-w-115
            items-center
            justify-between
            gap-4
            py-5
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
                text-xs
                font-medium
                text-[#b4a4ac]
                transition-colors
                duration-200
                hover:text-[#f2ede6]
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-[#ff2970]
                motion-reduce:transition-none
                sm:text-sm
              "
            >

              <ArrowLeft
                size={17}

                strokeWidth={1.8}

                aria-hidden="true"
              />

              Voltar para a loja

            </Link>
          )}

          {/* IDENTIFICAÇÃO DO AMBIENTE */}

          <div
            className="
              ml-auto
              flex
              shrink-0
              items-center
              gap-2
              rounded-md
              border
              border-[#55434b]
              bg-[#201a1d]
              px-3
              py-2
            "
          >

            <LockKeyhole
              size={13}

              aria-hidden="true"

              className="text-[#ff2970]"
            />

            <span
              className="
                text-[10px]
                font-semibold
                uppercase
                tracking-wider
                text-[#b4a4ac]
              "
            >
              Acesso restrito
            </span>

          </div>

        </header>

        {/* =============================================
            CONTEÚDO CENTRAL
        ============================================= */}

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

            {/* =========================================
                IDENTIDADE VISUAL - MOBILE
            ========================================= */}

            <div
              className="
                mb-10
                flex
                flex-col
                items-center
                lg:hidden
              "
            >

              <img
                src="/inniger-logo.png"

                alt="Inniger"

                className="
                  h-auto
                  w-40
                  object-contain
                  sm:w-48
                "
              />

              <p
                className="
                  mt-4
                  text-[10px]
                  font-semibold
                  uppercase
                  tracking-[0.35em]
                  text-[#ff2970]
                "
              >
                Administração
              </p>

            </div>

            {/* =========================================
                CONTEÚDO DA PÁGINA

                LoginAdmin
                RecuperarSenhaAdmin
                Futuras etapas de MFA
            ========================================= */}

            {children}

            {/* =========================================
                AVISO DE ACESSO RESTRITO
            ========================================= */}

            <div
              className="
                mt-8
                flex
                items-start
                gap-3
                rounded-xl
                border
                border-[#55434b]/60
                bg-[#201a1d]
                p-4
              "
            >

              <ShieldAlert
                size={20}

                strokeWidth={1.7}

                aria-hidden="true"

                className="
                  mt-0.5
                  shrink-0
                  text-[#ff2970]
                "
              />

              <div>

                <p
                  className="
                    mb-1
                    text-xs
                    font-semibold
                    text-[#f2ede6]
                  "
                >
                  Ambiente administrativo
                </p>

                <p
                  className="
                    text-xs
                    leading-6
                    text-[#b4a4ac]
                  "
                >
                  O acesso é destinado exclusivamente
                  a administradores autorizados.
                  Não compartilhe suas credenciais.
                </p>

              </div>

            </div>

          </div>

        </div>

        {/* =============================================
            RODAPÉ
        ============================================= */}

        <footer
          className="
            mx-auto
            w-full
            max-w-115
            border-t
            border-[#382b31]
            py-6
          "
        >

          <div
            className="
              flex
              items-center
              justify-center
              gap-2
            "
          >

            <ShieldCheck
              size={16}

              strokeWidth={1.7}

              aria-hidden="true"

              className="text-[#ff2970]"
            />

            <p
              className="
                text-xs
                font-medium
                text-[#b4a4ac]
              "
            >
              Acesso exclusivo a administradores.
            </p>

          </div>

          <p
            className="
              mt-3
              text-center
              text-[10px]
              leading-5
              text-[#9b9095]
            "
          >
            © {new Date().getFullYear()} Inniger.
            Todos os direitos reservados.
          </p>

        </footer>

      </section>

    </main>
  );
}