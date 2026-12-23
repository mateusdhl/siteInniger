/* =========================================================
   INNIGER - DADOS DE DEMONSTRAÇÃO PARA O EMULADOR

   Uso (com os emuladores rodando):
     npm run seed

   Somente para desenvolvimento local. O Firebase Admin
   recusa projetos que não sejam `demo-*` quando os
   emuladores estão configurados, e este script recusa
   rodar sem FIRESTORE_EMULATOR_HOST.

   Contas fictícias (domínio reservado example.com):
     proprietario@example.com  / senha local abaixo
     cliente@example.com       / senha local abaixo
========================================================= */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST || !process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
  console.error("Recusado: rode com os emuladores (FIRESTORE_EMULATOR_HOST, FIREBASE_AUTH_EMULATOR_HOST e FIREBASE_STORAGE_EMULATOR_HOST).");
  process.exit(1);
}
if (!(process.env.GCLOUD_PROJECT ?? "").startsWith("demo-")) {
  console.error("Recusado: GCLOUD_PROJECT precisa ser um projeto demo-*.");
  process.exit(1);
}

const SENHA_LOCAL = "Inniger#Local2026";
const UID_PROPRIETARIO = process.env.INNIGER_SUPER_ADMIN_UID ?? "proprietario-local";

async function principal(): Promise<void> {
  const { adminAuth, adminDb, adminStorage } = await import("../config/firebaseAdmin.js");
  const { FieldValue } = await import("firebase-admin/firestore");
  const { TODAS_PERMISSOES } = await import("../config/permissoes.js");
  const { salvarProduto, alterarPublicacao } = await import("../servicos/produtosAdmin.js");
  const { reconstruirIndiceCatalogo, reconstruirVitrine } = await import("../servicos/catalogo.js");
  const { CONFIGURACAO_PADRAO } = await import("../servicos/configuracaoLoja.js");

  /* ---------- contas ---------- */
  async function garantirUsuario(uid: string, email: string, nome: string) {
    const existente = await adminAuth.getUser(uid).catch(() => null);
    if (existente) return existente;
    return adminAuth.createUser({ uid, email, password: SENHA_LOCAL, displayName: nome, emailVerified: true });
  }

  await garantirUsuario(UID_PROPRIETARIO, "proprietario@example.com", "Proprietária Demo");
  await adminAuth.setCustomUserClaims(UID_PROPRIETARIO, { admin: true, cargo: "super_admin", versaoPermissoes: 1 });
  await adminDb.collection("administradores").doc(UID_PROPRIETARIO).set({
    uid: UID_PROPRIETARIO, nome: "Proprietária Demo", email: "proprietario@example.com", cargo: "super_admin", status: "ativo",
    permissoes: [...TODAS_PERMISSOES], versaoPermissoes: 1, criadoEm: FieldValue.serverTimestamp(),
  });

  await garantirUsuario("operador-local", "operador@example.com", "Operador Demo");
  await adminAuth.setCustomUserClaims("operador-local", { admin: true, cargo: "operador", versaoPermissoes: 1 });
  const { obterPermissoesCargo } = await import("../config/permissoes.js");
  await adminDb.collection("administradores").doc("operador-local").set({
    uid: "operador-local", nome: "Operador Demo", email: "operador@example.com", cargo: "operador", status: "ativo",
    permissoes: obterPermissoesCargo("operador"), versaoPermissoes: 1, criadoEm: FieldValue.serverTimestamp(),
  });

  await garantirUsuario("cliente-local", "cliente@example.com", "Cliente Demo");
  await adminDb.collection("clientes").doc("cliente-local").set({
    nome: "Cliente Demo", email: "cliente@example.com", emailNormalizado: "cliente@example.com",
    telefone: "11999990000", cpf: null, dataNascimento: "1990-01-01", bloqueado: false, totalPedidos: 0, totalGastoCentavos: 0,
    consentimentos: { marketing: false }, criadoEm: FieldValue.serverTimestamp(), atualizadoEm: FieldValue.serverTimestamp(),
  }, { merge: true });

  /* ---------- configuração ---------- */
  await adminDb.collection("configuracoes").doc("loja").set({
    ...CONFIGURACAO_PADRAO,
    loja: { ...CONFIGURACAO_PADRAO.loja, emailAtendimento: "atendimento@example.com", whatsapp: "5511999990000" },
    // Faixas DEMONSTRATIVAS (valores fictícios). Em produção, cadastre as suas em Painel > Configurações > Frete.
    frete: {
      ...CONFIGURACAO_PADRAO.frete,
      freteGratisAcimaCentavos: 29900,
      faixas: [
        { id: "sudeste", nome: "Entrega econômica", transportadora: "Correios", ufs: ["SP", "RJ", "MG", "ES"], cepInicio: null, cepFim: null, valorCentavos: 1890, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 400, prazoMinDias: 3, prazoMaxDias: 7, ativo: true },
        { id: "sudeste-expressa", nome: "Entrega expressa", transportadora: "Correios", ufs: ["SP", "RJ", "MG", "ES"], cepInicio: null, cepFim: null, valorCentavos: 3290, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 700, prazoMinDias: 1, prazoMaxDias: 3, ativo: true },
        { id: "brasil", nome: "Entrega econômica", transportadora: "Correios", ufs: [], cepInicio: null, cepFim: null, valorCentavos: 2990, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 600, prazoMinDias: 6, prazoMaxDias: 14, ativo: true },
      ],
    },
  });

  /* ---------- categorias ---------- */
  const categorias = [
    { id: "bem-estar", codigo: "BEM", nome: "Bem-estar íntimo", descricao: "Géis, óleos e cosméticos para o autocuidado.", ordem: 1 },
    { id: "brinquedos", codigo: "BRI", nome: "Brinquedos", descricao: "Vibradores e acessórios para explorar o prazer.", ordem: 2 },
    { id: "lingerie", codigo: "LIN", nome: "Lingerie", descricao: "Peças para se sentir bem com o próprio corpo.", ordem: 3 },
    { id: "kits", codigo: "KIT", nome: "Kits e presentes", descricao: "Combinações prontas para presentear.", ordem: 4 },
    { id: "lubrificantes", codigo: "LUB", nome: "Lubrificantes", descricao: "Base água, silicone e híbridos.", ordem: 1, paiId: "bem-estar" },
  ];
  for (const c of categorias) {
    await adminDb.collection("categorias").doc(c.id).set({
      codigo: c.codigo, nome: c.nome, slug: c.id, descricao: c.descricao, paiId: c.paiId ?? null, imagemUrl: null, ordem: c.ordem, ativa: true,
      seoTitulo: null, seoDescricao: null, atualizadoEm: FieldValue.serverTimestamp(),
    });
  }

  /* ---------- imagens ---------- */
  const bucket = adminStorage.bucket();
  const pastaImagens = join(__dirname, "..", "..", "seed", "imagens");
  async function enviarImagem(nome: string, produtoId: string) {
    const caminho = `produtos/${produtoId}/${nome}.png`;
    const token = randomUUID();
    await bucket.file(caminho).save(readFileSync(join(pastaImagens, `${nome}.png`)), {
      contentType: "image/png", resumable: false, metadata: { metadata: { firebaseStorageDownloadTokens: token } },
    });
    return {
      url: `http://${process.env.FIREBASE_STORAGE_EMULATOR_HOST}/v0/b/${bucket.name}/o/${encodeURIComponent(caminho)}?alt=media&token=${token}`,
      caminhoStorage: caminho, alt: "",
    };
  }

  /* ---------- produtos ---------- */
  const produtos = [
    { sku: "DEMO-GEL-01", nome: "Gel lubrificante base água 60 ml", img: "gel", cats: ["bem-estar", "lubrificantes"], preco: 3990, promo: 3290, estoque: 25, destaque: true },
    { sku: "DEMO-OLEO-01", nome: "Óleo de massagem sensorial 120 ml", img: "oleo", cats: ["bem-estar"], preco: 5490, promo: null, estoque: 12, destaque: true, novidade: true },
    { sku: "DEMO-VELA-01", nome: "Vela de massagem aromática", img: "vela", cats: ["bem-estar"], preco: 6990, promo: null, estoque: 2, destaque: false },
    { sku: "DEMO-VIB-01", nome: "Vibrador recarregável em silicone", img: "vibrador", cats: ["brinquedos"], preco: 18990, promo: 15990, estoque: 8, destaque: true, variacoes: true },
    { sku: "DEMO-LING-01", nome: "Body de renda", img: "lingerie", cats: ["lingerie"], preco: 12990, promo: null, estoque: 0, destaque: false, novidade: true, tamanhos: true },
    { sku: "DEMO-KIT-01", nome: "Kit presente bem-estar", img: "kit", cats: ["kits"], preco: 14990, promo: null, estoque: 5, destaque: true },
    { sku: "DEMO-COSM-01", nome: "Hidratante íntimo 100 g", img: "cosmetico", cats: ["bem-estar"], preco: 4590, promo: null, estoque: 30, destaque: false },
    { sku: "DEMO-ACES-01", nome: "Venda de cetim", img: "acessorio", cats: ["brinquedos"], preco: 2990, promo: null, estoque: 40, destaque: false, novidade: true },
  ];

  for (const p of produtos) {
    const existente = await adminDb.collection("produtos").where("nome", "==", p.nome).limit(1).get();
    if (!existente.empty) continue;
    const id = adminDb.collection("produtos").doc().id;
    const imagem = await enviarImagem(p.img, id);
    const variacoes = p.variacoes
      ? [
          { gtin: null, nome: "Rosa", atributos: { Cor: "Rosa" }, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: 1, controlarEstoque: true, pesoGramas: null, ativo: true },
          { gtin: null, nome: "Roxo", atributos: { Cor: "Roxo" }, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: 1, controlarEstoque: true, pesoGramas: null, ativo: true },
        ]
      : p.tamanhos
        ? ["P", "M", "G"].map((t) => ({ gtin: null, nome: t, atributos: { Tamanho: t }, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: 1, controlarEstoque: true, pesoGramas: null, ativo: true }))
        : [];
    await salvarProduto(null, {
      nome: p.nome, gtin: null, linkOrigem: null, marca: "Marca Demo", fabricante: null, fornecedorId: null, categoriaIds: p.cats, tags: [p.img],
      descricaoCurta: "Produto de demonstração do emulador local.",
      descricaoCompleta: "Este produto existe apenas no ambiente de desenvolvimento para testar a loja. Cadastre seus produtos reais pelo painel administrativo.",
      caracteristicas: ["Produto de demonstração"], beneficios: [], modoDeUso: "Siga as orientações do fabricante.", composicao: null, precaucoes: ["Uso adulto."],
      precoCentavos: p.preco, precoPromocionalCentavos: p.promo, promocaoInicio: null, promocaoFim: null, custoCentavos: Math.round(p.preco * 0.45),
      controlarEstoque: true, estoqueMinimo: 3, opcoes: p.variacoes ? ["Cor"] : p.tamanhos ? ["Tamanho"] : [], variacoes,
      imagens: [imagem], videos: [], dimensoes: { pesoGramas: 300, alturaCm: 5, larguraCm: 12, comprimentoCm: 16 },
      seoTitulo: null, seoDescricao: null, classificacaoAdulta: true, destaque: p.destaque, novidade: Boolean(p.novidade),
    }, null, variacoes.length ? 0 : p.estoque, "seed", id);

    if (variacoes.length) {
      // Estoque das variações via movimentação registrada.
      const { movimentarEstoque } = await import("../servicos/produtosAdmin.js");
      const doc = (await adminDb.collection("produtos").doc(id).get()).data() as { variacoes: { id: string }[] };
      for (const v of doc.variacoes) await movimentarEstoque(id, v.id, "entrada", p.estoque, "Estoque inicial (demonstração)", "seed");
    }
    await alterarPublicacao(id, "publicado", "seed");
  }

  /* ---------- banners ---------- */
  await adminDb.collection("banners").doc("boas-vindas").set({
    titulo: "Prazer com cuidado e discrição",
    subtitulo: "Bem-estar íntimo, entregue em embalagem neutra.",
    imagemUrl: null, imagemMobileUrl: null, link: "/produtos", textoBotao: "Ver produtos",
    posicao: "hero", ordem: 0, ativo: true, inicio: null, fim: null,
  });

  /* ---------- cupom ---------- */
  await adminDb.collection("cupons").doc("BEMVINDA10").set({
    codigo: "BEMVINDA10", descricao: "10% na primeira compra (demonstração)", tipo: "percentual", valor: 1000,
    minimoCentavos: 5000, maximoDescontoCentavos: null, inicio: null, fim: null, limiteUsos: null, limitePorCliente: 1,
    categoriaIds: [], ativo: true, usos: 0, criadoEm: FieldValue.serverTimestamp(),
  });

  const total = await reconstruirIndiceCatalogo();
  await reconstruirVitrine();
  console.log(`Seed concluído: ${total} produtos publicados no índice.`);
  console.log("Contas locais (somente emulador): proprietario@example.com, operador@example.com, cliente@example.com");
  console.log(`Senha local das contas de demonstração: ${SENHA_LOCAL}`);
}

principal().then(() => process.exit(0)).catch((erro: unknown) => {
  console.error(erro);
  process.exit(1);
});
