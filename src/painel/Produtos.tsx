import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { limit } from "firebase/firestore";
import { useColecao, Titulo } from "./comum";
import { normalizar, reais } from "../lib/formato";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";

interface ProdutoDoc {
  versaoSchema?: number; nome?: string; sku?: string; status?: string; precoCentavos?: number; vendas?: number; alertaEstoque?: boolean;
  estoque?: { fisico: number; reservado: number; controlar: boolean }; imagens?: { url: string }[];
  identificacao?: { nome?: string; sku?: string }; midias?: { urlPublica?: string | null; urlOrigem?: string | null }[];
}

const ROTULO: Record<string, string> = { publicado: "Publicado", rascunho: "Rascunho", arquivado: "Arquivado" };

export default function Produtos() {
  const { itens, erro, recarregar } = useColecao<ProdutoDoc>("produtos", [limit(1000)]);
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("todos");

  const lista = useMemo(() => (itens ?? []).map((p) => ({
    id: p.id,
    legado: p.versaoSchema !== 2,
    nome: p.nome ?? p.identificacao?.nome ?? "(sem nome)",
    sku: p.sku ?? p.identificacao?.sku ?? "",
    status: p.versaoSchema === 2 ? p.status ?? "rascunho" : "rascunho",
    preco: p.precoCentavos ?? null,
    estoque: p.estoque ? p.estoque.fisico - p.estoque.reservado : null,
    alerta: Boolean(p.alertaEstoque),
    imagem: p.imagens?.[0]?.url ?? p.midias?.[0]?.urlPublica ?? null,
  })).filter((p) => (status === "todos" || p.status === status || (status === "importados" && p.legado))
    && (!busca || normalizar(`${p.nome} ${p.sku}`).includes(normalizar(busca))))
    .sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR")), [itens, busca, status]);

  async function reconstruir() {
    try { const r = await chamar<{ produtos: number }>("adminApi", "catalogoReconstruir", {}); avisar(`Vitrine reconstruída: ${r.produtos} produtos publicados.`, "sucesso"); }
    catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  return (
    <>
      <Titulo titulo="Produtos">
        {possuiPermissao(PERMISSOES.PRODUTOS_PUBLICAR) && <button className="btn btn-secundario btn-pequeno" onClick={() => void reconstruir()}>Reconstruir vitrine</button>}
        {possuiPermissao(PERMISSOES.PRODUTOS_IMPORTAR) && <Link className="btn btn-secundario btn-pequeno" to="/admin/produtos/importar">Importar</Link>}
        {possuiPermissao(PERMISSOES.PRODUTOS_CRIAR) && <Link className="btn btn-primario btn-pequeno" to="/admin/produtos/novo">Novo produto</Link>}
      </Titulo>
      <div className="filtros-linha">
        <input type="search" placeholder="Buscar por nome ou SKU" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="todos">Todos</option><option value="publicado">Publicados</option><option value="rascunho">Rascunhos</option><option value="arquivado">Arquivados</option><option value="importados">Importados (revisar)</option>
        </select>
        <button className="btn-link texto-pequeno" onClick={recarregar}>Atualizar</button>
      </div>
      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {!itens ? <p className="texto-suave">Carregando…</p> : lista.length === 0 ? <div className="vazio"><p>Nenhum produto encontrado.</p></div> : (
        <div className="tabela-rolagem bloco" style={{ padding: 0 }}>
          <table className="tabela">
            <thead><tr><th></th><th>Produto</th><th>SKU</th><th>Preço</th><th>Disponível</th><th>Status</th></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td>{p.imagem ? <img className="miniatura" src={p.imagem} alt="" loading="lazy" /> : <div className="miniatura" />}</td>
                  <td><Link className="btn-link" to={`/admin/produtos/${p.id}`}>{p.nome}</Link>{p.legado && <div className="texto-pequeno" style={{ color: "var(--warn)" }}>Importado — revisar e salvar</div>}</td>
                  <td className="texto-pequeno">{p.sku}</td>
                  <td>{p.preco != null ? reais(p.preco) : "—"}</td>
                  <td>{p.estoque ?? "—"} {p.alerta && <span className="etiqueta etiqueta-aviso">baixo</span>}</td>
                  <td><span className={`etiqueta ${p.status === "publicado" ? "etiqueta-ok" : ""}`}>{ROTULO[p.status] ?? p.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
