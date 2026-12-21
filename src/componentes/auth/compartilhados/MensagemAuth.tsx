import {
  CircleCheck,
  CircleAlert,
  TriangleAlert,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";

import type { TemaCampoAuth } from "./CampoEmail";

/* =========================================================
   INNIGER - MENSAGENS DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   TIPOS DE MENSAGEM
========================================================= */

export type TipoMensagemAuth =
  | "sucesso"
  | "erro"
  | "aviso"
  | "informacao";

/* =========================================================
   PROPRIEDADES DO COMPONENTE
========================================================= */

interface MensagemAuthProps {
  tipo: TipoMensagemAuth;

  mensagem: string;

  titulo?: string;

  tema?: TemaCampoAuth;

  requestId?: string;

  mostrarRequestId?: boolean;

  onFechar?: () => void;
}

/* =========================================================
   CONFIGURAÇÃO VISUAL
========================================================= */

interface ConfiguracaoMensagem {
  icone: LucideIcon;

  tituloPadrao: string;

  classeCliente: string;

  classeAdministrador: string;
}

/* =========================================================
   CONFIGURAÇÕES POR TIPO DE MENSAGEM
========================================================= */

const CONFIGURACOES_MENSAGEM: Record<
  TipoMensagemAuth,
  ConfiguracaoMensagem
> = {
  /* SUCESSO */

  sucesso: {
    icone: CircleCheck,

    tituloPadrao: "Sucesso",

    classeCliente: `
      border-emerald-200
      bg-emerald-50
      text-emerald-800
    `,

    classeAdministrador: `
      border-emerald-800/60
      bg-emerald-950/40
      text-emerald-300
    `,
  },

  /* ERRO */

  erro: {
    icone: CircleAlert,

    tituloPadrao: "Não foi possível continuar",

    classeCliente: `
      border-red-200
      bg-red-50
      text-red-800
    `,

    classeAdministrador: `
      border-red-800/60
      bg-red-950/40
      text-red-300
    `,
  },

  /* AVISO */

  aviso: {
    icone: TriangleAlert,

    tituloPadrao: "Atenção",

    classeCliente: `
      border-amber-200
      bg-amber-50
      text-amber-900
    `,

    classeAdministrador: `
      border-amber-800/60
      bg-amber-950/40
      text-amber-300
    `,
  },

  /* INFORMAÇÃO */

  informacao: {
    icone: Info,

    tituloPadrao: "Informação",

    classeCliente: `
      border-blue-200
      bg-blue-50
      text-blue-800
    `,

    classeAdministrador: `
      border-blue-800/60
      bg-blue-950/40
      text-blue-300
    `,
  },
};

/* =========================================================
   VALIDAR IDENTIFICADOR DA REQUISIÇÃO
========================================================= */

function requestIdValido(
  requestId: string | undefined,
): requestId is string {
  return (
    typeof requestId === "string" &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(requestId)
  );
}

/* =========================================================
   COMPONENTE
========================================================= */

export default function MensagemAuth({
  tipo,

  mensagem,

  titulo,

  tema = "cliente",

  requestId,

  mostrarRequestId = false,

  onFechar,
}: MensagemAuthProps) {
  /* =======================================================
     CONFIGURAÇÃO DA MENSAGEM
  ======================================================= */

  const configuracao =
    CONFIGURACOES_MENSAGEM[tipo];

  const Icone = configuracao.icone;

  const temaAdmin =
    tema === "administrador";

  const tituloMensagem =
    titulo ?? configuracao.tituloPadrao;

  /* =======================================================
     ESTILIZAÇÃO
  ======================================================= */

  const classeMensagem = temaAdmin
    ? configuracao.classeAdministrador
    : configuracao.classeCliente;

  const classeBotaoFechar = temaAdmin
    ? `
      hover:bg-white/10
      focus-visible:ring-white/60
    `
    : `
      hover:bg-black/5
      focus-visible:ring-current
    `;

  /* =======================================================
     ACESSIBILIDADE
  ======================================================= */

  const mensagemUrgente =
    tipo === "erro";

  const exibirRequestId =
    mostrarRequestId &&
    requestIdValido(requestId);

  /* =======================================================
     NÃO RENDERIZAR MENSAGENS VAZIAS
  ======================================================= */

  if (!mensagem.trim()) {
    return null;
  }

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <div
      className={`
        flex
        w-full
        items-start
        gap-3
        rounded-xl
        border
        p-4
        ${classeMensagem}
      `}
    >

      {/* ÍCONE */}

      <div
        aria-hidden="true"
        className="
          mt-0.5
          flex
          shrink-0
          items-center
          justify-center
        "
      >
        <Icone
          size={20}
          strokeWidth={1.8}
        />
      </div>

      {/* CONTEÚDO DA MENSAGEM */}

      <div
        role={
          mensagemUrgente
            ? "alert"
            : "status"
        }

        aria-atomic="true"

        className="
          flex
          min-w-0
          flex-1
          flex-col
          gap-1
        "
      >

        {/* TÍTULO */}

        <p
          className="
            text-sm
            font-semibold
            leading-relaxed
          "
        >
          {tituloMensagem}
        </p>

        {/* MENSAGEM PRINCIPAL */}

        <p
          className="
            whitespace-pre-line
            break-words
            text-sm
            font-normal
            leading-relaxed
          "
        >
          {mensagem}
        </p>

        {/* IDENTIFICADOR PARA SUPORTE */}

        {exibirRequestId && (
          <div
            className="
              mt-2
              border-t
              border-current/15
              pt-2
            "
          >
            <p
              className="
                text-xs
                font-medium
                leading-relaxed
              "
            >
              Código de atendimento:
            </p>

            <code
              className="
                mt-1
                block
                select-all
                break-all
                font-mono
                text-xs
                leading-relaxed
              "
            >
              {requestId}
            </code>
          </div>
        )}
      </div>

      {/* BOTÃO FECHAR */}

      {onFechar && (
        <button
          type="button"

          onClick={onFechar}

          aria-label="Fechar mensagem"

          title="Fechar mensagem"

          className={`
            -mr-1
            -mt-1
            flex
            h-9
            w-9
            shrink-0
            cursor-pointer
            items-center
            justify-center
            rounded-lg
            outline-none
            transition-colors
            duration-200
            focus-visible:ring-2
            motion-reduce:transition-none
            ${classeBotaoFechar}
          `}
        >
          <X
            aria-hidden="true"
            size={17}
            strokeWidth={1.8}
          />
        </button>
      )}
    </div>
  );
}