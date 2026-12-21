import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { useLoja } from "../contexto/contextos";
import { filtrarCatalogo, type Ordenacao } from "../../lib/catalogo";
import CartaoProduto from "../componentes/CartaoProduto";
import Carregando from "../componentes/Carregando";
import { useSeo } from "../../lib/seo";

type Modo = "todos" | "categoria" | "busca" | "ofertas" | "novidades";
const POR_PAGINA = 24;

const ORDENS: { valor: Ordenacao; rotulo: string }[] = [
  { valor: "relevancia", rotulo: "Relevância" },
  { valor: "mais_vendidos", rotulo: "Mais vendidos" },
  { valor: "novidades", rotulo: "Lançamentos" },
  { valor: "menor_preco", rotulo: "Menor preço" },
  { valor: "maior_preco", rotulo: "Maior preço" },
  { valor: "nome", rotulo: "Nome (A–Z)" },
];

export default function Catalogo({ modo }: { modo: Modo }) {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { vitrine, indice, carregando } = useLoja();
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);

  const categoria = modo === "categoria" ? vitrine?.categorias.find((c) => c.slug === slug) ?? null : null;
  const busca = modo === "busca" ? params.get("q") ?? "" : "";
  const ordem = (params.get("ordem") as Ordenacao | null) ?? (modo === "novidades" ? "novidades" : "relevancia");
  const pagina = Math.max(1, Number(params.get("pagina") ?? 1) || 1);
  const marcas = params.getAll("marca");
  const precoMin = params.get("min") ? Number(params.get("min")) * 100 : null;
  const precoMax = params.get("max") ? Number(params.get("max")) * 100 : null;
  const disponiveis = params.get("disponiveis") === "1";

  const base = useMemo(() => {
    if (modo === "novidades") return indice.filter((e) => e.nv);
    return indice;
  }, [indice, modo]);

  const resultado = useMemo(() => filtrarCatalogo(base, {
    busca, categoriaId: categoria?.id ?? null, marcas, precoMin, precoMax,
    somenteDisponiveis: disponiveis, somentePromocao: modo === "ofertas", ordenacao: ordem,
  }), [base, busca, categoria, marcas, precoMin, precoMax, disponiveis, modo, ordem]);

  const marcasDisponiveis = useMemo(() => [...new Set(base.filter((e) => !categoria || e.c.includes(categoria.id)).map((e) => e.m).filter(Boolean) as string[])].sort(), [base, categoria]);
  const subcategorias = categoria ? (vitrine?.categorias ?? []).filter((c) => c.paiId === categoria.id) : (vitrine?.categorias ?? []).filter((c) => !c.paiId);
  const totalPaginas = Math.max(1, Math.ceil(resultado.length / POR_PAGINA));
  const visiveis = resultado.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  const titulo = modo === "categoria" ? categoria?.nome ?? "Categoria" : modo === "busca" ? `Busca: ${busca}` : modo === "ofertas" ? "Ofertas" : modo === "novidades" ? "Novidades" : "Todos os produtos";
  useSeo({
    titulo: categoria?.seoTitulo || titulo,
    descricao: categoria?.seoDescricao || categoria?.descricao || undefined,
    semIndice: modo === "busca" || params.size > 0,
  });

  function alterar(chave: string, valor: string | string[] | null) {
    const novo = new URLSearchParams(params);
    novo.delete(chave);
    if (Array.isArray(valor)) valor.forEach((v) => novo.append(chave, v));
    else if (valor) novo.set(chave, valor);
    if (chave !== "pagina") novo.delete("pagina");
    setParams(novo);
  }

  if (carregando) return <Carregando />;
  if (modo === "categoria" && !categoria) {
    return <div className="container-site vazio"><h1>Categoria não encontrada</h1><Link className="btn btn-primario" to="/produtos">Ver todos os produtos</Link></div>;
  }

  return (
    <div className="container-site pagina">
      <nav className="migalhas" aria-label="Você está em"><Link to="/">Início</Link> / {categoria?.paiId && (() => { const pai = vitrine?.categorias.find((c) => c.id === categoria.paiId); return pai ? <><Link to={`/categoria/${pai.slug}`}>{pai.nome}</Link> /</> : null; })()} <span>{titulo}</span></nav>
      <h1>{titulo}</h1>
      {categoria?.descricao && <p className="texto-suave" style={{ maxWidth: 680 }}>{categoria.descricao}</p>}
      <div className="catalogo" style={{ marginTop: 24 }}>
        <aside className={`filtros${filtrosAbertos ? " aberto" : ""}`} aria-label="Filtros">
          <h2>Filtrar</h2>
          {subcategorias.length > 0 && (
            <div className="filtro-bloco">
              <h3>{categoria ? "Subcategorias" : "Categorias"}</h3>
              <ul>{subcategorias.map((c) => <li key={c.id}><Link to={`/categoria/${c.slug}`}>{c.nome}</Link></li>)}</ul>
            </div>
          )}
          {marcasDisponiveis.length > 0 && (
            <div className="filtro-bloco">
              <h3>Marca</h3>
              {marcasDisponiveis.map((m) => (
                <label key={m} className="caixa-marcacao">
                  <input type="checkbox" checked={marcas.includes(m)} onChange={(e) => alterar("marca", e.target.checked ? [...marcas, m] : marcas.filter((x) => x !== m))} />{m}
                </label>
              ))}
            </div>
          )}
          <div className="filtro-bloco">
            <h3>Preço (R$)</h3>
            <form className="faixa-preco" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const novo = new URLSearchParams(params); for (const k of ["min", "max"]) { const v = String(f.get(k) ?? ""); if (v) novo.set(k, v); else novo.delete(k); } novo.delete("pagina"); setParams(novo); }}>
              <input name="min" type="number" min={0} placeholder="Mín." defaultValue={params.get("min") ?? ""} aria-label="Preço mínimo" />
              <input name="max" type="number" min={0} placeholder="Máx." defaultValue={params.get("max") ?? ""} aria-label="Preço máximo" />
              <button className="btn btn-secundario btn-pequeno">OK</button>
            </form>
          </div>
          <div className="filtro-bloco">
            <label className="caixa-marcacao"><input type="checkbox" checked={disponiveis} onChange={(e) => alterar("disponiveis", e.target.checked ? "1" : null)} />Somente disponíveis</label>
          </div>
          {params.size > 0 && modo !== "busca" && <button className="btn-link" onClick={() => setParams(new URLSearchParams())}>Limpar filtros</button>}
        </aside>
        <section aria-live="polite">
          <div className="barra-catalogo">
            <span className="texto-suave texto-pequeno">{resultado.length} {resultado.length === 1 ? "produto" : "produtos"}</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-secundario btn-pequeno botao-filtros" onClick={() => setFiltrosAbertos((v) => !v)} aria-expanded={filtrosAbertos}><SlidersHorizontal size={16} />Filtros</button>
              <label className="sr-only" htmlFor="ordem">Ordenar por</label>
              <select id="ordem" value={ordem} onChange={(e) => alterar("ordem", e.target.value)}>
                {ORDENS.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
            </div>
          </div>
          {visiveis.length === 0 ? (
            <div className="vazio">
              <h2>Nenhum produto encontrado</h2>
              <p>{modo === "busca" ? "Tente outros termos ou navegue pelas categorias." : "Ajuste os filtros para ver mais opções."}</p>
              <Link className="btn btn-secundario" to="/produtos">Ver todos os produtos</Link>
            </div>
          ) : (
            <div className="grade-produtos">{visiveis.map((p, i) => <CartaoProduto key={p.id} produto={p} prioridade={i < 4} />)}</div>
          )}
          {totalPaginas > 1 && (
            <nav className="paginacao" aria-label="Paginação">
              {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((n) => (
                <button key={n} aria-current={n === pagina ? "page" : undefined} onClick={() => { alterar("pagina", String(n)); window.scrollTo({ top: 0 }); }}>{n}</button>
              ))}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
