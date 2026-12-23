import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { getBytes, ref, uploadBytes } from "firebase/storage";

/* Testes das regras do Cloud Storage (emulador): fotos e vídeos de produto. */

let env: RulesTestEnvironment;

const MB = 1024 * 1024;

beforeAll(async () => {
  const [fsHost, fsPort] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
  const [stHost, stPort] = (process.env.FIREBASE_STORAGE_EMULATOR_HOST ?? "127.0.0.1:9199").split(":");
  // Mesmo projeto do emulador: com singleProjectMode, o Storage consulta o Firestore deste projeto.
  env = await initializeTestEnvironment({
    projectId: "demo-inniger",
    firestore: { rules: readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8"), host: fsHost, port: Number(fsPort) },
    storage: { rules: readFileSync(resolve(__dirname, "../../../storage.rules"), "utf8"), host: stHost, port: Number(stPort) },
  });
});

afterAll(async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await deleteDoc(doc(ctx.firestore(), "administradores/midia1"));
    await deleteDoc(doc(ctx.firestore(), "administradores/semmidia1"));
  });
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "administradores/midia1"), { status: "ativo", cargo: "operador", permissoes: ["midias:enviar"] });
    await setDoc(doc(db, "administradores/semmidia1"), { status: "ativo", cargo: "operador", permissoes: ["produtos:visualizar"] });
  });
});

const admin = (uid: string, cargo = "operador") =>
  env.authenticatedContext(uid, { admin: true, cargo, email_verified: true, firebase: { sign_in_provider: "password" } }).storage();

const bytes = (tamanho: number) => new Uint8Array(tamanho);

describe("vídeos de produto", () => {
  it("admin com permissão envia MP4 e WebM para produtos/", async () => {
    const st = admin("midia1");
    await assertSucceeds(uploadBytes(ref(st, "produtos/p1/video-1.mp4"), bytes(1000), { contentType: "video/mp4" }));
    await assertSucceeds(uploadBytes(ref(st, "produtos/p1/video-2.webm"), bytes(1000), { contentType: "video/webm" }));
  });

  it("aceita vídeo até 30 MB, mas não acima disso", async () => {
    const st = admin("midia1");
    await assertSucceeds(uploadBytes(ref(st, "produtos/p1/no-limite.mp4"), bytes(30 * MB), { contentType: "video/mp4" }));
    await assertFails(uploadBytes(ref(st, "produtos/p1/acima.mp4"), bytes(30 * MB + 1), { contentType: "video/mp4" }));
  });

  it("recusa outros formatos de vídeo e arquivos que se passam por vídeo", async () => {
    const st = admin("midia1");
    await assertFails(uploadBytes(ref(st, "produtos/p1/video.mov"), bytes(1000), { contentType: "video/quicktime" }));
    // Um PNG com nome .mp4 é imagem válida para a regra; quem recusa como vídeo é o backend (midia.test.ts).
  });

  it("não aceita vídeo fora de produtos/", async () => {
    const st = admin("midia1");
    await assertFails(uploadBytes(ref(st, "categorias/c1/video.mp4"), bytes(1000), { contentType: "video/mp4" }));
    await assertFails(uploadBytes(ref(st, "banners/b1/video.mp4"), bytes(1000), { contentType: "video/mp4" }));
  });

  it("admin sem permissão de mídia não envia", async () => {
    await assertFails(uploadBytes(ref(admin("semmidia1"), "produtos/p1/video.mp4"), bytes(1000), { contentType: "video/mp4" }));
  });

  it("cliente e visitante não enviam", async () => {
    const cliente = env.authenticatedContext("cliente1", { email_verified: true }).storage();
    const visitante = env.unauthenticatedContext().storage();
    await assertFails(uploadBytes(ref(cliente, "produtos/p1/video.mp4"), bytes(1000), { contentType: "video/mp4" }));
    await assertFails(uploadBytes(ref(visitante, "produtos/p1/video.mp4"), bytes(1000), { contentType: "video/mp4" }));
  });

  it("vídeo publicado pode ser lido por qualquer pessoa", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadBytes(ref(ctx.storage(), "produtos/p1/publico.mp4"), bytes(1000), { contentType: "video/mp4" });
    });
    await assertSucceeds(getBytes(ref(env.unauthenticatedContext().storage(), "produtos/p1/publico.mp4")));
  });
});

describe("fotos continuam funcionando", () => {
  it("admin envia imagem JPEG para produtos/", async () => {
    await assertSucceeds(uploadBytes(ref(admin("midia1"), "produtos/p1/foto.jpg"), bytes(1000), { contentType: "image/jpeg" }));
  });

  it("imagem acima de 5 MB é recusada", async () => {
    await assertFails(uploadBytes(ref(admin("midia1"), "produtos/p1/grande.jpg"), bytes(6 * MB), { contentType: "image/jpeg" }));
  });
});
