import { beforeEach, describe, expect, it } from "vitest";

/*
 * Vídeos de produto contra o emulador (Firestore + Storage):
 * link do YouTube normalizado, arquivo conferido no Storage,
 * recusas e projeção pública.
 */

const { adminDb, adminStorage } = await import("../../src/config/firebaseAdmin");
const { salvarProduto, alterarPublicacao, esquemaProduto } = await import("../../src/servicos/produtosAdmin");

const colecoes = ["produtos", "categorias", "reservasSku", "reservasSlug", "contadoresSku", "catalogo", "catalogoIndice", "movimentacoesEstoque"];

async function limpar() {
  for (const nome of colecoes) {
    const docs = await adminDb.collection(nome).listDocuments();
    await Promise.all(docs.map((d) => adminDb.recursiveDelete(d)));
  }
  await adminStorage.bucket().deleteFiles({ prefix: "produtos/" }).catch(() => undefined);
}

let contador = 0;

// Produto completo, para que possa ser publicado (exige imagem, categoria e descrição).
function entrada(videos: unknown[]) {
  contador++;
  return esquemaProduto.parse({
    nome: `Produto com vídeo ${contador}`,
    precoCentavos: 1000,
    descricaoCurta: "Descrição curta",
    descricaoCompleta: "Descrição completa do produto de teste.",
    dimensoes: { pesoGramas: 100, alturaCm: 2, larguraCm: 3, comprimentoCm: 4 },
    categoriaIds: ["cat-midia"],
    imagens: [{
      url: `https://firebasestorage.googleapis.com/v0/b/${adminStorage.bucket().name}/o/produtos%2Ffoto.jpg?alt=media`,
      caminhoStorage: "produtos/foto.jpg",
      alt: "",
    }],
    videos,
  });
}

async function enviarArquivo(caminho: string, conteudo: Buffer, contentType: string) {
  await adminStorage.bucket().file(caminho).save(conteudo, { contentType, resumable: false });
  return `https://firebasestorage.googleapis.com/v0/b/${adminStorage.bucket().name}/o/${encodeURIComponent(caminho)}?alt=media&token=teste`;
}

describe("vídeos de produto", () => {
  beforeEach(async () => {
    await limpar();
    await adminDb.collection("categorias").doc("cat-midia").set({ nome: "Mídia", slug: "midia", ativa: true, ordem: 1, paiId: null, codigo: "MID" });
  });

  it("link do YouTube é normalizado e guarda só o identificador", async () => {
    const r = await salvarProduto(null, entrada([{ tipo: "youtube", url: "https://youtu.be/dQw4w9WgXcQ?si=abc" }]), null, 0, "admin-teste", null);
    const doc = await adminDb.collection("produtos").doc(r.id).get();
    expect(doc.data()?.videos).toEqual([
      { id: expect.any(String), tipo: "youtube", youtubeId: "dQw4w9WgXcQ", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", ordem: 0 },
    ]);
  });

  it("recusa link que não é do YouTube", async () => {
    await expect(salvarProduto(null, entrada([{ tipo: "youtube", url: "https://exemplo.com/video" }]), null, 0, "admin-teste", null))
      .rejects.toMatchObject({ code: "invalid-argument" });
  });

  it("aceita arquivo MP4 enviado para a pasta do produto", async () => {
    const novoId = adminDb.collection("produtos").doc().id;
    const caminho = `produtos/${novoId}/video-1.mp4`;
    const url = await enviarArquivo(caminho, Buffer.alloc(2048), "video/mp4");
    const r = await salvarProduto(null, entrada([{ tipo: "arquivo", url, caminhoStorage: caminho }]), null, 0, "admin-teste", novoId);
    const doc = await adminDb.collection("produtos").doc(r.id).get();
    const video = (doc.data()?.videos as Record<string, unknown>[])[0];
    expect(video).toMatchObject({ tipo: "arquivo", caminhoStorage: caminho, tipoConteudo: "video/mp4", tamanhoBytes: 2048 });
  });

  it("recusa arquivo que não é vídeo", async () => {
    const novoId = adminDb.collection("produtos").doc().id;
    const caminho = `produtos/${novoId}/falso.mp4`;
    const url = await enviarArquivo(caminho, Buffer.alloc(100), "image/png");
    await expect(salvarProduto(null, entrada([{ tipo: "arquivo", url, caminhoStorage: caminho }]), null, 0, "admin-teste", novoId))
      .rejects.toThrow(/MP4 ou WebM/);
  });

  it("recusa arquivo de outro produto", async () => {
    const outro = adminDb.collection("produtos").doc().id;
    const novoId = adminDb.collection("produtos").doc().id;
    const caminho = `produtos/${outro}/video.mp4`;
    const url = await enviarArquivo(caminho, Buffer.alloc(100), "video/mp4");
    await expect(salvarProduto(null, entrada([{ tipo: "arquivo", url, caminhoStorage: caminho }]), null, 0, "admin-teste", novoId))
      .rejects.toThrow(/não pertence/);
  });

  it("recusa arquivo que não foi enviado", async () => {
    const novoId = adminDb.collection("produtos").doc().id;
    const caminho = `produtos/${novoId}/nao-existe.mp4`;
    const url = `https://firebasestorage.googleapis.com/v0/b/${adminStorage.bucket().name}/o/${encodeURIComponent(caminho)}?alt=media`;
    await expect(salvarProduto(null, entrada([{ tipo: "arquivo", url, caminhoStorage: caminho }]), null, 0, "admin-teste", novoId))
      .rejects.toThrow(/não foi encontrado/);
  });

  it("recusa endereço de download fora do Storage", async () => {
    const novoId = adminDb.collection("produtos").doc().id;
    const caminho = `produtos/${novoId}/video.mp4`;
    await enviarArquivo(caminho, Buffer.alloc(100), "video/mp4");
    await expect(salvarProduto(null, entrada([{ tipo: "arquivo", url: "https://exemplo.com/video.mp4", caminhoStorage: caminho }]), null, 0, "admin-teste", novoId))
      .rejects.toThrow(/endereço de download/);
  });

  it("no máximo 3 vídeos por produto", () => {
    const quatro = Array.from({ length: 4 }, () => ({ tipo: "youtube", url: "https://youtu.be/dQw4w9WgXcQ" }));
    expect(() => entrada(quatro)).toThrow();
  });

  it("vídeo aparece na projeção pública sem o endereço interno", async () => {
    const r = await salvarProduto(null, entrada([{ tipo: "youtube", url: "https://youtu.be/dQw4w9WgXcQ" }]), null, 0, "admin-teste", null);
    await alterarPublicacao(r.id, "publicado", "admin-teste");
    const publico = (await adminDb.collection("catalogo").doc(r.id).get()).data();
    expect(publico?.videos).toEqual([{ tipo: "youtube", youtubeId: "dQw4w9WgXcQ" }]);
  });
});
