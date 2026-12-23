import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, doc } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes, uploadBytesResumable } from "firebase/storage";
import { db } from "../firebase";
import { obterStorage } from "../lib/storage";
import { chamar, mensagemErro } from "../lib/api";
import { reais } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { deCentavos, paraCentavos, Titulo, useColecao } from "./comum";

interface Imagem { id?: string; url: string; caminhoStorage: string | null; alt: string }
type Video = { id?: string; tipo: "youtube"; url: string } | { id?: string; tipo: "arquivo"; url: string; caminhoStorage: string };
const MAXIMO_VIDEOS = 3;
const LIMITE_VIDEO_BYTES = 30 * 1024 * 1024;
const REGEX_LINK_YOUTUBE = /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i;
interface Variacao {
  id?: string; sku: string; gtin: string | null; nome: string; atributos: Record<string, string>;
  precoCentavos: number | null; precoPromocionalCentavos: number | null; custoCentavos: number | null;
  estoqueMinimo: number; controlarEstoque: boolean; pesoGramas: number | null; ativo: boolean;
}
interface Formulario {
  nome: string; slug: string; sku: string; gtin: string | null; linkOrigem: string | null; marca: string | null; fabricante: string | null; fornecedorId: string | null;
  categoriaIds: string[]; tags: string[]; descricaoCurta: string; descricaoCompleta: string; caracteristicas: string[]; beneficios: string[];
  modoDeUso: string | null; composicao: string | null; precaucoes: string[];
  precoCentavos: number; precoPromocionalCentavos: number | null; promocaoInicio: string | null; promocaoFim: string | null; custoCentavos: number | null;
  controlarEstoque: boolean; estoqueMinimo: number; opcoes: string[]; variacoes: Variacao[]; imagens: Imagem[]; videos: Video[];
  dimensoes: { pesoGramas: number; alturaCm: number; larguraCm: number; comprimentoCm: number };
  seoTitulo: string | null; seoDescricao: string | null; classificacaoAdulta: boolean; destaque: boolean; novidade: boolean;
}
interface EstoqueItem { fisico: number; reservado: number; minimo: number; controlar: boolean }
type Conferencia =
  | { situacao: "ok"; consultadoEm: string; comparacao: { site: { nome: string; precoCentavos: number; disponivel: boolean }; loja: { precoVendaCentavos: number; controlaEstoque: boolean; disponivel: boolean }; diferencas: { preco: boolean; disponibilidade: boolean } } }
  | { situacao: "sem_link" | "com_variacoes" | "nao_encontrado" | "indisponivel" };
interface Carregado { legado: boolean; versao: number; status: string; formulario: Partial<Formulario>; estoque: { produto: EstoqueItem; variacoes: { id: string; nome: string; estoque: EstoqueItem }[] } | null }

const VAZIO: Formulario = {
  nome: "", slug: "", sku: "", gtin: null, linkOrigem: null, marca: null, fabricante: null, fornecedorId: null, categoriaIds: [], tags: [],
  descricaoCurta: "", descricaoCompleta: "", caracteristicas: [], beneficios: [], modoDeUso: null, composicao: null, precaucoes: [],
  precoCentavos: 0, precoPromocionalCentavos: null, promocaoInicio: null, promocaoFim: null, custoCentavos: null,
  controlarEstoque: true, estoqueMinimo: 2, opcoes: [], variacoes: [], imagens: [], videos: [],
  dimensoes: { pesoGramas: 300, alturaCm: 5, larguraCm: 12, comprimentoCm: 16 },
  seoTitulo: null, seoDescricao: null, classificacaoAdulta: true, destaque: false, novidade: true,
};

const linhas = (v: string[]) => v.join("\n");
const deLinhas = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
const nulo = (v: string) => (v.trim() ? v : null);
const paraLocal = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 16) : "");
const deLocal = (v: string) => (v ? new Date(v).toISOString() : null);

function normalizarCarregado(f: Partial<Formulario>): Formulario {
  const base = { ...VAZIO, ...f } as Formulario;
  return {
    ...base,
    slug: base.slug ?? "",
    imagens: (base.imagens ?? []).map((i) => ({ id: i.id, url: i.url, caminhoStorage: i.caminhoStorage ?? null, alt: i.alt ?? "" })),
    videos: (base.videos ?? []).map((v): Video => (v.tipo === "youtube"
      ? { id: v.id, tipo: "youtube", url: v.url }
      : { id: v.id, tipo: "arquivo", url: v.url, caminhoStorage: v.caminhoStorage })),
    variacoes: (base.variacoes ?? []).map((v) => ({
      id: v.id, sku: v.sku, gtin: v.gtin ?? null, nome: v.nome, atributos: v.atributos ?? {}, precoCentavos: v.precoCentavos ?? null,
      precoPromocionalCentavos: v.precoPromocionalCentavos ?? null, custoCentavos: v.custoCentavos ?? null, estoqueMinimo: v.estoqueMinimo ?? 0,
      controlarEstoque: v.controlarEstoque ?? true, pesoGramas: v.pesoGramas ?? null, ativo: v.ativo ?? true,
    })),
    dimensoes: { ...VAZIO.dimensoes, ...(base.dimensoes ?? {}) },
  };
}

export default function EditorProduto() {
  const { id } = useParams();
  const novo = !id || id === "novo";
  const navegar = useNavigate();
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const { itens: categorias } = useColecao<{ nome: string; paiId: string | null }>("categorias");
  const [novoId] = useState(() => doc(collection(db, "produtos")).id);
  const produtoId = novo ? novoId : id!;
  const [f, setF] = useState<Formulario>(VAZIO);
  const [info, setInfo] = useState<Carregado | null>(null);
  const [carregando, setCarregando] = useState(!novo);
  const [salvando, setSalvando] = useState(false);
  const [enviandoImagem, setEnviandoImagem] = useState(false);
  const [enviandoVideo, setEnviandoVideo] = useState(false);
  const [progressoVideo, setProgressoVideo] = useState(0);
  const [linkVideo, setLinkVideo] = useState("");
  const [estoqueInicial, setEstoqueInicial] = useState(0);
  const [aba, setAba] = useState<"geral" | "preco" | "variacoes" | "estoque" | "seo">("geral");
  const [erros, setErros] = useState<string[]>([]);
  const [conferencia, setConferencia] = useState<Conferencia | null>(null);
  const [mov, setMov] = useState({ variacaoId: "", tipo: "entrada", quantidade: 1, motivo: "" });
  const podeCusto = possuiPermissao(PERMISSOES.PRECIFICACAO_VISUALIZAR) || possuiPermissao(PERMISSOES.PRECIFICACAO_EDITAR);

  async function carregar() {
    if (novo) return;
    try {
      const r = await chamar<Carregado>("adminApi", "produtoCarregar", { id });
      setInfo(r);
      setF(normalizarCarregado(r.formulario));
      if (r.legado) setEstoqueInicial((r.formulario as { estoqueInicial?: number }).estoqueInicial ?? 0);
    } catch (e) { avisar(mensagemErro(e), "erro"); } finally { setCarregando(false); }
  }
  useEffect(() => { void carregar(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const margem = useMemo(() => {
    const venda = f.precoPromocionalCentavos ?? f.precoCentavos;
    if (!f.custoCentavos || !venda) return null;
    return { valor: venda - f.custoCentavos, percentual: ((venda - f.custoCentavos) / venda) * 100 };
  }, [f.precoCentavos, f.precoPromocionalCentavos, f.custoCentavos]);

  const set = <K extends keyof Formulario>(k: K, v: Formulario[K]) => setF((x) => ({ ...x, [k]: v }));

  async function enviarImagens(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setEnviandoImagem(true);
    try {
      const novas: Imagem[] = [];
      for (const arquivo of Array.from(arquivos).slice(0, 15 - f.imagens.length)) {
        if (!/^image\/(jpeg|png|webp|avif)$/.test(arquivo.type)) { avisar(`${arquivo.name}: use JPG, PNG, WebP ou AVIF.`, "erro"); continue; }
        if (arquivo.size > 5 * 1024 * 1024) { avisar(`${arquivo.name}: máximo de 5 MB.`, "erro"); continue; }
        const nome = `${Date.now()}-${arquivo.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60)}`;
        const caminho = `produtos/${produtoId}/${nome}`;
        const r = ref(obterStorage(), caminho);
        await uploadBytes(r, arquivo, { contentType: arquivo.type, cacheControl: "public, max-age=31536000, immutable" });
        novas.push({ url: await getDownloadURL(r), caminhoStorage: caminho, alt: f.nome });
      }
      setF((x) => ({ ...x, imagens: [...x.imagens, ...novas] }));
    } catch (e) { avisar(`Falha no envio: ${mensagemErro(e)}`, "erro"); } finally { setEnviandoImagem(false); }
  }

  function moverImagem(i: number, d: number) {
    setF((x) => {
      const imgs = x.imagens.slice();
      const j = i + d;
      if (j < 0 || j >= imgs.length) return x;
      [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
      return { ...x, imagens: imgs };
    });
  }

  function adicionarLinkYoutube() {
    const url = linkVideo.trim();
    if (f.videos.length >= MAXIMO_VIDEOS) { avisar(`Limite de ${MAXIMO_VIDEOS} vídeos por produto.`, "erro"); return; }
    if (!REGEX_LINK_YOUTUBE.test(url)) { avisar("Informe um link do YouTube (youtube.com ou youtu.be).", "erro"); return; }
    setF((x) => ({ ...x, videos: [...x.videos, { tipo: "youtube", url }] }));
    setLinkVideo("");
  }

  async function enviarVideo(arquivo: File | null) {
    if (!arquivo) return;
    if (f.videos.length >= MAXIMO_VIDEOS) { avisar(`Limite de ${MAXIMO_VIDEOS} vídeos por produto.`, "erro"); return; }
    if (!/^video\/(mp4|webm)$/.test(arquivo.type)) { avisar(`${arquivo.name}: use MP4 ou WebM.`, "erro"); return; }
    if (arquivo.size > LIMITE_VIDEO_BYTES) { avisar(`${arquivo.name}: máximo de 30 MB.`, "erro"); return; }
    setEnviandoVideo(true);
    setProgressoVideo(0);
    try {
      const nome = `${Date.now()}-video-${arquivo.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-").slice(-60)}`;
      const caminho = `produtos/${produtoId}/${nome}`;
      const r = ref(obterStorage(), caminho);
      await new Promise<void>((resolver, rejeitar) => {
        uploadBytesResumable(r, arquivo, { contentType: arquivo.type, cacheControl: "public, max-age=31536000, immutable" })
          .on("state_changed", (progresso) => setProgressoVideo(Math.round((progresso.bytesTransferred / progresso.totalBytes) * 100)), rejeitar, () => resolver());
      });
      const url = await getDownloadURL(r);
      setF((x) => ({ ...x, videos: [...x.videos, { tipo: "arquivo", url, caminhoStorage: caminho }] }));
    } catch (e) {
      avisar(`Falha no envio do vídeo: ${mensagemErro(e)}`, "erro");
    } finally {
      setEnviandoVideo(false);
      setProgressoVideo(0);
    }
  }

  function moverVideo(i: number, d: number) {
    setF((x) => {
      const lista = x.videos.slice();
      const j = i + d;
      if (j < 0 || j >= lista.length) return x;
      [lista[i], lista[j]] = [lista[j], lista[i]];
      return { ...x, videos: lista };
    });
  }

  function gerarVariacoes() {
    // Combina os valores informados por opção (ex.: Cor: Rosa, Roxo × Tamanho: P, M).
    const valores = f.opcoes.map((o) => (prompt(`Valores para "${o}" separados por vírgula`) ?? "").split(",").map((v) => v.trim()).filter(Boolean));
    if (valores.some((v) => v.length === 0)) return;
    const combinar = (i: number): Record<string, string>[] => (i === f.opcoes.length ? [{}] : valores[i].flatMap((v) => combinar(i + 1).map((r) => ({ [f.opcoes[i]]: v, ...r }))));
    const combos = combinar(0);
    set("variacoes", combos.map((atributos) => {
      const nome = Object.values(atributos).join(" / ");
      const existente = f.variacoes.find((v) => JSON.stringify(v.atributos) === JSON.stringify(atributos));
      return existente ?? { sku: "", gtin: null, nome, atributos, precoCentavos: null, precoPromocionalCentavos: null, custoCentavos: null, estoqueMinimo: f.estoqueMinimo, controlarEstoque: true, pesoGramas: null, ativo: true };
    }));
  }

  /* Somente leitura: não altera preço nem estoque. */
  async function conferir() {
    setConferencia(null);
    try {
      setConferencia(await chamar<Conferencia>("adminApi", "produtoConferirComSite", { id }));
    } catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  async function salvar(e?: FormEvent) {
    e?.preventDefault();
    setErros([]);
    setSalvando(true);
    try {
      const r = await chamar<{ id: string; versao: number; sku: string }>("adminApi", "produtoSalvar", {
        id: novo ? null : id,
        novoId: novo ? novoId : null,
        versao: novo ? null : info?.versao ?? null,
        produto: { ...f, slug: f.slug || undefined },
        estoqueInicial: novo || info?.legado ? estoqueInicial : 0,
      });
      avisar(novo ? `Produto salvo. SKU: ${r.sku}` : "Produto salvo.", "sucesso");
      if (novo) navegar(`/admin/produtos/${r.id}`, { replace: true });
      else await carregar();
    } catch (er) {
      const campos = (er as { campos?: { campo: string; mensagem: string }[] }).campos ?? [];
      setErros(campos.length ? campos.map((c) => `${c.campo}: ${c.mensagem}`) : [mensagemErro(er)]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally { setSalvando(false); }
  }

  async function publicacao(status: "publicado" | "rascunho" | "arquivado") {
    try { await chamar("adminApi", "produtoPublicacao", { id, status }); avisar(status === "publicado" ? "Produto publicado na loja." : "Status atualizado.", "sucesso"); await carregar(); }
    catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  async function movimentar(e: FormEvent) {
    e.preventDefault();
    try {
      const r = await chamar<{ fisico: number }>("adminApi", "estoqueMovimentar", { produtoId: id, variacaoId: mov.variacaoId || null, tipo: mov.tipo, quantidade: mov.quantidade, motivo: mov.motivo });
      avisar(`Estoque atualizado: ${r.fisico} em estoque físico.`, "sucesso");
      setMov({ ...mov, motivo: "", quantidade: 1 });
      await carregar();
    } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  if (carregando) return <Carregando />;
  const texto = (k: keyof Formulario, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, classe = "") => (
    <label className={`campo ${classe}`}><span>{rotulo}</span><input value={(f[k] as string | null) ?? ""} onChange={(e) => set(k, (props.required ? e.target.value : nulo(e.target.value)) as never)} {...props} /></label>
  );
  const dinheiro = (valor: number | null, mudar: (c: number | null) => void, rotulo: string, obrigatorio = false) => (
    <label className="campo"><span>{rotulo}</span><input inputMode="decimal" defaultValue={deCentavos(valor)} key={`${rotulo}-${valor}`} required={obrigatorio} onBlur={(e) => mudar(paraCentavos(e.target.value))} placeholder="0,00" /></label>
  );

  return (
    <form onSubmit={salvar}>
      <Titulo titulo={novo ? "Novo produto" : f.nome || "Produto"}>
        <Link to="/admin/produtos" className="btn btn-secundario btn-pequeno">Voltar</Link>
        {!novo && !info?.legado && possuiPermissao(PERMISSOES.PRODUTOS_PUBLICAR) && (info?.status === "publicado"
          ? <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => void publicacao("rascunho")}>Despublicar</button>
          : <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => void publicacao("publicado")}>Publicar</button>)}
        {!novo && !info?.legado && info?.status !== "arquivado" && possuiPermissao(PERMISSOES.PRODUTOS_ARQUIVAR) && <button type="button" className="btn btn-perigo btn-pequeno" onClick={() => confirm("Arquivar este produto? Ele sairá da loja.") && void publicacao("arquivado")}>Arquivar</button>}
        <button className="btn btn-primario btn-pequeno" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
      </Titulo>
      {info && <p className="texto-pequeno texto-suave">Status: <strong>{info.status}</strong>{!info.legado && ` · versão ${info.versao}`}{info.status === "publicado" && f.slug && <> · <a className="btn-link" href={`/produto/${f.slug}`} target="_blank" rel="noreferrer">ver na loja</a></>}</p>}
      {info?.legado && <div className="alerta alerta-aviso">Rascunho vindo da importação. Revise todos os campos, preços e imagens; ao salvar, as imagens externas serão copiadas para o armazenamento da loja. A publicação continua manual.</div>}
      {erros.length > 0 && <div className="alerta alerta-erro"><strong>Corrija:</strong><ul>{erros.map((e) => <li key={e}>{e}</li>)}</ul></div>}

      <div className="abas" role="tablist">
        {([["geral", "Informações"], ["preco", "Preço e margem"], ["variacoes", "Variações"], ["estoque", "Estoque e envio"], ["seo", "SEO e vitrine"]] as const).map(([k, r]) => <button type="button" role="tab" key={k} aria-selected={aba === k} onClick={() => setAba(k)}>{r}</button>)}
      </div>

      <div hidden={aba !== "geral"} className="bloco">
        <div className="grade-form">
          {texto("nome", "Nome", { required: true, minLength: 3, maxLength: 140 }, "inteiro")}
          <label className="campo"><span>SKU (automático)</span><input value={f.sku || "Gerado ao salvar, pela categoria"} readOnly disabled /></label>
          {texto("gtin", "GTIN/EAN (opcional)", { pattern: "\\d{8,14}" })}
          {texto("marca", "Marca")}
          {texto("fabricante", "Fabricante")}
        </div>
        <label className="campo">
          <span>Link do produto no fornecedor (Miess)</span>
          <input type="url" maxLength={500} placeholder="https://www.miess.com.br/nome-do-produto/p" value={f.linkOrigem ?? ""} onChange={(e) => set("linkOrigem", nulo(e.target.value))} />
          <small className="texto-pequeno texto-suave">Usado só para conferir preço e disponibilidade no site do fornecedor. Fotos e descrições são cadastradas por você.</small>
        </label>
        {!novo && f.linkOrigem && (
          <div className="bloco" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => void conferir()}>Conferir com o site</button>{" "}
            <span className="texto-pequeno texto-suave">Salve antes se você alterou o link.</span>
            {conferencia?.situacao === "ok" && (
              <div className="texto-pequeno" style={{ marginTop: 8 }}>
                <p><strong>No site:</strong> {conferencia.comparacao.site.nome} · {reais(conferencia.comparacao.site.precoCentavos)} · {conferencia.comparacao.site.disponivel ? "disponível" : "indisponível"}</p>
                <p><strong>Na loja:</strong> {reais(conferencia.comparacao.loja.precoVendaCentavos)} · {conferencia.comparacao.loja.controlaEstoque ? (conferencia.comparacao.loja.disponivel ? "com estoque" : "sem estoque") : "sem controle de estoque (sempre disponível)"}</p>
                <p>{!conferencia.comparacao.diferencas.preco && !conferencia.comparacao.diferencas.disponibilidade ? "Sem divergências." : <>
                  {conferencia.comparacao.diferencas.preco && <span className="alerta alerta-aviso" style={{ display: "inline-block", marginRight: 8 }}>Preço diferente do site</span>}
                  {conferencia.comparacao.diferencas.disponibilidade && <span className="alerta alerta-aviso" style={{ display: "inline-block" }}>Disponibilidade diferente do site</span>}
                </>}</p>
                <p className="texto-suave">Conferido em {new Date(conferencia.consultadoEm).toLocaleString("pt-BR")}. Nada foi alterado.</p>
              </div>
            )}
            {conferencia && conferencia.situacao !== "ok" && (
              <p className="texto-pequeno" style={{ marginTop: 8 }}>
                {conferencia.situacao === "sem_link" && "Este produto não tem link do fornecedor."}
                {conferencia.situacao === "com_variacoes" && "Produtos com variações ainda precisam ser conferidos manualmente."}
                {conferencia.situacao === "nao_encontrado" && "O site do fornecedor não retornou este produto. Confira se o link ainda existe."}
                {conferencia.situacao === "indisponivel" && "O site do fornecedor não respondeu agora. Tente de novo em alguns minutos."}
              </p>
            )}
          </div>
        )}
        <fieldset className="campo" style={{ border: 0, padding: 0 }}>
          <legend style={{ fontSize: 13, fontWeight: 600 }}>Categorias</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
            {(categorias ?? []).map((c) => (
              <label key={c.id} className="caixa-marcacao" style={{ margin: 0 }}>
                <input type="checkbox" checked={f.categoriaIds.includes(c.id)} onChange={(e) => set("categoriaIds", e.target.checked ? [...f.categoriaIds, c.id] : f.categoriaIds.filter((x) => x !== c.id))} />
                {c.paiId ? "↳ " : ""}{c.nome}
              </label>
            ))}
            {categorias?.length === 0 && <span className="texto-pequeno texto-suave">Cadastre categorias em <Link className="btn-link" to="/admin/categorias">Categorias</Link>.</span>}
          </div>
        </fieldset>
        <label className="campo"><span>Descrição curta (vitrine)</span><textarea maxLength={320} value={f.descricaoCurta} onChange={(e) => set("descricaoCurta", e.target.value)} /></label>
        <label className="campo"><span>Descrição completa</span><textarea maxLength={12000} rows={8} value={f.descricaoCompleta} onChange={(e) => set("descricaoCompleta", e.target.value)} /></label>
        <div className="grade-form">
          <label className="campo"><span>Características (uma por linha)</span><textarea value={linhas(f.caracteristicas)} onChange={(e) => set("caracteristicas", deLinhas(e.target.value))} /></label>
          <label className="campo"><span>Benefícios (um por linha)</span><textarea value={linhas(f.beneficios)} onChange={(e) => set("beneficios", deLinhas(e.target.value))} /></label>
          <label className="campo"><span>Modo de uso</span><textarea value={f.modoDeUso ?? ""} onChange={(e) => set("modoDeUso", nulo(e.target.value))} /></label>
          <label className="campo"><span>Composição</span><textarea value={f.composicao ?? ""} onChange={(e) => set("composicao", nulo(e.target.value))} /></label>
          <label className="campo inteiro"><span>Precauções (uma por linha)</span><textarea value={linhas(f.precaucoes)} onChange={(e) => set("precaucoes", deLinhas(e.target.value))} /></label>
        </div>
        <p className="texto-pequeno texto-suave">Evite alegações médicas ou promessas de resultado. Use as informações oficiais do fabricante.</p>
        <h2 style={{ fontSize: 17, marginTop: 16 }}>Imagens</h2>
        <div className="editor-imagens">
          {f.imagens.map((img, i) => (
            <figure key={img.url}>
              <img src={img.url} alt={img.alt} />
              <figcaption>
                <button type="button" className="btn-link" onClick={() => moverImagem(i, -1)} aria-label="Mover para a esquerda">←</button>
                {i === 0 ? <span>Capa</span> : <span>{i + 1}</span>}
                <button type="button" className="btn-link" onClick={() => moverImagem(i, 1)} aria-label="Mover para a direita">→</button>
                <button type="button" className="btn-link" onClick={() => set("imagens", f.imagens.filter((_, j) => j !== i))} aria-label="Remover">✕</button>
              </figcaption>
            </figure>
          ))}
        </div>
        {possuiPermissao(PERMISSOES.MIDIAS_ENVIAR)
          ? <label className="btn btn-secundario btn-pequeno" style={{ marginTop: 10 }}>{enviandoImagem ? "Enviando…" : "Enviar imagens"}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => void enviarImagens(e.target.files)} /></label>
          : <p className="texto-pequeno texto-suave">Sem permissão para enviar imagens.</p>}
        <p className="texto-pequeno texto-suave">JPG, PNG, WebP ou AVIF até 5 MB. Proporção recomendada 4:5 (ex.: 1200×1500). A primeira imagem é a capa.</p>
        <h2 style={{ fontSize: 17, marginTop: 16 }}>Vídeos</h2>
        <div className="editor-videos">
          {f.videos.map((v, i) => (
            <div key={v.id ?? `${v.tipo}-${i}`} className="editor-video">
              <span className="texto-pequeno">{v.tipo === "youtube" ? `YouTube: ${v.url}` : `Arquivo: ${v.caminhoStorage.split("/").pop()}`}</span>
              <button type="button" className="btn-link" onClick={() => moverVideo(i, -1)} aria-label="Mover vídeo para cima">↑</button>
              <button type="button" className="btn-link" onClick={() => moverVideo(i, 1)} aria-label="Mover vídeo para baixo">↓</button>
              <button type="button" className="btn-link" onClick={() => set("videos", f.videos.filter((_, j) => j !== i))} aria-label="Remover vídeo">✕</button>
            </div>
          ))}
        </div>
        {possuiPermissao(PERMISSOES.MIDIAS_ENVIAR) && f.videos.length < MAXIMO_VIDEOS ? (
          <div className="editor-video-acoes">
            <div className="editor-video-link">
              <input type="url" value={linkVideo} onChange={(e) => setLinkVideo(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" aria-label="Link do YouTube" />
              <button type="button" className="btn btn-secundario btn-pequeno" onClick={adicionarLinkYoutube} disabled={!linkVideo.trim()}>Adicionar link</button>
            </div>
            <label className="btn btn-secundario btn-pequeno" style={{ marginTop: 8 }}>{enviandoVideo ? `Enviando… ${progressoVideo}%` : "Enviar vídeo"}<input type="file" accept="video/mp4,video/webm" hidden disabled={enviandoVideo} onChange={(e) => { void enviarVideo(e.target.files?.[0] ?? null); e.target.value = ""; }} /></label>
          </div>
        ) : null}
        <p className="texto-pequeno texto-suave">Até {MAXIMO_VIDEOS} vídeos: link do YouTube ou arquivo MP4/WebM de até 30 MB.</p>
      </div>

      <div hidden={aba !== "preco"} className="bloco">
        <div className="grade-form">
          {dinheiro(f.precoCentavos || null, (c) => set("precoCentavos", c ?? 0), "Preço de venda (R$)", true)}
          {dinheiro(f.precoPromocionalCentavos, (c) => set("precoPromocionalCentavos", c), "Preço promocional (R$)")}
          <label className="campo"><span>Promoção começa em</span><input type="datetime-local" value={paraLocal(f.promocaoInicio)} onChange={(e) => set("promocaoInicio", deLocal(e.target.value))} /></label>
          <label className="campo"><span>Promoção termina em</span><input type="datetime-local" value={paraLocal(f.promocaoFim)} onChange={(e) => set("promocaoFim", deLocal(e.target.value))} /></label>
          {podeCusto && dinheiro(f.custoCentavos, (c) => set("custoCentavos", c), "Custo de aquisição (R$)")}
        </div>
        {podeCusto && margem && <div className={`alerta ${margem.percentual < 20 ? "alerta-aviso" : "alerta-info"}`}>Margem bruta: <strong>{reais(margem.valor)}</strong> ({margem.percentual.toFixed(1)}%) — antes de frete, taxas do meio de pagamento e impostos.</div>}
        <p className="texto-pequeno texto-suave">Datas de promoção são aplicadas no checkout em tempo real; a vitrine é atualizada ao salvar e diariamente às 3h.</p>
      </div>

      <div hidden={aba !== "variacoes"} className="bloco">
        <label className="campo"><span>Opções (até 3, separadas por vírgula — ex.: Cor, Tamanho)</span><input value={f.opcoes.join(", ")} onChange={(e) => set("opcoes", e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3))} /></label>
        {f.opcoes.length > 0 && <button type="button" className="btn btn-secundario btn-pequeno" onClick={gerarVariacoes}>Gerar combinações</button>}
        {f.variacoes.length > 0 && (
          <div className="tabela-rolagem" style={{ marginTop: 12 }}>
            <table className="tabela">
              <thead><tr><th>Variação</th><th>SKU</th><th>Preço próprio</th><th>Promo</th>{podeCusto && <th>Custo</th>}<th>Mín.</th><th>Ativa</th><th></th></tr></thead>
              <tbody>
                {f.variacoes.map((v, i) => {
                  const mudar = (p: Partial<Variacao>) => set("variacoes", f.variacoes.map((x, j) => (j === i ? { ...x, ...p } : x)));
                  return (
                    <tr key={v.id ?? i}>
                      <td><input className="entrada" value={v.nome} onChange={(e) => mudar({ nome: e.target.value })} /></td>
                      <td className="texto-pequeno">{v.sku || "automático"}</td>
                      <td><input className="entrada" inputMode="decimal" defaultValue={deCentavos(v.precoCentavos)} onBlur={(e) => mudar({ precoCentavos: paraCentavos(e.target.value) })} placeholder="padrão" /></td>
                      <td><input className="entrada" inputMode="decimal" defaultValue={deCentavos(v.precoPromocionalCentavos)} onBlur={(e) => mudar({ precoPromocionalCentavos: paraCentavos(e.target.value) })} /></td>
                      {podeCusto && <td><input className="entrada" inputMode="decimal" defaultValue={deCentavos(v.custoCentavos)} onBlur={(e) => mudar({ custoCentavos: paraCentavos(e.target.value) })} /></td>}
                      <td><input className="entrada" type="number" min={0} value={v.estoqueMinimo} onChange={(e) => mudar({ estoqueMinimo: Number(e.target.value) })} style={{ width: 70 }} /></td>
                      <td><input type="checkbox" checked={v.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} aria-label="Ativa" /></td>
                      <td><button type="button" className="btn-link" onClick={() => set("variacoes", f.variacoes.filter((_, j) => j !== i))}>Remover</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="texto-pequeno texto-suave">O estoque de cada variação é lançado na aba “Estoque e envio” depois de salvar.</p>
      </div>

      <div hidden={aba !== "estoque"} className="bloco">
        <div className="grade-form">
          <label className="caixa-marcacao"><input type="checkbox" checked={f.controlarEstoque} onChange={(e) => set("controlarEstoque", e.target.checked)} />Controlar estoque</label>
          <label className="campo"><span>Alerta de estoque mínimo</span><input type="number" min={0} value={f.estoqueMinimo} onChange={(e) => set("estoqueMinimo", Number(e.target.value))} /></label>
          {(novo || info?.legado) && f.variacoes.length === 0 && <label className="campo"><span>Estoque inicial</span><input type="number" min={0} value={estoqueInicial} onChange={(e) => setEstoqueInicial(Number(e.target.value))} /></label>}
          <label className="campo"><span>Peso com embalagem (g)</span><input type="number" min={1} required value={f.dimensoes.pesoGramas} onChange={(e) => set("dimensoes", { ...f.dimensoes, pesoGramas: Number(e.target.value) })} /></label>
          <label className="campo"><span>Altura (cm)</span><input type="number" min={1} step="0.1" required value={f.dimensoes.alturaCm} onChange={(e) => set("dimensoes", { ...f.dimensoes, alturaCm: Number(e.target.value) })} /></label>
          <label className="campo"><span>Largura (cm)</span><input type="number" min={1} step="0.1" required value={f.dimensoes.larguraCm} onChange={(e) => set("dimensoes", { ...f.dimensoes, larguraCm: Number(e.target.value) })} /></label>
          <label className="campo"><span>Comprimento (cm)</span><input type="number" min={1} step="0.1" required value={f.dimensoes.comprimentoCm} onChange={(e) => set("dimensoes", { ...f.dimensoes, comprimentoCm: Number(e.target.value) })} /></label>
        </div>
        {info?.estoque && (
          <>
            <h2 style={{ fontSize: 17 }}>Saldo atual</h2>
            <table className="tabela">
              <thead><tr><th>Item</th><th>Físico</th><th>Reservado</th><th>Disponível</th></tr></thead>
              <tbody>
                {info.estoque.variacoes.length === 0
                  ? <tr><td>Produto</td><td>{info.estoque.produto.fisico}</td><td>{info.estoque.produto.reservado}</td><td>{info.estoque.produto.fisico - info.estoque.produto.reservado}</td></tr>
                  : info.estoque.variacoes.map((v) => <tr key={v.id}><td>{v.nome}</td><td>{v.estoque.fisico}</td><td>{v.estoque.reservado}</td><td>{v.estoque.fisico - v.estoque.reservado}</td></tr>)}
              </tbody>
            </table>
            {possuiPermissao(PERMISSOES.ESTOQUE_AJUSTAR) && (
              <div className="bloco" style={{ marginTop: 12 }}>
                <h3>Lançar movimentação</h3>
                <div className="grade-form">
                  {info.estoque.variacoes.length > 0 && <label className="campo"><span>Variação</span><select value={mov.variacaoId} onChange={(e) => setMov({ ...mov, variacaoId: e.target.value })}><option value="">Escolha…</option>{info.estoque.variacoes.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}</select></label>}
                  <label className="campo"><span>Tipo</span><select value={mov.tipo} onChange={(e) => setMov({ ...mov, tipo: e.target.value })}><option value="entrada">Entrada (compra/recebimento)</option><option value="saida">Saída (perda/avaria/uso)</option><option value="ajuste">Ajuste (contagem: informe o total)</option></select></label>
                  <label className="campo"><span>{mov.tipo === "ajuste" ? "Quantidade total contada" : "Quantidade"}</span><input type="number" min={0} value={mov.quantidade} onChange={(e) => setMov({ ...mov, quantidade: Number(e.target.value) })} /></label>
                  <label className="campo"><span>Motivo</span><input value={mov.motivo} onChange={(e) => setMov({ ...mov, motivo: e.target.value })} placeholder="Ex.: NF 1234 do fornecedor" /></label>
                </div>
                <button type="button" className="btn btn-secundario btn-pequeno" disabled={mov.motivo.trim().length < 3 || (info.estoque.variacoes.length > 0 && !mov.variacaoId)} onClick={(e) => void movimentar(e as unknown as FormEvent)}>Registrar movimentação</button>
              </div>
            )}
          </>
        )}
      </div>

      <div hidden={aba !== "seo"} className="bloco">
        <div className="grade-form">
          <label className="campo"><span>Endereço (slug)</span><input value={f.slug} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="gerado a partir do nome" /></label>
          <label className="campo"><span>Tags (separadas por vírgula)</span><input value={f.tags.join(", ")} onChange={(e) => set("tags", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} /></label>
          <label className="campo"><span>Título SEO ({(f.seoTitulo ?? "").length}/70)</span><input maxLength={70} value={f.seoTitulo ?? ""} onChange={(e) => set("seoTitulo", nulo(e.target.value))} /></label>
          <label className="campo"><span>Descrição SEO ({(f.seoDescricao ?? "").length}/170)</span><input maxLength={170} value={f.seoDescricao ?? ""} onChange={(e) => set("seoDescricao", nulo(e.target.value))} /></label>
        </div>
        <label className="caixa-marcacao"><input type="checkbox" checked={f.destaque} onChange={(e) => set("destaque", e.target.checked)} />Destaque na página inicial</label>
        <label className="caixa-marcacao"><input type="checkbox" checked={f.novidade} onChange={(e) => set("novidade", e.target.checked)} />Marcar como novidade</label>
        <label className="caixa-marcacao"><input type="checkbox" checked={f.classificacaoAdulta} onChange={(e) => set("classificacaoAdulta", e.target.checked)} />Produto de classificação adulta (+18)</label>
      </div>
    </form>
  );
}
