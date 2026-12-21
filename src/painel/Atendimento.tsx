import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { chamar, mensagemErro } from "../lib/api";
import { formatarDataHora } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { Titulo } from "./comum";

interface Chamado { id: string; assunto: string; status: string; pedidoId: string | null; nomeContato: string | null; emailContato: string | null; mensagens: { autor: string; texto: string; em: unknown }[]; atualizadoEm: unknown }

export function ListaChamados() {
  const [status, setStatus] = useState("aberto");
  const [lista, setLista] = useState<Chamado[] | null>(null);
  useEffect(() => onSnapshot(query(collection(db, "chamados"), where("status", "==", status), orderBy("atualizadoEm", "desc"), limit(100)),
    (s) => setLista(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Chamado, "id">) }))), () => setLista([])), [status]);
  return (
    <>
      <Titulo titulo="Atendimento" />
      <div className="filtros-linha"><select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="aberto">Aguardando equipe</option><option value="respondido">Respondidos</option><option value="resolvido">Resolvidos</option></select></div>
      {!lista ? <Carregando /> : lista.length === 0 ? <p className="texto-suave">Nenhum chamado.</p> : (
        <div className="bloco" style={{ padding: 0 }}><table className="tabela"><thead><tr><th>Assunto</th><th>Cliente</th><th>Pedido</th><th>Atualizado</th></tr></thead>
          <tbody>{lista.map((c) => <tr key={c.id}><td><Link className="btn-link" to={`/admin/atendimento/${c.id}`}>{c.assunto}</Link></td><td>{c.nomeContato ?? "Visitante"}</td><td>{c.pedidoId ?? "—"}</td><td className="texto-pequeno">{formatarDataHora(c.atualizadoEm as never)}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}

export function DetalheChamado() {
  const { id = "" } = useParams();
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const [c, setC] = useState<Chamado | null | undefined>(undefined);
  const [texto, setTexto] = useState("");
  useEffect(() => onSnapshot(doc(db, "chamados", id), (s) => setC(s.exists() ? ({ id: s.id, ...(s.data() as Omit<Chamado, "id">) }) : null), () => setC(null)), [id]);

  async function responder(status: "respondido" | "resolvido") {
    try { await chamar("adminApi", "chamadoResponder", { chamadoId: id, mensagem: texto, status }); setTexto(""); avisar(status === "resolvido" ? "Chamado encerrado." : "Resposta enviada ao cliente.", "sucesso"); }
    catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  if (c === undefined) return <Carregando />;
  if (!c) return <div className="alerta alerta-erro">Chamado não encontrado.</div>;
  return (
    <>
      <Titulo titulo={`Chamado: ${c.assunto}`}><Link className="btn btn-secundario btn-pequeno" to="/admin/atendimento">Voltar</Link></Titulo>
      <p className="texto-pequeno">{c.nomeContato ?? "Visitante"} {c.emailContato && `· ${c.emailContato}`} {c.pedidoId && <>· pedido <Link className="btn-link" to={`/admin/pedidos/${c.pedidoId}`}>{c.pedidoId}</Link></>}</p>
      {c.mensagens.map((m, i) => (
        <div key={i} className="alerta" style={{ background: m.autor === "cliente" ? "#fff" : "var(--pink-soft)", borderColor: "var(--line)" }}>
          <strong className="texto-pequeno">{m.autor === "cliente" ? "Cliente" : "Equipe"}</strong> <span className="texto-pequeno texto-suave">{formatarDataHora(m.em as never)}</span>
          <p style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{m.texto}</p>
        </div>
      ))}
      {possuiPermissao(PERMISSOES.ATENDIMENTO_RESPONDER) && (
        <section className="bloco">
          <label className="campo"><span>Resposta (o cliente é avisado por e-mail, sem detalhes sensíveis)</span><textarea maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primario btn-pequeno" disabled={texto.trim().length < 2} onClick={() => void responder("respondido")}>Responder</button>
            <button className="btn btn-secundario btn-pequeno" onClick={() => void responder("resolvido")}>{texto.trim() ? "Responder e encerrar" : "Encerrar"}</button>
          </div>
        </section>
      )}
    </>
  );
}
