import { describe, expect, it } from "vitest";
import { extrairIdYoutube, tipoVideoPermitido, LIMITE_VIDEO_BYTES } from "../src/dominio/midia";

describe("link do YouTube", () => {
  const id = "dQw4w9WgXcQ";

  it("aceita os formatos comuns", () => {
    expect(extrairIdYoutube(`https://www.youtube.com/watch?v=${id}`)).toBe(id);
    expect(extrairIdYoutube(`https://youtube.com/watch?v=${id}&t=30`)).toBe(id);
    expect(extrairIdYoutube(`https://m.youtube.com/watch?v=${id}`)).toBe(id);
    expect(extrairIdYoutube(`https://youtu.be/${id}?si=abc`)).toBe(id);
    expect(extrairIdYoutube(`https://www.youtube.com/shorts/${id}`)).toBe(id);
    expect(extrairIdYoutube(`https://www.youtube.com/embed/${id}`)).toBe(id);
  });

  it("recusa outros sites e esquemas", () => {
    expect(extrairIdYoutube(`http://www.youtube.com/watch?v=${id}`)).toBeNull();
    expect(extrairIdYoutube(`https://exemplo.com/watch?v=${id}`)).toBeNull();
    expect(extrairIdYoutube(`https://youtube.com.evil.com/watch?v=${id}`)).toBeNull();
    expect(extrairIdYoutube(`javascript:alert(1)`)).toBeNull();
  });

  it("recusa identificadores inválidos", () => {
    expect(extrairIdYoutube("https://www.youtube.com/watch?v=curto")).toBeNull();
    expect(extrairIdYoutube("https://www.youtube.com/watch?v=<script>x")).toBeNull();
    expect(extrairIdYoutube("https://www.youtube.com/watch")).toBeNull();
    expect(extrairIdYoutube("não é url")).toBeNull();
  });

  it("recusa credenciais na URL", () => {
    expect(extrairIdYoutube(`https://user:senha@www.youtube.com/watch?v=${id}`)).toBeNull();
  });
});

describe("arquivo de vídeo", () => {
  it("aceita MP4 e WebM e recusa o resto", () => {
    expect(tipoVideoPermitido("video/mp4")).toBe(true);
    expect(tipoVideoPermitido("video/webm")).toBe(true);
    expect(tipoVideoPermitido("video/quicktime")).toBe(false);
    expect(tipoVideoPermitido("image/png")).toBe(false);
  });

  it("limite de 30 MB", () => {
    expect(LIMITE_VIDEO_BYTES).toBe(30 * 1024 * 1024);
  });
});
