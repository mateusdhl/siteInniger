import { useId } from "react";

import {
  Mail,
  CircleAlert,
} from "lucide-react";

/* =========================================================
   INNIGER - CAMPO DE E-MAIL
========================================================= */

/* =========================================================
   TIPOS DO COMPONENTE
========================================================= */

export type TemaCampoAuth =
  | "cliente"
  | "administrador";

/* =========================================================
   PROPRIEDADES
========================================================= */

interface CampoEmailProps {
  id?: string;

  name?: string;

  label?: string;

  value: string;

  onChange: (valor: string) => void;

  onBlur?: () => void;

  placeholder?: string;

  erro?: string;

  descricao?: string;

  disabled?: boolean;

  required?: boolean;

  autoFocus?: boolean;

  autoComplete?: "email" | "username";

  tema?: TemaCampoAuth;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function CampoEmail({
  id,

  name = "email",

  label = "E-mail",

  value,

  onChange,

  onBlur,

  placeholder = "Digite seu e-mail",

  erro,

  descricao,

  disabled = false,

  required = true,

  autoFocus = false,

  autoComplete = "email",

  tema = "cliente",
}: CampoEmailProps) {
  /* =======================================================
     IDENTIFICADORES DE ACESSIBILIDADE
  ======================================================= */

  const idGerado = useId();

  const campoId = id ?? `email-${idGerado}`;

  const erroId = `${campoId}-erro`;

  const descricaoId = `${campoId}-descricao`;

  const possuiErro = Boolean(erro);

  const temaAdmin = tema === "administrador";

  const descritoPor = [
    descricao ? descricaoId : null,

    possuiErro ? erroId : null,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  /* =======================================================
     ESTILIZAÇÃO DO LABEL
  ======================================================= */

  const classeLabel = temaAdmin
    ? "text-[#F2EDE6]"
    : "text-[#292124]";

  /* =======================================================
     ESTILIZAÇÃO DO CAMPO
  ======================================================= */

  const classeCampo = temaAdmin
    ? `
      bg-[#201A1D]
      text-[#F2EDE6]
      placeholder:text-[#A6989F]
    `
    : `
      bg-white
      text-[#292124]
      placeholder:text-[#85777E]
    `;

  /* =======================================================
     ESTILIZAÇÃO DA BORDA
  ======================================================= */

  const classeBorda = possuiErro
    ? `
      border-red-500
      focus:border-red-500
      focus:ring-red-500/20
    `
    : temaAdmin
      ? `
        border-[#55434B]
        hover:border-[#82616E]
        focus:border-[#FF2970]
        focus:ring-[#FF2970]/20
      `
      : `
        border-[#D6CED1]
        hover:border-[#A9949D]
        focus:border-[#5C1521]
        focus:ring-[#5C1521]/15
      `;

  /* =======================================================
     ESTILIZAÇÃO DO ÍCONE
  ======================================================= */

  const classeIcone = possuiErro
    ? temaAdmin
      ? "text-red-400"
      : "text-red-600"
    : temaAdmin
      ? "text-[#A6989F]"
      : "text-[#96868D]";

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <div className="flex w-full flex-col gap-2">

      {/* LABEL */}

      <label
        htmlFor={campoId}
        className={`
          text-sm
          font-medium
          leading-relaxed
          ${classeLabel}
        `}
      >
        {label}

        {required && (
          <span
            aria-hidden="true"
            className="ml-1 text-[#FF2970]"
          >
            *
          </span>
        )}
      </label>

      {/* CAMPO DE E-MAIL */}

      <div className="relative w-full">

        {/* ÍCONE */}

        <div
          aria-hidden="true"
          className={`
            pointer-events-none
            absolute
            inset-y-0
            left-4
            flex
            items-center
            ${classeIcone}
          `}
        >
          <Mail
            size={19}
            strokeWidth={1.7}
          />
        </div>

        {/* INPUT */}

        <input
          id={campoId}

          name={name}

          type="email"

          inputMode="email"

          value={value}

          onChange={(evento) =>
            onChange(evento.target.value)
          }

          onBlur={onBlur}

          placeholder={placeholder}

          autoComplete={autoComplete}

          autoCapitalize="none"

          autoCorrect="off"

          spellCheck={false}

          maxLength={254}

          disabled={disabled}

          required={required}

          autoFocus={autoFocus}

          aria-invalid={possuiErro}

          aria-describedby={descritoPor}

          className={`
            block
            min-h-[52px]
            w-full
            rounded-xl
            border
            py-3.5
            pl-12
            pr-4
            text-base
            font-normal
            outline-none
            transition-colors
            duration-200
            focus:ring-2
            disabled:cursor-not-allowed
            disabled:opacity-50
            motion-reduce:transition-none
            ${classeCampo}
            ${classeBorda}
          `}
        />
      </div>

      {/* DESCRIÇÃO AUXILIAR */}

      {descricao && (
        <p
          id={descricaoId}
          className={`
            text-xs
            leading-relaxed
            ${
              temaAdmin
                ? "text-[#B9AAB0]"
                : "text-[#75676D]"
            }
          `}
        >
          {descricao}
        </p>
      )}

      {/* MENSAGEM DE ERRO */}

      {possuiErro && (
        <div
          id={erroId}
          role="alert"
          className={`
            flex
            items-start
            gap-1.5
            text-xs
            font-medium
            leading-relaxed
            ${
              temaAdmin
                ? "text-red-400"
                : "text-red-600"
            }
          `}
        >
          <CircleAlert
            aria-hidden="true"
            size={14}
            strokeWidth={2}
            className="mt-0.5 shrink-0"
          />

          <span>
            {erro}
          </span>
        </div>
      )}
    </div>
  );
}