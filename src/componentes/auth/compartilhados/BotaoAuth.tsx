import type {
  ReactNode,
  MouseEventHandler,
} from "react";

import {
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";

import type { TemaCampoAuth } from "./CampoEmail";

/* =========================================================
   INNIGER - BOTÃO DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   TIPOS
========================================================= */

export type VarianteBotaoAuth =
  | "primario"
  | "secundario"
  | "terciario";

export type TamanhoBotaoAuth =
  | "pequeno"
  | "medio"
  | "grande";

/* =========================================================
   PROPRIEDADES
========================================================= */

interface BotaoAuthProps {
  id?: string;

  children: ReactNode;

  type?: "button" | "submit" | "reset";

  variante?: VarianteBotaoAuth;

  tamanho?: TamanhoBotaoAuth;

  tema?: TemaCampoAuth;

  carregando?: boolean;

  textoCarregando?: string;

  disabled?: boolean;

  larguraTotal?: boolean;

  icone?: LucideIcon;

  posicaoIcone?: "esquerda" | "direita";

  ariaLabel?: string;

  onClick?: MouseEventHandler<HTMLButtonElement>;
}

/* =========================================================
   CONFIGURAÇÃO DOS TAMANHOS
========================================================= */

const CLASSES_TAMANHO: Record<
  TamanhoBotaoAuth,
  string
> = {
  pequeno: `
    min-h-[44px]
    px-4
    py-2.5
    text-sm
  `,

  medio: `
    min-h-[52px]
    px-5
    py-3.5
    text-sm
  `,

  grande: `
    min-h-[58px]
    px-6
    py-4
    text-base
  `,
};

/* =========================================================
   CONFIGURAÇÃO VISUAL - CLIENTE
========================================================= */

const CLASSES_CLIENTE: Record<
  VarianteBotaoAuth,
  string
> = {
  primario: `
    border-transparent
    bg-[#5C1521]
    text-white
    shadow-sm
    enabled:hover:bg-[#741C2C]
    enabled:active:bg-[#3D0C12]
    focus-visible:ring-[#5C1521]/40
  `,

  secundario: `
    border-[#5C1521]
    bg-transparent
    text-[#5C1521]
    enabled:hover:bg-[#5C1521]/5
    enabled:active:bg-[#5C1521]/10
    focus-visible:ring-[#5C1521]/40
  `,

  terciario: `
    border-transparent
    bg-transparent
    text-[#5C1521]
    enabled:hover:bg-[#5C1521]/5
    enabled:active:bg-[#5C1521]/10
    focus-visible:ring-[#5C1521]/40
  `,
};

/* =========================================================
   CONFIGURAÇÃO VISUAL - ADMINISTRADOR
========================================================= */

const CLASSES_ADMINISTRADOR: Record<
  VarianteBotaoAuth,
  string
> = {
  primario: `
    border-transparent
    bg-[#FF2970]
    text-[#151213]
    shadow-sm
    enabled:hover:bg-[#FF5089]
    enabled:active:bg-[#E91E63]
    focus-visible:ring-[#FF2970]/50
  `,

  secundario: `
    border-[#FF2970]
    bg-transparent
    text-[#FF2970]
    enabled:hover:bg-[#FF2970]/10
    enabled:active:bg-[#FF2970]/15
    focus-visible:ring-[#FF2970]/50
  `,

  terciario: `
    border-transparent
    bg-transparent
    text-[#F2EDE6]
    enabled:hover:bg-white/5
    enabled:active:bg-white/10
    focus-visible:ring-[#FF2970]/50
  `,
};

/* =========================================================
   COMPONENTE
========================================================= */

export default function BotaoAuth({
  id,

  children,

  type = "button",

  variante = "primario",

  tamanho = "medio",

  tema = "cliente",

  carregando = false,

  textoCarregando = "Aguarde...",

  disabled = false,

  larguraTotal = true,

  icone: Icone,

  posicaoIcone = "esquerda",

  ariaLabel,

  onClick,
}: BotaoAuthProps) {
  /* =======================================================
     ESTADO DO BOTÃO
  ======================================================= */

  const bloqueado =
    disabled || carregando;

  const temaAdmin =
    tema === "administrador";

  /* =======================================================
     ESTILIZAÇÃO
  ======================================================= */

  const classeVariante = temaAdmin
    ? CLASSES_ADMINISTRADOR[variante]
    : CLASSES_CLIENTE[variante];

  const classeTamanho =
    CLASSES_TAMANHO[tamanho];

  const classeLargura = larguraTotal
    ? "w-full"
    : "w-auto";

  const tamanhoIcone =
    tamanho === "pequeno"
      ? 16
      : tamanho === "grande"
        ? 20
        : 18;

  const classeCursor = carregando
    ? "cursor-wait"
    : disabled
      ? "cursor-not-allowed"
      : "cursor-pointer";

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <button
      id={id}

      type={type}

      disabled={bloqueado}

      aria-busy={carregando}

      aria-label={
        carregando
          ? textoCarregando
          : ariaLabel
      }

      onClick={onClick}

      className={`
        relative
        inline-flex
        items-center
        justify-center
        gap-2.5
        rounded-xl
        border
        font-semibold
        leading-relaxed
        text-center
        outline-none
        select-none
        transition-colors
        duration-200
        focus-visible:ring-2
        focus-visible:ring-offset-2
        disabled:opacity-50
        motion-reduce:transition-none
        ${
          temaAdmin
            ? "ring-offset-[#151213]"
            : "ring-offset-white"
        }
        ${classeVariante}
        ${classeTamanho}
        ${classeLargura}
        ${classeCursor}
      `}
    >

      {/* ESTADO DE CARREGAMENTO */}

      {carregando ? (
        <>
          <LoaderCircle
            aria-hidden="true"

            size={tamanhoIcone}

            strokeWidth={2}

            className="
              shrink-0
              animate-spin
              motion-reduce:animate-none
            "
          />

          <span className="min-w-0 break-words">
            {textoCarregando}
          </span>
        </>
      ) : (
        <>

          {/* ÍCONE À ESQUERDA */}

          {Icone &&
            posicaoIcone === "esquerda" && (
              <Icone
                aria-hidden="true"

                size={tamanhoIcone}

                strokeWidth={1.8}

                className="shrink-0"
              />
            )}

          {/* CONTEÚDO DO BOTÃO */}

          <span className="min-w-0 break-words">
            {children}
          </span>

          {/* ÍCONE À DIREITA */}

          {Icone &&
            posicaoIcone === "direita" && (
              <Icone
                aria-hidden="true"

                size={tamanhoIcone}

                strokeWidth={1.8}

                className="shrink-0"
              />
            )}
        </>
      )}
    </button>
  );
}