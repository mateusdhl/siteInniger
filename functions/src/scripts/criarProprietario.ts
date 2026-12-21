/* =========================================================
   INNIGER - CRIAR / PROMOVER A CONTA DO PROPRIETÁRIO

   Executado manualmente pelo proprietário, uma única vez,
   com credenciais próprias (Application Default Credentials):

     gcloud auth application-default login
     cd functions && npm run build
     GOOGLE_CLOUD_PROJECT=inniger-32ce2 node lib/scripts/criarProprietario.js \
       --email voce@seudominio.com.br --nome "Seu Nome" --confirmar

   O script:
   1. cria a conta no Firebase Auth (sem senha conhecida) ou
      reutiliza a existente com esse e-mail;
   2. grava administradores/{uid} com cargo super_admin;
   3. define as claims { admin, cargo, versaoPermissoes };
   4. imprime o UID, que deve ir para INNIGER_SUPER_ADMIN_UID
      (functions/.env.<projeto>) antes do deploy.

   Depois, use "Esqueci minha senha" em /admin/login para
   definir a senha e confirme o e-mail.
   Nada é feito sem a flag --confirmar.
========================================================= */

function argumento(nome: string): string | null {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
}

async function principal(): Promise<void> {
  const email = argumento("email")?.trim().toLowerCase() ?? "";
  const nome = argumento("nome")?.trim() ?? "";
  const confirmar = process.argv.includes("--confirmar");
  const projeto = process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCLOUD_PROJECT;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || nome.length < 3) {
    throw new Error("Informe --email válido e --nome (mínimo 3 caracteres).");
  }
  if (!projeto) throw new Error("Defina GOOGLE_CLOUD_PROJECT com o ID do projeto Firebase.");

  console.log(`Projeto: ${projeto}`);
  console.log(`Conta: ${email.replace(/^(.).*(@.*)$/, "$1***$2")}`);
  if (!confirmar) {
    console.log("Simulação: nada foi alterado. Repita com --confirmar para aplicar.");
    return;
  }

  const { adminAuth, adminDb } = await import("../config/firebaseAdmin.js");
  const { FieldValue } = await import("firebase-admin/firestore");
  const { TODAS_PERMISSOES } = await import("../config/permissoes.js");
  const { randomBytes } = await import("node:crypto");

  let usuario = await adminAuth.getUserByEmail(email).catch(() => null);
  if (!usuario) {
    usuario = await adminAuth.createUser({ email, displayName: nome, password: randomBytes(24).toString("base64url"), emailVerified: false });
    console.log("Conta criada no Firebase Auth.");
  }

  const ref = adminDb.collection("administradores").doc(usuario.uid);
  const atual = await ref.get();
  const versao = ((atual.data()?.versaoPermissoes as number | undefined) ?? 0) + 1;
  await ref.set({
    uid: usuario.uid, nome, email, cargo: "super_admin", status: "ativo", permissoes: [...TODAS_PERMISSOES], versaoPermissoes: versao,
    atualizadoEm: FieldValue.serverTimestamp(),
    ...(atual.exists ? {} : { criadoEm: FieldValue.serverTimestamp() }),
  }, { merge: true });
  await adminAuth.setCustomUserClaims(usuario.uid, { admin: true, cargo: "super_admin", versaoPermissoes: versao });
  await adminAuth.revokeRefreshTokens(usuario.uid);

  console.log("\nProprietário configurado.");
  console.log(`INNIGER_SUPER_ADMIN_UID=${usuario.uid}`);
  console.log("Coloque a linha acima em functions/.env.<projeto> e faça o deploy das functions.");
}

principal().catch((erro: unknown) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
