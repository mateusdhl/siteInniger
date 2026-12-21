
import type {
  DadosAuditoria,
  ValorAuditoria,
} from "../types/auditoria";

/* =========================================================
   LIMITES DE SEGURANÇA
========================================================= */

const LIMITES = {
  profundidade: 5,
  tamanhoTexto: 500,
  tamanhoChave: 100,
  itensArray: 50,
  camposObjeto: 50,
  totalValores: 500,
} as const;

/* =========================================================
   CAMPOS CONFIDENCIAIS
========================================================= */

const CAMPOS_PROIBIDOS = [
  "senha",
  "password",
  "passwd",
  "token",
  "authorization",
  "cookie",
  "secret",
  "apikey",
  "privatekey",
  "credential",
  "credencial",
  "sessionid",
  "sessiontoken",
  "cartao",
  "cardnumber",
  "cardholder",
  "cvv",
  "cvc",
  "cpf",
  "rg",
  "email",
  "telefone",
  "phone",
  "endereco",
  "address",
  "nascimento",
  "birthdate",
  "sexual",
  "intimo",
  "preferencia",
  "documento",
] as const;

/* =========================================================
   CAMPOS PERMITIDOS NOS METADADOS
========================================================= */

const CAMPOS_PERMITIDOS = new Set([
  "id",
  "produtoId",
  "categoriaId",
  "pedidoId",
  "pagamentoId",
  "quantidade",
  "quantidadeAnterior",
  "quantidadeAtual",
  "preco",
  "precoAnterior",
  "precoAtual",
  "valor",
  "valorCentavos",
  "moeda",
  "status",
  "statusAnterior",
  "statusAtual",
  "publicado",
  "ativo",
  "duracaoMs",
  "codigoErro",
  "tentativas",
  "total",
  "totalItens",
  "totalRegistros",
  "versao",
  "operacao",
  "resultado",
  "camposAlterados",
]);

/* =========================================================
   NORMALIZAÇÃO DE CHAVES
========================================================= */

function normalizarChave(chave: string): string {
  return chave
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/* =========================================================
   VERIFICAÇÃO DE CAMPOS PROIBIDOS
========================================================= */

function campoProibido(chave: string): boolean {
  const normalizada = normalizarChave(chave);

  if (
    normalizada === "proto" ||
    normalizada === "prototype" ||
    normalizada === "constructor"
  ) {
    return true;
  }

  return CAMPOS_PROIBIDOS.some(
    (campo) => normalizada.includes(campo),
  );
}

/* =========================================================
   SANITIZAÇÃO DE TEXTOS
========================================================= */

export function sanitizarTextoAuditoria(
  valor: string,
): string {
  return valor
    .slice(0, LIMITES.tamanhoTexto)
    .replace(/\p{Cc}/gu, " ")
    .replace(
      /Bearer\s+\S+/gi,
      "[TOKEN_REMOVIDO]",
    )
    .replace(
      /\b[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
      "[TOKEN_REMOVIDO]",
    )
    .replace(
      /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
      "[EMAIL_REMOVIDO]",
    )
    .replace(
      /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g,
      "[DOCUMENTO_REMOVIDO]",
    )
    .replace(
      /\b(?:\d[ -]?){13,19}\b/g,
      "[NUMERO_REMOVIDO]",
    )
    .trim();
}

/* =========================================================
   CONTROLE DE PROCESSAMENTO
========================================================= */

interface ControleSanitizacao {
  processados: number;
  visitados: WeakSet<object>;
}

/* =========================================================
   VERIFICAÇÃO DE OBJETO SIMPLES
========================================================= */

function objetoSimples(
  valor: unknown,
): valor is Record<string, unknown> {
  if (
    typeof valor !== "object" ||
    valor === null ||
    Array.isArray(valor)
  ) {
    return false;
  }

  const prototipo = Object.getPrototypeOf(valor);

  return (
    prototipo === Object.prototype ||
    prototipo === null
  );
}

/* =========================================================
   SANITIZAÇÃO RECURSIVA
========================================================= */

function sanitizarValor(
  valor: unknown,
  profundidade: number,
  controle: ControleSanitizacao,
): ValorAuditoria | undefined {
  controle.processados++;

  if (
    profundidade > LIMITES.profundidade ||
    controle.processados > LIMITES.totalValores
  ) {
    return undefined;
  }

  if (valor === null) {
    return null;
  }

  if (typeof valor === "string") {
    return sanitizarTextoAuditoria(valor);
  }

  if (typeof valor === "boolean") {
    return valor;
  }

  if (typeof valor === "number") {
    return Number.isFinite(valor)
      ? valor
      : undefined;
  }

  if (typeof valor !== "object") {
    return undefined;
  }

  if (controle.visitados.has(valor)) {
    return undefined;
  }

  controle.visitados.add(valor);

  try {
    if (Array.isArray(valor)) {
      const resultado: ValorAuditoria[] = [];

      for (
        const item of valor.slice(0, LIMITES.itensArray)
      ) {
        const sanitizado = sanitizarValor(
          item,
          profundidade + 1,
          controle,
        );

        if (sanitizado !== undefined) {
          resultado.push(sanitizado);
        }
      }

      return resultado;
    }

    if (!objetoSimples(valor)) {
      return undefined;
    }

    const resultado: DadosAuditoria = {};

    const chaves = Object.keys(valor).slice(
      0,
      LIMITES.camposObjeto,
    );

    for (const chave of chaves) {
      if (
        chave.length > LIMITES.tamanhoChave ||
        campoProibido(chave) ||
        !CAMPOS_PERMITIDOS.has(chave)
      ) {
        continue;
      }

      const propriedade =
        Object.getOwnPropertyDescriptor(valor, chave);

      if (!propriedade || !("value" in propriedade)) {
        continue;
      }

      const sanitizado = sanitizarValor(
        propriedade.value,
        profundidade + 1,
        controle,
      );

      if (sanitizado !== undefined) {
        resultado[chave] = sanitizado;
      }
    }

    return resultado;
  } finally {
    controle.visitados.delete(valor);
  }
}

/* =========================================================
   SANITIZAÇÃO DE METADADOS
========================================================= */

export function sanitizarDadosAuditoria(
  dados: unknown,
): DadosAuditoria {
  if (!objetoSimples(dados)) {
    return {};
  }

  const controle: ControleSanitizacao = {
    processados: 0,
    visitados: new WeakSet<object>(),
  };

  const resultado = sanitizarValor(
    dados,
    0,
    controle,
  );

  if (!objetoSimples(resultado)) {
    return {};
  }

  return resultado as DadosAuditoria;
}

/* =========================================================
   SANITIZAÇÃO DOS CAMPOS ALTERADOS
========================================================= */

export function sanitizarCamposAlterados(
  campos: readonly string[],
): string[] {
  return [
    ...new Set(
      campos
        .slice(0, LIMITES.camposObjeto)
        .filter(
          (campo) =>
            typeof campo === "string" &&
            !campoProibido(campo) &&
            CAMPOS_PERMITIDOS.has(campo),
        ),
    ),
  ];
}
