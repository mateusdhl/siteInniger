import { useState } from "react";
import { Link } from "react-router-dom";
import { limit, orderBy, where } from "firebase/firestore";
import { chamar, mensagemErro } from "../lib/api";
import { formatarData } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { Titulo, useColecao } from "./comum";

interface Avaliacao { produtoId: string; nota: number; titulo: string; comentario: string; nomeExibicao: string; status: string; criadoEm: unknown }

export default function Avaliacoes() {
  const [status, setStatus] = useState("pendente");
  const { itens, recarregar } = useColecao<Avaliacao>("avaliacoes", [where("status", "==", status), orderBy("criadoEm", "desc"), limit(100)], status);
  const { avisar } = useAvisos();
  async function moderar(id: string, novo: "aprovada" | "rejeitada") {
    try { await chamar("adminApi", "avaliacaoModerar", { id, status: novo }); recarregar(); } catch (e) { avisar(mensagemErro(e), "erro"); }
  }
  return (
    <>
      <Titulo titulo="Avaliações" />
      <div className="filtros-linha"><select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="pendente">Pendentes</option><option value="aprovada">Aprovadas</option><option value="rejeitada">Rejeitadas</option></select></div>
      {itens?.length === 0 && <p className="texto-suave">Nenhuma avaliação.</p>}
      {(itens ?? []).map((a) => (
        <div key={a.id} className="bloco">
          <span className="estrelas">{"★".repeat(a.nota)}{"☆".repeat(5 - a.nota)}</span> <strong>{a.titulo}</strong> <span className="texto-pequeno texto-suave">· {a.nomeExibicao} · {formatarData(a.criadoEm as never)} · <Link className="btn-link" to={`/admin/produtos/${a.produtoId}`}>produto</Link></span>
          <p style={{ whiteSpace: "pre-line" }}>{a.comentario}</p>
          <div style={{ display: "flex", gap: 8 }}>
            {a.status !== "aprovada" && <button className="btn btn-primario btn-pequeno" onClick={() => void moderar(a.id, "aprovada")}>Aprovar</button>}
            {a.status !== "rejeitada" && <button className="btn btn-secundario btn-pequeno" onClick={() => void moderar(a.id, "rejeitada")}>Rejeitar</button>}
          </div>
        </div>
      ))}
      <p className="texto-pequeno texto-suave">Somente clientes com pedido entregue podem avaliar. Não publique avaliações com dados pessoais ou alegações de saúde.</p>
    </>
  );
}
