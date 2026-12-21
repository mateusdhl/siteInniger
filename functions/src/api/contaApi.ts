import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { adminAuth, adminDb } from "../config/firebaseAdmin";
import { obterConfiguracao, SEGREDOS_LOJA } from "../config/ambiente";
import { acao, criarApi, falhar } from "../nucleo/api";
import { cpfValido, maiorDeIdade, somenteDigitos } from "../dominio/texto";
import { enviarEmail } from "../integracoes/email/email";
import { emailAdministrativo } from "../integracoes/email/modelos";
import { cancelarPedido } from "../servicos/pedidos";
import type { Pedido } from "../types/loja";
import { esquemaEndereco } from "./lojaApi";

/* =========================================================
   API DA ÁREA DO CLIENTE (contaApi)
   Toda ação usa o UID do token: o cliente só altera dados
   da própria conta (proteção contra IDOR).
========================================================= */

const idDoc = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

async function pedidoDoUsuario(pedidoId: string, uid: string): Promise<Pedido> {
  const doc = await adminDb.collection("pedidos").doc(pedidoId).get();
  const pedido = doc.data() as Pedido | undefined;
  if (!pedido || pedido.usuarioId !== uid) falhar("not-found", "Pedido não encontrado.");
  return pedido;
}

export const acoesConta = {
  salvarPerfil: acao({
    exigeLogin: true,
    limite: [10, 60],
    esquema: z.object({
      nome: z.string().trim().min(3).max(100),
      telefone: z.string().transform(somenteDigitos).pipe(z.string().min(10).max(11)).nullable().default(null),
      cpf: z.string().transform(somenteDigitos).refine((v) => v === "" || cpfValido(v), "CPF inválido").nullable().default(null),
      dataNascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
      aceitaMarketing: z.boolean().default(false),
    }),
    async executar(dados, { usuario }) {
      if (dados.dataNascimento && !maiorDeIdade(dados.dataNascimento)) {
        falhar("failed-precondition", "A Inniger é destinada exclusivamente a maiores de 18 anos.");
      }
      const ref = adminDb.collection("clientes").doc(usuario!.uid);
      const atual = await ref.get();
      await ref.set({
        nome: dados.nome,
        email: usuario!.email,
        emailNormalizado: usuario!.email?.toLowerCase() ?? null,
        telefone: dados.telefone,
        cpf: dados.cpf || null,
        dataNascimento: dados.dataNascimento,
        consentimentos: {
          marketing: dados.aceitaMarketing,
          marketingAtualizadoEm: FieldValue.serverTimestamp(),
          ...(atual.exists ? {} : { termosAceitosEm: FieldValue.serverTimestamp() }),
        },
        ...(atual.exists ? {} : { criadoEm: FieldValue.serverTimestamp(), bloqueado: false, totalPedidos: 0, totalGastoCentavos: 0 }),
        atualizadoEm: FieldValue.serverTimestamp(),
      }, { merge: true });
      await adminAuth.updateUser(usuario!.uid, { displayName: dados.nome }).catch(() => undefined);
      return { salvo: true };
    },
  }),

  salvarEndereco: acao({
    exigeLogin: true,
    limite: [20, 60],
    esquema: esquemaEndereco.extend({
      id: idDoc.optional(),
      apelido: z.string().trim().max(40).default("Endereço"),
      principal: z.boolean().default(false),
    }),
    async executar({ id, ...endereco }, { usuario }) {
      const colecao = adminDb.collection("clientes").doc(usuario!.uid).collection("enderecos");
      const existentes = await colecao.get();
      if (!id && existentes.size >= 10) falhar("resource-exhausted", "Limite de 10 endereços atingido.");
      if (id && !existentes.docs.some((d) => d.id === id)) falhar("not-found", "Endereço não encontrado.");
      const ref = id ? colecao.doc(id) : colecao.doc();
      const lote = adminDb.batch();
      const principal = endereco.principal || existentes.size === 0;
      if (principal) existentes.docs.filter((d) => d.id !== ref.id && d.data().principal).forEach((d) => lote.update(d.ref, { principal: false }));
      lote.set(ref, { ...endereco, principal, atualizadoEm: FieldValue.serverTimestamp() });
      await lote.commit();
      return { id: ref.id };
    },
  }),

  removerEndereco: acao({
    exigeLogin: true,
    esquema: z.object({ id: idDoc }),
    async executar({ id }, { usuario }) {
      await adminDb.collection("clientes").doc(usuario!.uid).collection("enderecos").doc(id).delete();
      return { removido: true };
    },
  }),

  cancelarPedido: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    limite: [5, 600],
    esquema: z.object({ pedidoId: idDoc, motivo: z.string().trim().min(3).max(300) }),
    async executar({ pedidoId, motivo }, { usuario }) {
      await pedidoDoUsuario(pedidoId, usuario!.uid);
      return cancelarPedido(pedidoId, "cliente", usuario!.uid, motivo);
    },
  }),

  abrirChamado: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    limite: [5, 3600],
    limitePersistente: true,
    esquema: z.object({
      assunto: z.enum(["pedido", "troca_devolucao", "pagamento", "entrega", "produto", "privacidade", "outro"]),
      mensagem: z.string().trim().min(10).max(3000),
      pedidoId: idDoc.nullable().default(null),
    }),
    async executar(dados, { usuario }) {
      if (dados.pedidoId) await pedidoDoUsuario(dados.pedidoId, usuario!.uid);
      const ref = adminDb.collection("chamados").doc();
      await ref.set({
        usuarioId: usuario!.uid,
        emailContato: usuario!.email,
        nomeContato: usuario!.nome,
        assunto: dados.assunto,
        pedidoId: dados.pedidoId,
        status: "aberto",
        mensagens: [{ autor: "cliente", texto: dados.mensagem, em: new Date() }],
        criadoEm: FieldValue.serverTimestamp(),
        atualizadoEm: FieldValue.serverTimestamp(),
      });
      const config = obterConfiguracao();
      if (config.email.copiaAdministrativa) {
        void enviarEmail(emailAdministrativo(config.urlLoja, config.email.copiaAdministrativa, "Novo chamado de atendimento", `Assunto: ${dados.assunto}.`, `${config.urlLoja}/admin/atendimento/${ref.id}`));
      }
      return { id: ref.id };
    },
  }),

  responderChamado: acao({
    exigeLogin: true,
    permitirAnonimo: true,
    limite: [10, 600],
    esquema: z.object({ chamadoId: idDoc, mensagem: z.string().trim().min(2).max(3000) }),
    async executar({ chamadoId, mensagem }, { usuario }) {
      const ref = adminDb.collection("chamados").doc(chamadoId);
      await adminDb.runTransaction(async (t) => {
        const doc = await t.get(ref);
        if (!doc.exists || doc.data()?.usuarioId !== usuario!.uid) falhar("not-found", "Chamado não encontrado.");
        if ((doc.data()?.mensagens?.length ?? 0) >= 100) falhar("resource-exhausted", "Limite de mensagens atingido. Abra um novo chamado.");
        t.update(ref, {
          mensagens: FieldValue.arrayUnion({ autor: "cliente", texto: mensagem, em: new Date() }),
          status: "aberto",
          atualizadoEm: FieldValue.serverTimestamp(),
        });
      });
      return { enviado: true };
    },
  }),

  /** Portabilidade (LGPD art. 18, V): devolve os dados do titular. */
  exportarDados: acao({
    exigeLogin: true,
    limite: [3, 3600],
    esquema: z.object({}),
    async executar(_dados, { usuario }) {
      const uid = usuario!.uid;
      const [perfil, enderecos, favoritos, pedidos, chamados] = await Promise.all([
        adminDb.collection("clientes").doc(uid).get(),
        adminDb.collection("clientes").doc(uid).collection("enderecos").get(),
        adminDb.collection("clientes").doc(uid).collection("favoritos").get(),
        adminDb.collection("pedidos").where("usuarioId", "==", uid).limit(500).get(),
        adminDb.collection("chamados").where("usuarioId", "==", uid).limit(200).get(),
      ]);
      const serializar = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, valor) => (valor && typeof valor === "object" && "_seconds" in valor ? new Date((valor as { _seconds: number })._seconds * 1000).toISOString() : valor)));
      return serializar({
        geradoEm: new Date().toISOString(),
        conta: { uid, email: usuario!.email },
        perfil: perfil.data() ?? null,
        enderecos: enderecos.docs.map((d) => ({ id: d.id, ...d.data() })),
        favoritos: favoritos.docs.map((d) => d.id),
        pedidos: pedidos.docs.map((d) => {
          const { chaveIdempotencia: _c, observacaoInterna: _o, ...resto } = d.data();
          return { id: d.id, ...resto };
        }),
        chamados: chamados.docs.map((d) => ({ id: d.id, ...d.data() })),
      });
    },
  }),

  /**
   * Encerramento de conta (LGPD art. 18, VI).
   * Dados de pedidos são mantidos de forma anonimizada pelo prazo
   * legal de guarda fiscal; os demais dados pessoais são excluídos.
   */
  excluirConta: acao({
    exigeLogin: true,
    limite: [3, 3600],
    esquema: z.object({ confirmacao: z.literal("EXCLUIR") }),
    async executar(_dados, { usuario, requisicao }) {
      const uid = usuario!.uid;
      const autenticadoEm = Number(requisicao.auth?.token.auth_time ?? 0) * 1000;
      if (Date.now() - autenticadoEm > 10 * 60_000) falhar("unauthenticated", "Por segurança, entre novamente na sua conta antes de excluí-la.");
      const pendentes = await adminDb.collection("pedidos").where("usuarioId", "==", uid).where("status", "in", ["pago", "em_separacao", "enviado"]).limit(1).get();
      if (!pendentes.empty) falhar("failed-precondition", "Há pedidos em andamento. A conta poderá ser excluída após a entrega.");

      const ref = adminDb.collection("clientes").doc(uid);
      const lote = adminDb.bulkWriter();
      for (const sub of ["enderecos", "favoritos", "carrinho"]) {
        const docs = await ref.collection(sub).get();
        docs.docs.forEach((d) => void lote.delete(d.ref));
      }
      void lote.delete(ref);
      const pedidos = await adminDb.collection("pedidos").where("usuarioId", "==", uid).get();
      pedidos.docs.forEach((d) => void lote.update(d.ref, {
        "cliente.nome": "Titular excluído",
        "cliente.email": "excluido@innigersexshop.com.br",
        "cliente.telefone": "",
        ...(d.data().endereco ? {
          "endereco.destinatario": "Titular excluído",
          "endereco.logradouro": "-",
          "endereco.numero": "-",
          "endereco.complemento": null,
          "endereco.referencia": null,
        } : {}),
        observacaoCliente: null,
        contaExcluida: true,
      }));
      const chamados = await adminDb.collection("chamados").where("usuarioId", "==", uid).get();
      chamados.docs.forEach((d) => void lote.delete(d.ref));
      await lote.close();
      await adminAuth.deleteUser(uid);
      return { excluida: true };
    },
  }),
};

export const contaApi = criarApi(acoesConta, { segredos: SEGREDOS_LOJA, maxInstancias: 5 });
