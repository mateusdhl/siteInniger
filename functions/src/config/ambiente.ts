import { defineSecret } from "firebase-functions/params";

/* =========================================================
   INNIGER - CONFIGURAÇÃO CENTRAL DO BACKEND

   Toda leitura de variável de ambiente do domínio de
   e-commerce passa por este arquivo.

   - Valores não secretos: functions/.env.<projeto>
     (ver functions/.env.example).
   - Segredos: Secret Manager (`firebase functions:secrets:set`)
     ou functions/.secret.local no emulador.

   Nenhum segredo é registrado em log.
========================================================= */

export const SEGREDO_MERCADOPAGO_TOKEN = defineSecret("MERCADOPAGO_ACCESS_TOKEN");
export const SEGREDO_MERCADOPAGO_WEBHOOK = defineSecret("MERCADOPAGO_WEBHOOK_SECRET");
export const SEGREDO_MELHORENVIO_TOKEN = defineSecret("MELHORENVIO_TOKEN");
export const SEGREDO_EMAIL_API_KEY = defineSecret("EMAIL_API_KEY");

/** Segredos usados pelas funções que criam cobranças, cotam frete ou enviam e-mail. */
export const SEGREDOS_LOJA = [
  SEGREDO_MERCADOPAGO_TOKEN,
  SEGREDO_MELHORENVIO_TOKEN,
  SEGREDO_EMAIL_API_KEY,
];

export const SEGREDOS_WEBHOOK = [
  SEGREDO_MERCADOPAGO_TOKEN,
  SEGREDO_MERCADOPAGO_WEBHOOK,
  SEGREDO_EMAIL_API_KEY,
];

export type ProvedorPagamentoId = "mercadopago" | "pix_manual" | "simulado";
export type ProvedorFreteId = "tabela" | "melhorenvio";
export type ProvedorEmailId = "brevo" | "resend" | "console";

export class ErroConfiguracao extends Error {
  constructor(variavel: string, detalhe: string) {
    super(`[Inniger] Configuração inválida em ${variavel}: ${detalhe}. Consulte docs/CONFIGURACAO_AMBIENTE.md.`);
    this.name = "ErroConfiguracao";
  }
}

const VALOR_NAO_CONFIGURADO = /^(|nao_configurado|não_configurado|desativado|SUA_.*|SEU_.*)$/i;

function texto(nome: string, padrao?: string): string {
  const valor = process.env[nome]?.trim();
  if (valor === undefined || valor === "") {
    if (padrao !== undefined) return padrao;
    throw new ErroConfiguracao(nome, "variável obrigatória ausente");
  }
  return valor;
}

function lista<T extends string>(nome: string, permitidos: readonly T[], padrao: string): T[] {
  const itens = texto(nome, padrao).split(",").map((v) => v.trim()).filter(Boolean);
  for (const item of itens) {
    if (!permitidos.includes(item as T)) {
      throw new ErroConfiguracao(nome, `valor "${item}" não reconhecido (permitidos: ${permitidos.join(", ")})`);
    }
  }
  return itens as T[];
}

function segredo(nome: string): string | null {
  // Os segredos vinculados à função ficam disponíveis em process.env.
  const valor = process.env[nome]?.trim() ?? "";
  return VALOR_NAO_CONFIGURADO.test(valor) ? null : valor;
}

export function emEmulador(): boolean {
  return process.env.FUNCTIONS_EMULATOR === "true" ||
    process.env.FIRESTORE_EMULATOR_HOST !== undefined;
}

export function emProducao(): boolean {
  return !emEmulador() && process.env.K_SERVICE !== undefined;
}

/**
 * Configuração lida a cada chamada (barata) para refletir
 * segredos vinculados em tempo de execução e permitir testes.
 */
export function obterConfiguracao() {
  const urlLoja = texto("INNIGER_APP_URL", "https://innigersexshop.com.br").replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+$/.test(urlLoja)) {
    throw new ErroConfiguracao("INNIGER_APP_URL", "use somente a origem, ex.: https://innigersexshop.com.br");
  }

  const provedoresPagamento = lista<ProvedorPagamentoId>(
    "INNIGER_PAGAMENTO_PROVEDORES", ["mercadopago", "pix_manual", "simulado"],
    emEmulador() ? "simulado,pix_manual" : "pix_manual",
  );
  if (provedoresPagamento.includes("simulado") && !emEmulador()) {
    throw new ErroConfiguracao("INNIGER_PAGAMENTO_PROVEDORES", "o provedor 'simulado' só é permitido no emulador");
  }

  const provedoresFrete = lista<ProvedorFreteId>(
    "INNIGER_FRETE_PROVEDORES", ["tabela", "melhorenvio"], "tabela",
  );

  const provedorEmail = lista<ProvedorEmailId>(
    "INNIGER_EMAIL_PROVEDOR", ["brevo", "resend", "console"], "console",
  )[0] ?? "console";

  const regiao = texto("INNIGER_FUNCTIONS_REGIAO", "southamerica-east1");
  const projeto = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? "demo-inniger";

  return {
    urlLoja,
    projeto,
    regiao,
    urlFuncoes: emEmulador()
      ? `http://127.0.0.1:5001/${projeto}/${regiao}`
      : `https://${regiao}-${projeto}.cloudfunctions.net`,
    appCheckObrigatorio: texto("INNIGER_APP_CHECK_OBRIGATORIO", emEmulador() ? "false" : "true") === "true",
    pagamento: {
      provedores: provedoresPagamento,
      reservaMinutos: Number(texto("INNIGER_RESERVA_ESTOQUE_MINUTOS", "60")),
      mercadoPago: {
        accessToken: segredo("MERCADOPAGO_ACCESS_TOKEN"),
        webhookSecret: segredo("MERCADOPAGO_WEBHOOK_SECRET"),
        nomeFatura: texto("INNIGER_MP_NOME_FATURA", "INNIGER").slice(0, 13),
      },
      pixManual: {
        chave: process.env.INNIGER_PIX_CHAVE?.trim() || null,
        nomeRecebedor: texto("INNIGER_PIX_NOME_RECEBEDOR", "INNIGER"),
        cidadeRecebedor: texto("INNIGER_PIX_CIDADE_RECEBEDOR", "SAO PAULO"),
        expiracaoHoras: Number(texto("INNIGER_PIX_EXPIRACAO_HORAS", "24")),
      },
    },
    frete: {
      provedores: provedoresFrete,
      cepOrigem: (process.env.INNIGER_FRETE_CEP_ORIGEM ?? "").replace(/\D/g, ""),
      melhorEnvio: {
        token: segredo("MELHORENVIO_TOKEN"),
        ambiente: texto("INNIGER_MELHORENVIO_AMBIENTE", "sandbox") as "sandbox" | "producao",
        emailContato: texto("INNIGER_MELHORENVIO_EMAIL_CONTATO", "contato@innigersexshop.com.br"),
        servicos: texto("INNIGER_MELHORENVIO_SERVICOS", "1,2,3,4,17"),
      },
    },
    email: {
      provedor: provedorEmail,
      apiKey: segredo("EMAIL_API_KEY"),
      remetente: texto("INNIGER_EMAIL_REMETENTE", "pedidos@innigersexshop.com.br"),
      remetenteNome: texto("INNIGER_EMAIL_REMETENTE_NOME", "Inniger"),
      respostaPara: process.env.INNIGER_EMAIL_RESPOSTA?.trim() || null,
      copiaAdministrativa: process.env.INNIGER_EMAIL_ADMIN?.trim() || null,
    },
  } as const;
}

export type ConfiguracaoBackend = ReturnType<typeof obterConfiguracao>;
