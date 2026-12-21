import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { chamar, mensagemErro } from "../lib/api";
import { formatarData, mascaraTelefone, reais, ROTULOS_STATUS_PEDIDO } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { Titulo } from "./comum";

interface Cliente { id: string; nome: string; email: string; telefone: string | null; bloqueado: boolean; totalPedidos: number; totalGastoCentavos: number; criadoEm: unknown; bloqueio?: { justificativa: string } }

export function ListaClientes() {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [email, setEmail] = useState("");
  const [busca, setBusca] = useState("");
  useEffect(() => {
    setClientes(null);
    const q = busca
      ? query(collection(db, "clientes"), where("emailNormalizado", "==", busca.toLowerCase().trim()), limit(5))
      : query(collection(db, "clientes"), orderBy("criadoEm", "desc"), limit(100));
    getDocs(q).then((s) => setClientes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Cliente, "id">) })))).catch(() => setClientes([]));
  }, [busca]);
  return (
    <>
      <Titulo titulo="Clientes" />
      <form className="filtros-linha" onSubmit={(e) => { e.preventDefault(); setBusca(email); }}>
        <input type="email" placeholder="Buscar por e-mail exato" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail" />
        <button className="btn btn-secundario btn-pequeno">Buscar</button>
        {busca && <button type="button" className="btn-link" onClick={() => { setBusca(""); setEmail(""); }}>Limpar</button>}
      </form>
      {clientes === null ? <Carregando /> : clientes.length === 0 ? <p className="texto-suave">Nenhum cliente encontrado.</p> : (
        <div className="tabela-rolagem bloco" style={{ padding: 0 }}>
          <table className="tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Desde</th><th>Pedidos</th><th>Total gasto</th><th></th></tr></thead>
            <tbody>{clientes.map((c) => <tr key={c.id}><td><Link className="btn-link" to={`/admin/clientes/${c.id}`}>{c.nome}</Link></td><td className="texto-pequeno">{c.email}</td><td className="texto-pequeno">{formatarData(c.criadoEm as never)}</td><td>{c.totalPedidos ?? 0}</td><td>{reais(c.totalGastoCentavos ?? 0)}</td><td>{c.bloqueado && <span className="etiqueta etiqueta-erro">Bloqueado</span>}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <p className="texto-pequeno texto-suave">Clientes aparecem aqui após salvarem o perfil ou concluírem a primeira compra com conta.</p>
    </>
  );
}

export function DetalheCliente() {
  const { uid = "" } = useParams();
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const [c, setC] = useState<Cliente | null | undefined>(undefined);
  const [pedidos, setPedidos] = useState<{ id: string; codigo: string; status: string; valores: { totalCentavos: number }; criadoEm: unknown }[]>([]);
  const [justificativa, setJustificativa] = useState("");

  async function carregar() {
    const s = await getDoc(doc(db, "clientes", uid)).catch(() => null);
    setC(s?.exists() ? ({ id: s.id, ...(s.data() as Omit<Cliente, "id">) }) : null);
    if (possuiPermissao(PERMISSOES.PEDIDOS_VISUALIZAR)) {
      const p = await getDocs(query(collection(db, "pedidos"), where("usuarioId", "==", uid), orderBy("criadoEm", "desc"), limit(50))).catch(() => null);
      setPedidos(p?.docs.map((d) => ({ id: d.id, ...(d.data() as { codigo: string; status: string; valores: { totalCentavos: number }; criadoEm: unknown }) })) ?? []);
    }
  }
  useEffect(() => { void carregar(); }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  async function bloquear(bloqueado: boolean) {
    try { await chamar("adminApi", "clienteBloquear", { uid, bloqueado, justificativa }); avisar(bloqueado ? "Cliente bloqueado." : "Cliente desbloqueado.", "sucesso"); setJustificativa(""); await carregar(); }
    catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  if (c === undefined) return <Carregando />;
  if (c === null) return <div className="alerta alerta-erro">Cliente não encontrado.</div>;
  return (
    <>
      <Titulo titulo={c.nome}><Link className="btn btn-secundario btn-pequeno" to="/admin/clientes">Voltar</Link></Titulo>
      <div className="cartoes">
        <div className="cartao"><span className="texto-suave texto-pequeno">Contato</span><p>{c.email}<br />{c.telefone ? mascaraTelefone(c.telefone) : "—"}</p></div>
        <div className="cartao"><span className="texto-suave texto-pequeno">Compras</span><p>{c.totalPedidos ?? 0} pedidos · {reais(c.totalGastoCentavos ?? 0)}</p></div>
        <div className="cartao"><span className="texto-suave texto-pequeno">Situação</span><p>{c.bloqueado ? <span className="etiqueta etiqueta-erro">Bloqueado</span> : <span className="etiqueta etiqueta-ok">Ativo</span>}{c.bloqueio?.justificativa && <><br /><span className="texto-pequeno">{c.bloqueio.justificativa}</span></>}</p></div>
      </div>
      {possuiPermissao(PERMISSOES.CLIENTES_GERENCIAR) && (
        <section className="bloco" style={{ marginTop: 16 }}>
          <h2>{c.bloqueado ? "Desbloquear" : "Bloquear"} cliente</h2>
          <label className="campo"><span>Justificativa (obrigatória, registrada na auditoria)</span><input value={justificativa} onChange={(e) => setJustificativa(e.target.value)} /></label>
          <button className={`btn btn-pequeno ${c.bloqueado ? "btn-secundario" : "btn-perigo"}`} disabled={justificativa.trim().length < 5} onClick={() => void bloquear(!c.bloqueado)}>{c.bloqueado ? "Desbloquear" : "Bloquear"}</button>
        </section>
      )}
      {pedidos.length > 0 && (
        <section className="bloco">
          <h2>Pedidos</h2>
          <table className="tabela"><tbody>{pedidos.map((p) => <tr key={p.id}><td><Link className="btn-link" to={`/admin/pedidos/${p.id}`}>{p.codigo}</Link></td><td>{formatarData(p.criadoEm as never)}</td><td>{ROTULOS_STATUS_PEDIDO[p.status]}</td><td>{reais(p.valores.totalCentavos)}</td></tr>)}</tbody></table>
        </section>
      )}
    </>
  );
}
