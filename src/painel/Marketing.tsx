import { useState, type FormEvent } from "react";
import { collection, doc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { db } from "../firebase";
import { obterStorage } from "../lib/storage";
import { chamar, mensagemErro } from "../lib/api";
import { formatarData, reais } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import { deCentavos, paraCentavos, Titulo, useColecao } from "./comum";

interface Cupom { codigo: string; descricao: string; tipo: "percentual" | "valor_fixo" | "frete_gratis"; valor: number; minimoCentavos: number; maximoDescontoCentavos: number | null; inicio: { toDate(): Date } | null; fim: { toDate(): Date } | null; limiteUsos: number | null; limitePorCliente: number | null; usos: number; ativo: boolean; categoriaIds: string[] }
interface Banner { titulo: string; subtitulo: string; imagemUrl: string | null; imagemMobileUrl: string | null; link: string | null; textoBotao: string | null; posicao: string; ordem: number; ativo: boolean; inicio: { toDate(): Date } | null; fim: { toDate(): Date } | null }

const dataInput = (d: { toDate(): Date } | null) => (d ? d.toDate().toISOString().slice(0, 10) : "");
const isoData = (v: string, fim = false) => (v ? new Date(`${v}T${fim ? "23:59:59" : "00:00:00"}-03:00`).toISOString() : null);

function Cupons({ pode }: { pode: boolean }) {
  const { itens, recarregar } = useColecao<Cupom>("cupons");
  const { avisar } = useAvisos();
  const vazio = { codigo: "", descricao: "", tipo: "percentual" as Cupom["tipo"], valor: "10", minimo: "", maximo: "", inicio: "", fim: "", limiteUsos: "", limitePorCliente: "1", ativo: true };
  const [f, setF] = useState<typeof vazio | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    const valor = f.tipo === "percentual" ? Math.round(Number(f.valor.replace(",", ".")) * 100) : f.tipo === "valor_fixo" ? paraCentavos(f.valor) ?? 0 : 0;
    try {
      await chamar("adminApi", "cupomSalvar", {
        codigo: f.codigo, descricao: f.descricao, tipo: f.tipo, valor, minimoCentavos: paraCentavos(f.minimo) ?? 0,
        maximoDescontoCentavos: paraCentavos(f.maximo), inicio: isoData(f.inicio), fim: isoData(f.fim, true),
        limiteUsos: f.limiteUsos ? Number(f.limiteUsos) : null, limitePorCliente: f.limitePorCliente ? Number(f.limitePorCliente) : null, categoriaIds: [], ativo: f.ativo,
      });
      avisar("Cupom salvo.", "sucesso"); setF(null); recarregar();
    } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  const descreve = (c: Cupom) => (c.tipo === "percentual" ? `${c.valor / 100}%` : c.tipo === "valor_fixo" ? reais(c.valor) : "Frete grátis");
  return (
    <section className="bloco">
      <div style={{ display: "flex", justifyContent: "space-between" }}><h2>Cupons</h2>{pode && <button className="btn btn-primario btn-pequeno" onClick={() => setF({ ...vazio })}>Novo cupom</button>}</div>
      {f && (
        <form onSubmit={salvar} className="bloco">
          <div className="grade-form">
            <label className="campo"><span>Código</span><input required pattern="[A-Za-z0-9_-]{3,30}" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value.toUpperCase() })} /></label>
            <label className="campo"><span>Tipo</span><select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as Cupom["tipo"] })}><option value="percentual">Percentual</option><option value="valor_fixo">Valor fixo</option><option value="frete_gratis">Frete grátis</option></select></label>
            {f.tipo !== "frete_gratis" && <label className="campo"><span>{f.tipo === "percentual" ? "Desconto (%)" : "Desconto (R$)"}</span><input required inputMode="decimal" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>}
            <label className="campo"><span>Pedido mínimo (R$)</span><input inputMode="decimal" value={f.minimo} onChange={(e) => setF({ ...f, minimo: e.target.value })} /></label>
            {f.tipo === "percentual" && <label className="campo"><span>Desconto máximo (R$)</span><input inputMode="decimal" value={f.maximo} onChange={(e) => setF({ ...f, maximo: e.target.value })} /></label>}
            <label className="campo"><span>Início</span><input type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></label>
            <label className="campo"><span>Fim</span><input type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></label>
            <label className="campo"><span>Limite total de usos</span><input type="number" min={1} value={f.limiteUsos} onChange={(e) => setF({ ...f, limiteUsos: e.target.value })} placeholder="ilimitado" /></label>
            <label className="campo"><span>Usos por cliente</span><input type="number" min={1} value={f.limitePorCliente} onChange={(e) => setF({ ...f, limitePorCliente: e.target.value })} placeholder="ilimitado" /></label>
            <label className="campo inteiro"><span>Descrição interna</span><input maxLength={120} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
          </div>
          <label className="caixa-marcacao"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo</label>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primario btn-pequeno">Salvar</button><button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setF(null)}>Cancelar</button></div>
        </form>
      )}
      <div className="tabela-rolagem"><table className="tabela"><thead><tr><th>Código</th><th>Benefício</th><th>Mínimo</th><th>Validade</th><th>Usos</th><th>Situação</th><th></th></tr></thead>
        <tbody>{(itens ?? []).map((c) => (
          <tr key={c.id}><td><strong>{c.codigo}</strong><div className="texto-pequeno texto-suave">{c.descricao}</div></td><td>{descreve(c)}</td><td>{c.minimoCentavos ? reais(c.minimoCentavos) : "—"}</td>
            <td className="texto-pequeno">{c.inicio ? formatarData(c.inicio) : "…"} a {c.fim ? formatarData(c.fim) : "…"}</td><td>{c.usos}{c.limiteUsos ? `/${c.limiteUsos}` : ""}</td>
            <td>{c.ativo ? <span className="etiqueta etiqueta-ok">Ativo</span> : <span className="etiqueta">Inativo</span>}</td>
            <td>{pode && <button className="btn-link" onClick={() => setF({ codigo: c.codigo, descricao: c.descricao, tipo: c.tipo, valor: c.tipo === "percentual" ? String(c.valor / 100) : deCentavos(c.valor), minimo: deCentavos(c.minimoCentavos || null), maximo: deCentavos(c.maximoDescontoCentavos), inicio: dataInput(c.inicio), fim: dataInput(c.fim), limiteUsos: c.limiteUsos ? String(c.limiteUsos) : "", limitePorCliente: c.limitePorCliente ? String(c.limitePorCliente) : "", ativo: c.ativo })}>Editar</button>}</td></tr>
        ))}</tbody></table></div>
      {itens?.length === 0 && <p className="texto-suave">Nenhum cupom.</p>}
      <p className="texto-pequeno texto-suave">Frete promocional geral (“frete grátis acima de R$ X”) é configurado em Configurações → Frete.</p>
    </section>
  );
}

function Banners({ pode, podeEnviar }: { pode: boolean; podeEnviar: boolean }) {
  const { itens, recarregar } = useColecao<Banner>("banners");
  const { avisar } = useAvisos();
  const vazio = { id: null as string | null, titulo: "", subtitulo: "", imagemUrl: null as string | null, imagemMobileUrl: null as string | null, link: "/produtos", textoBotao: "Ver produtos", posicao: "hero", ordem: 0, ativo: true, inicio: "", fim: "" };
  const [f, setF] = useState<typeof vazio | null>(null);
  const [idBanner, setIdBanner] = useState("");

  async function enviar(arquivo: File | undefined, campo: "imagemUrl" | "imagemMobileUrl") {
    if (!arquivo || !f) return;
    if (!/^image\/(jpeg|png|webp|avif)$/.test(arquivo.type) || arquivo.size > 5 * 1024 * 1024) { avisar("Use JPG, PNG, WebP ou AVIF até 5 MB.", "erro"); return; }
    const id = f.id ?? idBanner;
    const r = ref(obterStorage(), `banners/${id}/${Date.now()}-${campo}.${arquivo.type.split("/")[1]}`);
    try { await uploadBytes(r, arquivo, { contentType: arquivo.type }); const url = await getDownloadURL(r); setF((x) => x && ({ ...x, [campo]: url })); }
    catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    try {
      await chamar("adminApi", "bannerSalvar", { ...f, id: f.id ?? idBanner, link: f.link || null, textoBotao: f.textoBotao || null, inicio: isoData(f.inicio), fim: isoData(f.fim, true) });
      avisar("Banner salvo.", "sucesso"); setF(null); recarregar();
    } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  async function excluir(id: string) {
    if (!confirm("Excluir este banner?")) return;
    try { await chamar("adminApi", "bannerExcluir", { id }); recarregar(); } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  return (
    <section className="bloco">
      <div style={{ display: "flex", justifyContent: "space-between" }}><h2>Banners</h2>{pode && <button className="btn btn-primario btn-pequeno" onClick={() => { setIdBanner(doc(collection(db, "banners")).id); setF({ ...vazio }); }}>Novo banner</button>}</div>
      {f && (
        <form onSubmit={salvar} className="bloco">
          <div className="grade-form">
            <label className="campo"><span>Título</span><input maxLength={90} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></label>
            <label className="campo"><span>Posição</span><select value={f.posicao} onChange={(e) => setF({ ...f, posicao: e.target.value })}><option value="hero">Principal (topo da home)</option><option value="faixa">Faixa entre seções</option><option value="promocional">Promocional</option></select></label>
            <label className="campo inteiro"><span>Subtítulo</span><input maxLength={200} value={f.subtitulo} onChange={(e) => setF({ ...f, subtitulo: e.target.value })} /></label>
            <label className="campo"><span>Link (ex.: /categoria/lingerie)</span><input value={f.link ?? ""} onChange={(e) => setF({ ...f, link: e.target.value })} /></label>
            <label className="campo"><span>Texto do botão</span><input maxLength={30} value={f.textoBotao ?? ""} onChange={(e) => setF({ ...f, textoBotao: e.target.value })} /></label>
            <label className="campo"><span>Início</span><input type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></label>
            <label className="campo"><span>Fim</span><input type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></label>
            <label className="campo"><span>Ordem</span><input type="number" min={0} max={99} value={f.ordem} onChange={(e) => setF({ ...f, ordem: Number(e.target.value) })} /></label>
          </div>
          {podeEnviar && (
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 12 }}>
              <label className="btn btn-secundario btn-pequeno">Imagem desktop<input hidden type="file" accept="image/*" onChange={(e) => void enviar(e.target.files?.[0], "imagemUrl")} /></label>
              <label className="btn btn-secundario btn-pequeno">Imagem celular<input hidden type="file" accept="image/*" onChange={(e) => void enviar(e.target.files?.[0], "imagemMobileUrl")} /></label>
              {f.imagemUrl && <img src={f.imagemUrl} alt="" style={{ height: 60 }} />}{f.imagemMobileUrl && <img src={f.imagemMobileUrl} alt="" style={{ height: 60 }} />}
            </div>
          )}
          <label className="caixa-marcacao"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Ativo</label>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primario btn-pequeno">Salvar</button><button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setF(null)}>Cancelar</button></div>
        </form>
      )}
      <table className="tabela"><thead><tr><th>Banner</th><th>Posição</th><th>Período</th><th>Situação</th><th></th></tr></thead>
        <tbody>{(itens ?? []).map((b) => (
          <tr key={b.id}><td>{b.imagemUrl && <img className="miniatura" src={b.imagemUrl} alt="" style={{ marginRight: 8, verticalAlign: "middle" }} />}{b.titulo || "(sem título)"}</td><td>{b.posicao}</td><td className="texto-pequeno">{b.inicio ? formatarData(b.inicio) : "…"} a {b.fim ? formatarData(b.fim) : "…"}</td><td>{b.ativo ? "Ativo" : "Inativo"}</td>
            <td>{pode && <><button className="btn-link" onClick={() => setF({ ...vazio, ...b, id: b.id, link: b.link ?? "", textoBotao: b.textoBotao ?? "", inicio: dataInput(b.inicio), fim: dataInput(b.fim) })}>Editar</button> <button className="btn-link" onClick={() => void excluir(b.id)}>Excluir</button></>}</td></tr>
        ))}</tbody></table>
      {itens?.length === 0 && <p className="texto-suave">Sem banners: a home usa o texto e a imagem padrão.</p>}
    </section>
  );
}

export default function Marketing() {
  const { possuiPermissao } = useAuth();
  const pode = possuiPermissao(PERMISSOES.MARKETING_GERENCIAR);
  return (
    <>
      <Titulo titulo="Marketing" />
      <Banners pode={pode} podeEnviar={possuiPermissao(PERMISSOES.MIDIAS_ENVIAR)} />
      <Cupons pode={pode} />
    </>
  );
}
