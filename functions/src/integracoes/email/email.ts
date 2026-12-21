import { logger } from "firebase-functions";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../../config/firebaseAdmin";
import { obterConfiguracao } from "../../config/ambiente";
import { mascararEmail } from "../../dominio/texto";

/* =========================================================
   ENVIO DE E-MAILS TRANSACIONAIS

   Provedores suportados (planos gratuitos):
   - Brevo  (300 e-mails/dia no plano Free)
   - Resend (3.000 e-mails/mês, 100/dia no plano Free)
   - console: não envia; apenas registra (desenvolvimento)

   E-mails de cadastro, verificação e recuperação de senha
   são enviados pelo próprio Firebase Authentication, sem
   custo. Falhas de envio nunca bloqueiam o pedido.
========================================================= */

export interface Mensagem {
  para: string;
  nomePara?: string;
  assunto: string;
  html: string;
  texto: string;
  modelo: string;
  referencia?: string;
}

async function enviarBrevo(m: Mensagem, apiKey: string, remetente: string, nome: string, resposta: string | null) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify({
      sender: { email: remetente, name: nome },
      to: [{ email: m.para, name: m.nomePara }],
      replyTo: resposta ? { email: resposta } : undefined,
      subject: m.assunto,
      htmlContent: m.html,
      textContent: m.texto,
    }),
  });
  if (!r.ok) throw new Error(`Brevo respondeu ${r.status}`);
}

async function enviarResend(m: Mensagem, apiKey: string, remetente: string, nome: string, resposta: string | null) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${nome} <${remetente}>`,
      to: [m.para],
      reply_to: resposta ?? undefined,
      subject: m.assunto,
      html: m.html,
      text: m.texto,
    }),
  });
  if (!r.ok) throw new Error(`Resend respondeu ${r.status}`);
}

export async function enviarEmail(mensagem: Mensagem): Promise<boolean> {
  const config = obterConfiguracao().email;
  let status: "enviado" | "registrado" | "falha" = "registrado";
  let erro: string | null = null;
  try {
    if (config.provedor !== "console") {
      if (!config.apiKey) throw new Error("EMAIL_API_KEY não configurada");
      const enviar = config.provedor === "brevo" ? enviarBrevo : enviarResend;
      await enviar(mensagem, config.apiKey, config.remetente, config.remetenteNome, config.respostaPara);
      status = "enviado";
    } else {
      logger.info("EMAIL_CONSOLE", { modelo: mensagem.modelo, para: mascararEmail(mensagem.para), assunto: mensagem.assunto });
    }
  } catch (falha) {
    status = "falha";
    erro = falha instanceof Error ? falha.message : "erro desconhecido";
    logger.warn("EMAIL_FALHA", { modelo: mensagem.modelo, erro });
  }
  // Registro mínimo (sem conteúdo do e-mail) para auditoria e reenvio.
  await adminDb.collection("notificacoes").add({
    canal: "email",
    modelo: mensagem.modelo,
    destinatario: mascararEmail(mensagem.para),
    referencia: mensagem.referencia ?? null,
    provedor: config.provedor,
    status,
    erro,
    criadoEm: FieldValue.serverTimestamp(),
  }).catch(() => undefined);
  return status !== "falha";
}
