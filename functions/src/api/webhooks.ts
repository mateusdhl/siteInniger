import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../config/firebaseAdmin";
import { obterConfiguracao, SEGREDOS_LOJA, SEGREDOS_WEBHOOK } from "../config/ambiente";
import { provedorMercadoPago, validarAssinaturaWebhook } from "../integracoes/pagamentos/mercadoPago";
import { expirarReservas, processarSituacaoExterna } from "../servicos/pedidos";
import { reconstruirIndiceCatalogo, reconstruirVitrine } from "../servicos/catalogo";

/* =========================================================
   WEBHOOK DO MERCADO PAGO

   1. Valida a assinatura HMAC (x-signature) com o segredo.
   2. Registra o evento (idempotência por ID do evento).
   3. Consulta o pagamento na API do Mercado Pago — o corpo
      da notificação nunca é usado como fonte de verdade.
   4. Atualiza pedido e estoque de forma transacional.
========================================================= */

export const webhookMercadoPago = onRequest({
  region: "southamerica-east1",
  maxInstances: 3,
  timeoutSeconds: 30,
  memory: "256MiB",
  secrets: SEGREDOS_WEBHOOK,
  cors: false,
}, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).send("Método não permitido");
    return;
  }
  const config = obterConfiguracao();
  const segredo = config.pagamento.mercadoPago.webhookSecret;
  const corpo = (typeof req.body === "object" && req.body) ? req.body as { type?: string; action?: string; data?: { id?: string | number } } : {};
  const dataId = String(req.query["data.id"] ?? corpo.data?.id ?? "");
  const tipo = String(req.query.type ?? corpo.type ?? "");

  if (!segredo || !config.pagamento.mercadoPago.accessToken) {
    logger.error("WEBHOOK_MP_NAO_CONFIGURADO");
    res.status(503).send("Indisponível");
    return;
  }
  const assinatura = req.get("x-signature");
  const requestId = req.get("x-request-id");
  if (!/^\d{1,20}$/.test(dataId) || !validarAssinaturaWebhook(segredo, assinatura, requestId, dataId)) {
    logger.warn("WEBHOOK_MP_ASSINATURA_INVALIDA", { tipo });
    res.status(401).send("Assinatura inválida");
    return;
  }
  if (tipo !== "payment") {
    res.status(200).send("Ignorado");
    return;
  }

  const ts = /ts=(\d+)/.exec(assinatura ?? "")?.[1] ?? "0";
  const eventoRef = adminDb.collection("eventosPagamento").doc(`mercadopago_${dataId}_${ts}`);
  try {
    await eventoRef.create({
      provedor: "mercadopago",
      referenciaExterna: dataId,
      tipo,
      acao: corpo.action ?? null,
      recebidoEm: FieldValue.serverTimestamp(),
      processado: false,
      expiraEm: Timestamp.fromMillis(Date.now() + 180 * 86_400_000),
    });
  } catch {
    res.status(200).send("Duplicado");
    return;
  }

  try {
    const situacao = await provedorMercadoPago.consultar!(dataId, config);
    await processarSituacaoExterna(situacao);
    await eventoRef.update({ processado: true, pedidoId: situacao.pedidoId, status: situacao.status });
    res.status(200).send("OK");
  } catch (erro) {
    logger.error("WEBHOOK_MP_FALHOU", { erro: erro instanceof Error ? erro.message : String(erro) });
    // Remove o registro para que a nova tentativa do Mercado Pago seja processada.
    await eventoRef.delete().catch(() => undefined);
    res.status(500).send("Erro temporário");
  }
});

/* =========================================================
   ROTINA AGENDADA (a cada 30 minutos)
   - Expira reservas de pedidos não pagos.
   - Uma vez por dia (03h), reconstrói índice e vitrine
     (atualiza vendas, promoções que começaram/terminaram).
   Cloud Scheduler: 3 tarefas gratuitas por conta/mês.
========================================================= */

export const rotinaLoja = onSchedule({
  schedule: "every 30 minutes",
  timeZone: "America/Sao_Paulo",
  region: "southamerica-east1",
  timeoutSeconds: 300,
  memory: "512MiB",
  maxInstances: 1,
  secrets: SEGREDOS_LOJA,
  retryCount: 0,
}, async () => {
  const expirados = await expirarReservas();
  const hora = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }).format(new Date()));
  const minuto = new Date().getUTCMinutes();
  let reconstruidos: number | null = null;
  if (hora === 3 && minuto < 30) {
    reconstruidos = await reconstruirIndiceCatalogo();
    await reconstruirVitrine();
    // Limpeza de registros técnicos expirados (economia de armazenamento).
    for (const colecao of ["limitesUso", "idempotencia", "eventosPagamento"]) {
      const antigos = await adminDb.collection(colecao).where("expiraEm", "<", Timestamp.now()).limit(400).get();
      const lote = adminDb.batch();
      antigos.docs.forEach((d) => lote.delete(d.ref));
      if (!antigos.empty) await lote.commit();
    }
  }
  logger.info("ROTINA_LOJA", { expirados, reconstruidos });
});
