
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface AuthLayoutProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
}

export default function AuthLayout({
  children,
  title = "Sua intimidade, seu espaço.",
  subtitle = "Descubra uma nova forma de cuidar de você, com liberdade, acolhimento e bem-estar.",
}: AuthLayoutProps) {
  return (
    <main className="min-h-screen bg-white">

      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">

        {/* LADO INSTITUCIONAL */}
        <section className="relative hidden flex-col justify-between overflow-hidden bg-[#faf7f5] p-10 lg:flex xl:p-16">

          {/* Logo */}
          <Link to="/" aria-label="Voltar para a página inicial">
            <img
              src="/inniger-logo.png"
              alt="Inniger"
              className="h-auto w-40 object-contain"
            />
          </Link>

          {/* Conteúdo */}
          <div className="relative z-10 my-auto max-w-lg py-16">

            <span className="mb-5 block text-xs font-bold tracking-[0.2em] text-[#b91f52]">
              EDUCATIVA · INCLUSIVA · ACOLHEDORA
            </span>

            <h1 className="mb-6 text-4xl leading-tight font-medium tracking-tight text-[#1a1719] xl:text-5xl">
              {title}
            </h1>

            <p className="max-w-md text-base leading-8 text-[#6f686b]">
              {subtitle}
            </p>

            {/* Elemento visual */}
            <div className="mt-12 h-48 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-[#f9dce5] via-[#f5b5c8] to-[#e989a7]">

              <img
                src="/login-img.png"
                alt="Mulher em um ambiente de acolhimento e autocuidado."
                className="h-full w-full object-cover  object-[center_25%]"
              />

            </div>

          </div>

          {/* Rodapé */}
          <p className="text-xs text-[#8a7c81]">
            © {new Date().getFullYear()} INNIGER. Todos os direitos reservados.
          </p>

        </section>

        {/* LADO DO FORMULÁRIO */}
        <section className="flex min-h-screen flex-col px-6 py-8 sm:px-10 lg:px-16">

          {/* Logo mobile */}
          <div className="mb-12 lg:hidden">
            <Link to="/" aria-label="Voltar para a página inicial">
              <img
                src="/inniger-logo.png"
                alt="Inniger"
                className="h-auto w-32 object-contain"
              />
            </Link>
          </div>

          {/* Conteúdo central */}
          <div className="flex flex-1 items-center justify-center">

            <div className="w-full max-w-md">

              {children}

            </div>

          </div>

          {/* Rodapé */}
          <footer className="pt-10 text-center">

            <p className="text-xs text-[#999094]">
              Ao continuar, você concorda com nossos{" "}
              <Link
                to="/termos"
                className="font-medium text-[#b91f52] hover:underline"
              >
                Termos de Uso
              </Link>{" "}
              e{" "}
              <Link
                to="/privacidade"
                className="font-medium text-[#b91f52] hover:underline"
              >
                Política de Privacidade
              </Link>.
            </p>

          </footer>

        </section>

      </div>

    </main>
  );
}
