import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, getDocs, collection, query, where, serverTimestamp, deleteDoc } from "firebase/firestore";

/* Testes das regras do Firestore (emulador). */

let env: RulesTestEnvironment;

beforeAll(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080").split(":");
  env = await initializeTestEnvironment({
    projectId: "demo-inniger-regras",
    firestore: { rules: readFileSync(resolve(__dirname, "../../../firestore.rules"), "utf8"), host, port: Number(port) },
  });
});

afterAll(async () => env?.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "catalogo/p1"), { publicado: true, nome: "Produto" });
    await setDoc(doc(db, "produtos/p1"), { nome: "Produto", custoCentavos: 100 });
    await setDoc(doc(db, "pedidos/INN-AAAAAAAA"), { usuarioId: "cliente1", status: "pago" });
    await setDoc(doc(db, "pedidos/INN-BBBBBBBB"), { usuarioId: "cliente2", status: "pago" });
    await setDoc(doc(db, "clientes/cliente1"), { nome: "Cliente 1" });
    await setDoc(doc(db, "configuracoes/loja"), { segredo: true });
    await setDoc(doc(db, "cupons/BEMVINDA"), { tipo: "percentual" });
    await setDoc(doc(db, "administradores/operador1"), { status: "ativo", cargo: "operador", permissoes: ["produtos:visualizar"] });
    await setDoc(doc(db, "administradores/bloqueado1"), { status: "bloqueado", cargo: "gerente", permissoes: ["pedidos:visualizar", "produtos:visualizar"] });
    await setDoc(doc(db, "avaliacoes/a1"), { status: "aprovada", usuarioId: "x" });
    await setDoc(doc(db, "avaliacoes/a2"), { status: "pendente", usuarioId: "x" });
  });
});

const cliente = (uid: string) => env.authenticatedContext(uid, { email_verified: true, firebase: { sign_in_provider: "password" } }).firestore();
const anonimo = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const admin = (uid: string, cargo: string) => env.authenticatedContext(uid, { admin: true, cargo, email_verified: true, firebase: { sign_in_provider: "password" } }).firestore();

describe("vitrine pública", () => {
  it("qualquer pessoa lê o catálogo, mas ninguém escreve", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, "catalogo/p1")));
    await assertSucceeds(getDocs(collection(db, "catalogo")));
    await assertFails(setDoc(doc(db, "catalogo/p2"), { publicado: true }));
    await assertFails(setDoc(doc(cliente("cliente1"), "catalogo/p1"), { precoCentavos: 1 }));
  });
  it("produto interno (custos) não é público", async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), "produtos/p1")));
    await assertFails(getDoc(doc(cliente("cliente1"), "produtos/p1")));
  });
  it("avaliações pendentes não são públicas", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, "avaliacoes/a1")));
    await assertFails(getDoc(doc(db, "avaliacoes/a2")));
  });
});

describe("dados do cliente (IDOR)", () => {
  it("lê apenas os próprios pedidos", async () => {
    await assertSucceeds(getDoc(doc(cliente("cliente1"), "pedidos/INN-AAAAAAAA")));
    await assertFails(getDoc(doc(cliente("cliente1"), "pedidos/INN-BBBBBBBB")));
    await assertSucceeds(getDocs(query(collection(cliente("cliente1"), "pedidos"), where("usuarioId", "==", "cliente1"))));
    await assertFails(getDocs(collection(cliente("cliente1"), "pedidos")));
  });
  it("não cria nem altera pedidos", async () => {
    await assertFails(setDoc(doc(cliente("cliente1"), "pedidos/INN-CCCCCCCC"), { usuarioId: "cliente1", valores: { totalCentavos: 1 } }));
    await assertFails(setDoc(doc(cliente("cliente1"), "pedidos/INN-AAAAAAAA"), { status: "entregue" }, { merge: true }));
  });
  it("perfil: lê o próprio, não lê o de outros, não escreve diretamente", async () => {
    await assertSucceeds(getDoc(doc(cliente("cliente1"), "clientes/cliente1")));
    await assertFails(getDoc(doc(cliente("cliente2"), "clientes/cliente1")));
    await assertFails(setDoc(doc(cliente("cliente1"), "clientes/cliente1"), { bloqueado: false }));
  });
  it("favoritos: somente conta completa, formato restrito", async () => {
    await assertSucceeds(setDoc(doc(cliente("cliente1"), "clientes/cliente1/favoritos/p1"), { adicionadoEm: serverTimestamp() }));
    await assertFails(setDoc(doc(cliente("cliente1"), "clientes/cliente1/favoritos/p2"), { adicionadoEm: serverTimestamp(), extra: 1 }));
    await assertFails(setDoc(doc(cliente("cliente2"), "clientes/cliente1/favoritos/p3"), { adicionadoEm: serverTimestamp() }));
    await assertFails(setDoc(doc(anonimo("anon1"), "clientes/anon1/favoritos/p1"), { adicionadoEm: serverTimestamp() }));
    await assertSucceeds(deleteDoc(doc(cliente("cliente1"), "clientes/cliente1/favoritos/p1")));
  });
  it("carrinho: dono escreve formato válido; visitante anônimo também", async () => {
    await assertSucceeds(setDoc(doc(cliente("cliente1"), "clientes/cliente1/carrinho/atual"), { itens: [], atualizadoEm: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(anonimo("anon1"), "clientes/anon1/carrinho/atual"), { itens: [{ produtoId: "p1", quantidade: 1 }], atualizadoEm: serverTimestamp() }));
    await assertFails(setDoc(doc(cliente("cliente1"), "clientes/cliente1/carrinho/outro"), { itens: [], atualizadoEm: serverTimestamp() }));
    await assertFails(setDoc(doc(cliente("cliente1"), "clientes/cliente1/carrinho/atual"), { itens: [], atualizadoEm: serverTimestamp(), precoTotal: 1 }));
    await assertFails(setDoc(doc(cliente("cliente2"), "clientes/cliente1/carrinho/atual"), { itens: [], atualizadoEm: serverTimestamp() }));
  });
});

describe("administração", () => {
  it("permissão vem do registro ativo, não só da claim", async () => {
    await assertSucceeds(getDoc(doc(admin("operador1", "operador"), "produtos/p1")));
    await assertFails(getDoc(doc(admin("operador1", "operador"), "pedidos/INN-BBBBBBBB")));
    await assertFails(getDoc(doc(admin("bloqueado1", "gerente"), "produtos/p1")));
    await assertFails(getDoc(doc(admin("intruso", "super_admin"), "produtos/p1")));
    await assertFails(getDoc(doc(admin("operador1", "gerente"), "produtos/p1")));
  });
  it("configurações e cupons nunca são lidos/escritos por clientes", async () => {
    await assertFails(getDoc(doc(cliente("cliente1"), "configuracoes/loja")));
    await assertFails(getDoc(doc(cliente("cliente1"), "cupons/BEMVINDA")));
    await assertFails(setDoc(doc(cliente("cliente1"), "cupons/BEMVINDA"), { usos: 0 }));
    await assertFails(setDoc(doc(admin("operador1", "operador"), "configuracoes/loja"), { x: 1 }));
  });
  it("cliente não se promove a administrador", async () => {
    await assertFails(setDoc(doc(cliente("cliente1"), "administradores/cliente1"), { status: "ativo", cargo: "super_admin" }));
  });
});
