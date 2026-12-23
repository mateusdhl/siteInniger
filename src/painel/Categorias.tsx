import { useState, type FormEvent } from "react";
import { orderBy } from "firebase/firestore";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import { Titulo, useColecao } from "./comum";

interface Categoria { nome: string; codigo: string | null; slug: string; descricao: string; paiId: string | null; ordem: number; ativa: boolean; seoTitulo: string | null; seoDescricao: string | null; imagemUrl: string | null }
const VAZIA = { id: null as string | null, nome: "", codigo: null as string | null, slug: "", descricao: "", paiId: null as string | null, ordem: 0, ativa: true, seoTitulo: null as string | null, seoDescricao: null as string | null, imagemUrl: null as string | null };

export default function Categorias() {
  const { itens, recarregar } = useColecao<Categoria>("categorias", [orderBy("ordem")]);
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const [edicao, setEdicao] = useState<typeof VAZIA | null>(null);
  const pode = possuiPermissao(PERMISSOES.CATEGORIAS_GERENCIAR);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!edicao) return;
    try { await chamar("adminApi", "categoriaSalvar", { ...edicao, slug: edicao.slug || undefined }); avisar("Categoria salva.", "sucesso"); setEdicao(null); recarregar(); }
    catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  const raizes = (itens ?? []).filter((c) => !c.paiId);
  return (
    <>
      <Titulo titulo="Categorias">{pode && <button className="btn btn-primario btn-pequeno" onClick={() => setEdicao({ ...VAZIA })}>Nova categoria</button>}</Titulo>
      {edicao && (
        <form className="bloco" onSubmit={salvar}>
          <div className="grade-form">
            <label className="campo"><span>Nome</span><input required minLength={2} maxLength={60} value={edicao.nome} onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })} /></label>
            <label className="campo"><span>Código (SKU)</span><input maxLength={3} disabled={Boolean(edicao.id && edicao.codigo)} value={edicao.codigo ?? ""} onChange={(e) => setEdicao({ ...edicao, codigo: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") || null })} placeholder="automático" /></label>
            <label className="campo"><span>Endereço (slug)</span><input value={edicao.slug} onChange={(e) => setEdicao({ ...edicao, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="automático" /></label>
            <label className="campo"><span>Categoria-mãe</span><select value={edicao.paiId ?? ""} onChange={(e) => setEdicao({ ...edicao, paiId: e.target.value || null })}><option value="">— nenhuma (principal) —</option>{raizes.filter((c) => c.id !== edicao.id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
            <label className="campo"><span>Ordem</span><input type="number" min={0} max={999} value={edicao.ordem} onChange={(e) => setEdicao({ ...edicao, ordem: Number(e.target.value) })} /></label>
            <label className="campo inteiro"><span>Descrição</span><textarea maxLength={500} value={edicao.descricao} onChange={(e) => setEdicao({ ...edicao, descricao: e.target.value })} /></label>
            <label className="campo"><span>Título SEO</span><input maxLength={70} value={edicao.seoTitulo ?? ""} onChange={(e) => setEdicao({ ...edicao, seoTitulo: e.target.value || null })} /></label>
            <label className="campo"><span>Descrição SEO</span><input maxLength={170} value={edicao.seoDescricao ?? ""} onChange={(e) => setEdicao({ ...edicao, seoDescricao: e.target.value || null })} /></label>
          </div>
          <label className="caixa-marcacao"><input type="checkbox" checked={edicao.ativa} onChange={(e) => setEdicao({ ...edicao, ativa: e.target.checked })} />Ativa (visível na loja)</label>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primario btn-pequeno">Salvar</button><button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setEdicao(null)}>Cancelar</button></div>
        </form>
      )}
      <div className="bloco" style={{ padding: 0 }}>
        <table className="tabela">
          <thead><tr><th>Categoria</th><th>Código</th><th>Endereço</th><th>Ordem</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {raizes.flatMap((r) => [r, ...(itens ?? []).filter((c) => c.paiId === r.id)]).map((c) => (
              <tr key={c.id}>
                <td>{c.paiId ? "↳ " : ""}{c.nome}</td><td className="texto-pequeno">{c.codigo ?? "—"}</td><td className="texto-pequeno">/categoria/{c.slug}</td><td>{c.ordem}</td>
                <td>{c.ativa ? <span className="etiqueta etiqueta-ok">Ativa</span> : <span className="etiqueta">Inativa</span>}</td>
                <td>{pode && <button className="btn-link" onClick={() => setEdicao({ ...VAZIA, ...c, id: c.id })}>Editar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {itens?.length === 0 && <p className="texto-suave" style={{ padding: 16 }}>Nenhuma categoria cadastrada.</p>}
      </div>
    </>
  );
}
