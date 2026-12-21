import { escaparHtml, formatarCentavos } from "../../dominio/texto";
import { ROTULOS_STATUS_PEDIDO } from "../../dominio/pedido";
import type { Pedido } from "../../types/loja";
import type { Mensagem } from "./email";

/* =========================================================
   MODELOS DE E-MAIL (identidade Inniger)

   Discrição: assuntos neutros, sem nome de produtos.
   Os itens só aparecem no corpo se a loja permitir
   (configuração "mostrarItensNosEmails").
========================================================= */

const COR = { rosa: "#ff2a6f", tinta: "#1a1719", papel: "#faf7f5", linha: "#eae6e4", suave: "#6f686b" };

function moldura(urlLoja: string, titulo: string, corpo: string): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaparHtml(titulo)}</title></head>
<body style="margin:0;background:${COR.papel};font-family:Inter,Arial,sans-serif;color:${COR.tinta}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.papel};padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid ${COR.linha};border-radius:16px;overflow:hidden">
<tr><td style="padding:28px 32px 8px;text-align:center"><img src="${urlLoja}/inniger-logo.png" alt="Inniger" width="150" style="width:150px;height:auto"></td></tr>
<tr><td style="padding:8px 32px 28px;font-size:15px;line-height:1.6">
<h1 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:500;font-size:26px;margin:16px 0">${escaparHtml(titulo)}</h1>
${corpo}
</td></tr>
<tr><td style="padding:20px 32px;background:${COR.papel};font-size:12px;color:${COR.suave};text-align:center">
Envio em embalagem discreta, sem identificação do conteúdo.<br>
Você recebeu este e-mail por ter realizado uma compra em <a href="${urlLoja}" style="color:${COR.rosa}">innigersexshop.com.br</a>.
</td></tr></table></td></tr></table></body></html>`;
}

function botao(url: string, texto: string): string {
  return `<p style="text-align:center;margin:28px 0"><a href="${url}" style="background:${COR.rosa};color:#fff;padding:14px 28px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${escaparHtml(texto)}</a></p>`;
}

function resumoPedido(pedido: Pedido, mostrarItens: boolean): { html: string; texto: string } {
  const linhas = mostrarItens
    ? pedido.itens.map((i) => `<tr><td style="padding:6px 0">${i.quantidade}× ${escaparHtml(i.nome)}${i.variacaoNome ? ` (${escaparHtml(i.variacaoNome)})` : ""}</td><td style="text-align:right">${formatarCentavos(i.totalCentavos)}</td></tr>`).join("")
    : `<tr><td style="padding:6px 0">${pedido.itens.reduce((s, i) => s + i.quantidade, 0)} item(ns)</td><td style="text-align:right">${formatarCentavos(pedido.valores.subtotalCentavos)}</td></tr>`;
  const html = `<table role="presentation" width="100%" style="border-top:1px solid ${COR.linha};border-bottom:1px solid ${COR.linha};margin:16px 0;font-size:14px">
${linhas}
${pedido.valores.descontoCentavos ? `<tr><td style="padding:6px 0">Desconto</td><td style="text-align:right">-${formatarCentavos(pedido.valores.descontoCentavos)}</td></tr>` : ""}
<tr><td style="padding:6px 0">Frete (${escaparHtml(pedido.frete.nome)})</td><td style="text-align:right">${formatarCentavos(pedido.valores.freteCentavos)}</td></tr>
<tr><td style="padding:8px 0;font-weight:600">Total</td><td style="text-align:right;font-weight:600">${formatarCentavos(pedido.valores.totalCentavos)}</td></tr>
</table>`;
  const texto = `Total: ${formatarCentavos(pedido.valores.totalCentavos)}`;
  return { html, texto };
}

export type ModeloPedido = "pedido_criado" | "pagamento_aprovado" | "pedido_enviado" | "pedido_entregue" | "pedido_cancelado" | "pedido_reembolsado";

const TEXTOS: Record<ModeloPedido, { assunto: string; titulo: string; intro: string }> = {
  pedido_criado: { assunto: "Recebemos seu pedido", titulo: "Pedido recebido", intro: "Recebemos seu pedido e estamos aguardando a confirmação do pagamento." },
  pagamento_aprovado: { assunto: "Pagamento confirmado", titulo: "Pagamento confirmado", intro: "Seu pagamento foi confirmado. Agora vamos separar seu pedido com todo cuidado." },
  pedido_enviado: { assunto: "Seu pedido está a caminho", titulo: "Pedido enviado", intro: "Seu pedido foi enviado em embalagem discreta." },
  pedido_entregue: { assunto: "Pedido entregue", titulo: "Pedido entregue", intro: "Seu pedido consta como entregue. Esperamos que aproveite!" },
  pedido_cancelado: { assunto: "Pedido cancelado", titulo: "Pedido cancelado", intro: "Seu pedido foi cancelado. Se o pagamento já tiver sido feito, o reembolso seguirá o prazo do meio de pagamento." },
  pedido_reembolsado: { assunto: "Reembolso processado", titulo: "Reembolso processado", intro: "O reembolso do seu pedido foi processado." },
};

export function emailPedido(
  modelo: ModeloPedido,
  pedidoId: string,
  pedido: Pedido,
  urlLoja: string,
  mostrarItens: boolean,
): Mensagem {
  const t = TEXTOS[modelo];
  const url = `${urlLoja}/pedido/${pedidoId}`;
  const resumo = resumoPedido(pedido, mostrarItens);
  const primeiroNome = escaparHtml(pedido.cliente.nome.split(" ")[0] ?? "");
  let extra = "";
  let extraTexto = "";
  if (modelo === "pedido_criado" && pedido.pagamento.pixCopiaECola) {
    extra = `<p><strong>Pix copia e cola:</strong></p><p style="word-break:break-all;background:${COR.papel};padding:12px;border-radius:8px;font-family:monospace;font-size:12px">${escaparHtml(pedido.pagamento.pixCopiaECola)}</p>`;
    extraTexto = `Pix copia e cola: ${pedido.pagamento.pixCopiaECola}`;
  }
  if (modelo === "pedido_enviado" && pedido.envio.codigoRastreio) {
    extra = `<p>Código de rastreamento: <strong>${escaparHtml(pedido.envio.codigoRastreio)}</strong>${pedido.envio.transportadora ? ` (${escaparHtml(pedido.envio.transportadora)})` : ""}</p>`;
    extraTexto = `Rastreamento: ${pedido.envio.codigoRastreio}`;
  }
  const html = moldura(urlLoja, t.titulo, `<p>Olá, ${primeiroNome}.</p><p>${t.intro}</p>
<p>Pedido <strong>${escaparHtml(pedido.codigo)}</strong> — ${escaparHtml(ROTULOS_STATUS_PEDIDO[pedido.status])}</p>
${resumo.html}${extra}${botao(url, "Acompanhar pedido")}`);
  return {
    para: pedido.cliente.email,
    nomePara: pedido.cliente.nome,
    assunto: `${t.assunto} • ${pedido.codigo}`,
    html,
    texto: `Olá, ${pedido.cliente.nome.split(" ")[0]}. ${t.intro}\nPedido ${pedido.codigo}. ${resumo.texto}\n${extraTexto}\nAcompanhe: ${url}`,
    modelo,
    referencia: pedidoId,
  };
}

export function emailAdministrativo(urlLoja: string, para: string, assunto: string, mensagem: string, link?: string): Mensagem {
  return {
    para,
    assunto: `[Inniger] ${assunto}`,
    html: moldura(urlLoja, assunto, `<p>${escaparHtml(mensagem)}</p>${link ? botao(link, "Abrir no painel") : ""}`),
    texto: `${mensagem}${link ? `\n${link}` : ""}`,
    modelo: "administrativo",
  };
}

export function emailAtendimento(urlLoja: string, para: string, nome: string, chamadoId: string): Mensagem {
  return {
    para,
    nomePara: nome,
    assunto: "Resposta do atendimento Inniger",
    html: moldura(urlLoja, "Nova resposta do atendimento", `<p>Olá, ${escaparHtml(nome.split(" ")[0] ?? "")}.</p><p>Nossa equipe respondeu sua solicitação de atendimento.</p>${botao(`${urlLoja}/minha-conta/atendimento/${chamadoId}`, "Ver resposta")}`),
    texto: `Nossa equipe respondeu sua solicitação: ${urlLoja}/minha-conta/atendimento/${chamadoId}`,
    modelo: "atendimento_resposta",
    referencia: chamadoId,
  };
}
