/* =========================================================
   INNIGER - CÓDIGOS DAS CATEGORIAS EXISTENTES

   Categorias criadas antes do SKU automático não têm
   código. Este script gera o código de cada uma, sem
   alterar categorias que já têm código.

     cd functions && npm run build
     GOOGLE_CLOUD_PROJECT=inniger-32ce2 node lib/scripts/gerarCodigosCategorias.js
     GOOGLE_CLOUD_PROJECT=inniger-32ce2 node lib/scripts/gerarCodigosCategorias.js --confirmar

   Sem --confirmar, só mostra o plano. Nenhum produto
   nem SKU existente é alterado.
========================================================= */

const LOTE = 400;

async function principal(): Promise<void> {
  const projeto = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;

  if (!projeto) {
    throw new Error("Defina GOOGLE_CLOUD_PROJECT com o ID do projeto Firebase.");
  }

  const confirmar = process.argv.includes("--confirmar");

  const { adminDb } = await import("../config/firebaseAdmin.js");
  const { FieldValue } = await import("firebase-admin/firestore");
  const { CODIGO_CATEGORIA_PADRAO, codigoCategoriaValido, gerarCodigoCategoria } =
    await import("../dominio/sku.js");

  console.log(`Projeto: ${projeto}`);

  const categorias = await adminDb.collection("categorias").get();

  const ocupados = new Set<string>([CODIGO_CATEGORIA_PADRAO]);
  const codigosRepetidos: string[] = [];

  for (const doc of categorias.docs) {
    const codigo = doc.data().codigo as string | undefined;

    if (!codigo) continue;

    if (ocupados.has(codigo)) codigosRepetidos.push(`${doc.data().nome} (${codigo})`);

    ocupados.add(codigo);
  }

  if (codigosRepetidos.length > 0) {
    throw new Error(
      `Códigos repetidos nas categorias: ${codigosRepetidos.join(", ")}. Corrija no painel antes de continuar.`,
    );
  }

  const pendentes = categorias.docs
    .filter((doc) => !doc.data().codigo)
    .sort((a, b) => String(a.data().nome).localeCompare(String(b.data().nome), "pt-BR"));

  const plano: { id: string; nome: string; codigo: string }[] = [];
  const semCodigo: string[] = [];

  for (const doc of pendentes) {
    const nome = String(doc.data().nome ?? "");
    const codigo = gerarCodigoCategoria(nome, ocupados);

    if (!codigo || !codigoCategoriaValido(codigo)) {
      semCodigo.push(nome);
      continue;
    }

    ocupados.add(codigo);
    plano.push({ id: doc.id, nome, codigo });
  }

  if (plano.length === 0 && semCodigo.length === 0) {
    console.log("Todas as categorias já têm código. Nada a fazer.");
    return;
  }

  console.table(plano.map((p) => ({ categoria: p.nome, codigo: p.codigo })));

  if (semCodigo.length > 0) {
    console.warn(`Sem código gerado automaticamente (informe pelo painel): ${semCodigo.join(", ")}`);
  }

  if (!confirmar) {
    console.log(`Simulação: nada foi alterado. Repita com --confirmar para gravar ${plano.length} código(s).`);
    return;
  }

  for (let inicio = 0; inicio < plano.length; inicio += LOTE) {
    const lote = adminDb.batch();

    for (const item of plano.slice(inicio, inicio + LOTE)) {
      lote.update(adminDb.collection("categorias").doc(item.id), {
        codigo: item.codigo,
        atualizadoEm: FieldValue.serverTimestamp(),
      });
    }

    await lote.commit();
  }

  console.log(`${plano.length} código(s) gravado(s).`);
}

principal().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
