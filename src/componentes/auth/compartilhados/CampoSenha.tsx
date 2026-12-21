import { useId, useState } from "react";

import {
  LockKeyhole,
  Eye,
  EyeOff,
  CircleAlert,
  CircleCheck,
  Circle,
} from "lucide-react";

import type { TemaCampoAuth } from "./CampoEmail";

import {
  LIMITES_AUTH,
  verificarRequisitosSenha,
} from "../../../utils/validacaoAuth";

/* =========================================================
   INNIGER - CAMPO DE SENHA
========================================================= */

/* =========================================================
   PROPRIEDADES
========================================================= */

interface CampoSenhaProps {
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

  autoComplete?:
    | "current-password"
    | "new-password";

  mostrarRequisitos?: boolean;

  tema?: TemaCampoAuth;
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function CampoSenha({
  id,

  name = "senha",

  label = "Senha",

  value,

  onChange,

  onBlur,

  placeholder = "Digite sua senha",

  erro,

  descricao,

  disabled = false,

  required = true,

  autoFocus = false,

  autoComplete = "current-password",

  mostrarRequisitos = false,

  tema = "cliente",
}: CampoSenhaProps) {
  /* =======================================================
     ESTADOS
  ======================================================= */

  const [senhaVisivel, setSenhaVisivel] =
    useState(false);

  /* =======================================================
     IDENTIFICADORES DE ACESSIBILIDADE
  ======================================================= */

  const idGerado = useId();

  const campoId = id ?? `senha-${idGerado}`;

  const erroId = `${campoId}-erro`;

  const descricaoId = `${campoId}-descricao`;

  const requisitosId = `${campoId}-requisitos`;

  const possuiErro = Boolean(erro);

  const temaAdmin = tema === "administrador";

  const descritoPor = [
    descricao ? descricaoId : null,

    possuiErro ? erroId : null,

    mostrarRequisitos ? requisitosId : null,
  ]
    .filter(Boolean)
    .join(" ") || undefined;

  /* =======================================================
     REQUISITOS DA SENHA
  ======================================================= */

  const requisitos =
    verificarRequisitosSenha(value);

  const listaRequisitos = [
    {
      id: "comprimento-minimo",

      texto: `Mínimo de ${LIMITES_AUTH.senhaMinima} caracteres`,

      atendido: requisitos.comprimentoMinimo,
    },

    {
      id: "comprimento-maximo",

      texto: `Máximo de ${LIMITES_AUTH.senhaMaxima} caracteres`,

      atendido:
        value.length > 0 &&
        requisitos.comprimentoMaximo,
    },

    {
      id: "letra-maiuscula",

      texto: "Uma letra maiúscula",

      atendido: requisitos.letraMaiuscula,
    },

    {
      id: "letra-minuscula",

      texto: "Uma letra minúscula",

      atendido: requisitos.letraMinuscula,
    },

    {
      id: "numero",

      texto: "Um número",

      atendido: requisitos.numero,
    },

    {
      id: "caractere-especial",

      texto: "Um caractere especial",

      atendido: requisitos.caractereEspecial,
    },
  ];

  const totalRequisitos =
    listaRequisitos.length;

  const requisitosAtendidos =
    listaRequisitos.filter(
      (requisito) => requisito.atendido,
    ).length;

  const todosRequisitosAtendidos =
    requisitosAtendidos === totalRequisitos;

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
     ESTILIZAÇÃO DOS ÍCONES
  ======================================================= */

  const classeIcone = possuiErro
    ? temaAdmin
      ? "text-red-400"
      : "text-red-600"
    : temaAdmin
      ? "text-[#A6989F]"
      : "text-[#96868D]";

  /* =======================================================
     ESTILIZAÇÃO DO BOTÃO DE VISIBILIDADE
  ======================================================= */

  const classeBotaoVisibilidade = temaAdmin
    ? `
      text-[#A6989F]
      hover:bg-white/5
      hover:text-[#F2EDE6]
      focus-visible:ring-[#FF2970]
    `
    : `
      text-[#85777E]
      hover:bg-[#F5EFF1]
      hover:text-[#5C1521]
      focus-visible:ring-[#5C1521]
    `;

  /* =======================================================
     ESTILIZAÇÃO DOS TEXTOS AUXILIARES
  ======================================================= */

  const classeTextoAuxiliar = temaAdmin
    ? "text-[#B9AAB0]"
    : "text-[#75676D]";

  /* =======================================================
     COR DOS REQUISITOS ATENDIDOS
  ======================================================= */

  const classeRequisitoAtendido = temaAdmin
    ? "text-emerald-400"
    : "text-emerald-700";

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

      {/* CAMPO DE SENHA */}

      <div className="relative w-full">

        {/* ÍCONE DE CADEADO */}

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
          <LockKeyhole
            size={19}
            strokeWidth={1.7}
          />
        </div>

        {/* INPUT */}

        <input
          id={campoId}

          name={name}

          type={
            senhaVisivel && !disabled
              ? "text"
              : "password"
          }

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

          maxLength={
            autoComplete === "new-password"
              ? LIMITES_AUTH.senhaMaxima
              : undefined
          }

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
            pr-14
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

        {/* BOTÃO MOSTRAR / OCULTAR SENHA */}

        <button
          type="button"

          disabled={disabled}

          onClick={() =>
            setSenhaVisivel(
              (estadoAnterior) =>
                !estadoAnterior,
            )
          }

          aria-label={
            senhaVisivel
              ? "Ocultar senha"
              : "Mostrar senha"
          }

          aria-controls={campoId}

          title={
            senhaVisivel
              ? "Ocultar senha"
              : "Mostrar senha"
          }

          className={`
            absolute
            right-1
            top-1/2
            flex
            h-11
            w-11
            -translate-y-1/2
            cursor-pointer
            items-center
            justify-center
            rounded-lg
            outline-none
            transition-colors
            duration-200
            focus-visible:ring-2
            disabled:cursor-not-allowed
            disabled:opacity-50
            motion-reduce:transition-none
            ${classeBotaoVisibilidade}
          `}
        >
          {senhaVisivel ? (
            <EyeOff
              aria-hidden="true"
              size={19}
              strokeWidth={1.7}
            />
          ) : (
            <Eye
              aria-hidden="true"
              size={19}
              strokeWidth={1.7}
            />
          )}
        </button>
      </div>

      {/* DESCRIÇÃO AUXILIAR */}

      {descricao && (
        <p
          id={descricaoId}
          className={`
            text-xs
            leading-relaxed
            ${classeTextoAuxiliar}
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

          <span>{erro}</span>
        </div>
      )}

      {/* REQUISITOS DA SENHA */}

      {mostrarRequisitos && (
        <div
          id={requisitosId}
          className={`
            mt-1
            flex
            flex-col
            gap-3
            rounded-xl
            border
            p-4
            ${
              temaAdmin
                ? "border-[#44363C] bg-[#1A1518]"
                : "border-[#E7DFE2] bg-[#FAF7F8]"
            }
          `}
        >

          {/* TÍTULO */}

          <p
            className={`
              text-xs
              font-semibold
              ${classeLabel}
            `}
          >
            Requisitos da senha
          </p>

          {/* INDICADOR DE PROGRESSO */}

          <div
            role="progressbar"

            aria-label="Requisitos da senha atendidos"

            aria-valuemin={0}

            aria-valuemax={totalRequisitos}

            aria-valuenow={requisitosAtendidos}

            className="flex w-full gap-1.5"
          >
            {listaRequisitos.map(
              (requisito, indice) => (
                <div
                  key={requisito.id}
                  className={`
                    h-1.5
                    flex-1
                    rounded-full
                    transition-colors
                    duration-300
                    motion-reduce:transition-none
                    ${
                      indice < requisitosAtendidos
                        ? "bg-emerald-500"
                        : temaAdmin
                          ? "bg-[#44363C]"
                          : "bg-[#E5DDE0]"
                    }
                  `}
                />
              ),
            )}
          </div>

          {/* QUANTIDADE DE REQUISITOS */}

          <p
            className={`
              text-xs
              font-medium
              ${
                todosRequisitosAtendidos
                  ? classeRequisitoAtendido
                  : classeTextoAuxiliar
              }
            `}
          >
            {requisitosAtendidos} de{" "}
            {totalRequisitos} requisitos atendidos
          </p>

          {/* LISTA DE REQUISITOS */}

          <ul className="flex flex-col gap-2">
            {listaRequisitos.map((requisito) => (
              <li
                key={requisito.id}
                className={`
                  flex
                  items-center
                  gap-2
                  text-xs
                  leading-relaxed
                  transition-colors
                  duration-200
                  motion-reduce:transition-none
                  ${
                    requisito.atendido
                      ? classeRequisitoAtendido
                      : classeTextoAuxiliar
                  }
                `}
              >
                {requisito.atendido ? (
                  <CircleCheck
                    aria-hidden="true"
                    size={15}
                    strokeWidth={2}
                    className="shrink-0"
                  />
                ) : (
                  <Circle
                    aria-hidden="true"
                    size={15}
                    strokeWidth={1.5}
                    className="shrink-0"
                  />
                )}

                <span className="sr-only">
                  {requisito.atendido
                    ? "Atendido: "
                    : "Pendente: "}
                </span>

                <span>
                  {requisito.texto}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}