import { useEffect, useState, type FormEvent } from "react";
import { collection, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { chamar, mensagemErro } from "../lib/api";
import { formatarDataHora } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { usePedidosCliente } from "./dados";

interface Chamado { id: string; assunto: string; status: string; pedidoId: string | null; mensagens: { autor: string; texto: string; em: unknown }[]; atualizadoEm: unknown }
const ASSUNTOS: Record<string, string> = { pedido: "Pedido", troca_devolucao: "Troca ou devolução", pagamento: "Pagamento", entrega: "Entrega", produto: "Dúvida sobre produto", privacidade: "Privacidade e dados", outro: "Outro" };

export default function Chamados() {
  const { cliente } = useAuth();
  const { pedidos } = usePedidosCliente(20);
  const { avisar } = useAvisos();
  const [chamados, setChamados] = useState<Chamado[]>([]);
  const [novo, setNovo] = useState({ assunto: "pedido", pedidoId: "", mensagem: "" });
  const [aberto, setAberto] = useState<string | null>(null);
  const [resposta, setResposta] = useState("");

  useEffect(() => {
    if (!cliente) return;
    return onSnapshot(query(collection(db, "chamados"), where("usuarioId", "==", cliente.uid), orderBy("atualizadoEm", "desc"), limit(30)),
      (s) => setChamados(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Chamado, "id">) }))), () => undefined);
  }, [cliente]);

  async function abrir(e: FormEvent) {
    e.preventDefault();
    try {
      await chamar("contaApi", "abrirChamado", { assunto: novo.assunto, mensagem: novo.mensagem, pedidoId: novo.pedidoId || null });
      setNovo({ assunto: "pedido", pedidoId: "", mensagem: "" });
      avisar("Chamado aberto. Responderemos por aqui e por e-mail.", "sucesso");
    } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  async function responder(e: FormEvent, chamadoId: string) {
    e.preventDefault();
    try { await chamar("contaApi", "responderChamado", { chamadoId, mensagem: resposta }); setResposta(""); } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  return (
    <>
      <form className="bloco" onSubmit={abrir}>
        <h2>Novo chamado</h2>
        <div className="grade-form">
          <label className="campo"><span>Assunto</span><select value={novo.assunto} onChange={(e) => setNovo({ ...novo, assunto: e.target.value })}>{Object.entries(ASSUNTOS).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></label>
          <label className="campo"><span>Pedido (opcional)</span><select value={novo.pedidoId} onChange={(e) => setNovo({ ...novo, pedidoId: e.target.value })}><option value="">—</option>{(pedidos ?? []).map((p) => <option key={p.id} value={p.id}>{p.codigo}</option>)}</select></label>
          <label className="campo inteiro"><span>Mensagem</span><textarea required minLength={10} maxLength={3000} value={novo.mensagem} onChange={(e) => setNovo({ ...novo, mensagem: e.target.value })} /></label>
        </div>
        <button className="btn btn-primario">Enviar</button>
      </form>
      <h2>Meus chamados</h2>
      {chamados.length === 0 && <p className="texto-suave">Nenhum chamado.</p>}
      {chamados.map((c) => (
        <div key={c.id} className="bloco">
          <button className="btn-link" onClick={() => setAberto(aberto === c.id ? null : c.id)}>{ASSUNTOS[c.assunto] ?? c.assunto}{c.pedidoId ? ` · ${c.pedidoId}` : ""}</button>{" "}
          <span className={`etiqueta ${c.status === "respondido" ? "etiqueta-ok" : c.status === "resolvido" ? "" : "etiqueta-aviso"}`}>{c.status === "aberto" ? "Aguardando equipe" : c.status === "respondido" ? "Respondido" : "Encerrado"}</span>
          <span className="texto-pequeno texto-suave"> · {formatarDataHora(c.atualizadoEm as never)}</span>
          {aberto === c.id && (
            <div style={{ marginTop: 12 }}>
              {c.mensagens.map((m, i) => (
                <div key={i} className="alerta" style={{ background: m.autor === "cliente" ? "#fff" : "var(--paper)", borderColor: "var(--line)" }}>
                  <strong className="texto-pequeno">{m.autor === "cliente" ? "Você" : "Equipe Inniger"}</strong> <span className="texto-pequeno texto-suave">{formatarDataHora(m.em as never)}</span>
                  <p style={{ margin: "4px 0 0", whiteSpace: "pre-line" }}>{m.texto}</p>
                </div>
              ))}
              {c.status !== "resolvido" && (
                <form onSubmit={(e) => void responder(e, c.id)}>
                  <label className="campo"><span>Responder</span><textarea required minLength={2} maxLength={3000} value={resposta} onChange={(e) => setResposta(e.target.value)} /></label>
                  <button className="btn btn-secundario btn-pequeno">Enviar resposta</button>
                </form>
              )}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
