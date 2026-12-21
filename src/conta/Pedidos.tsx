import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { usePedidosCliente } from "./dados";
import { formatarData, reais, ROTULOS_STATUS_PEDIDO } from "../lib/formato";
import { classeStatus, DetalhePedido } from "../loja/paginas/Pedido";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";

export function ListaPedidos() {
  const { pedidos, erro } = usePedidosCliente();
  if (erro) return <div className="alerta alerta-erro">{erro}</div>;
  if (pedidos === null) return <p className="texto-suave">Carregando…</p>;
  if (pedidos.length === 0) return <div className="vazio"><h2>Nenhum pedido ainda</h2><Link className="btn btn-primario" to="/produtos">Ver produtos</Link></div>;
  return (
    <div className="tabela-rolagem">
      <table className="tabela">
        <thead><tr><th>Pedido</th><th>Data</th><th>Status</th><th>Total</th></tr></thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <td><Link className="btn-link" to={`/minha-conta/pedidos/${p.id}`}>{p.codigo}</Link></td>
              <td>{formatarData(p.criadoEm as never)}</td>
              <td><span className={classeStatus(p.status)}>{ROTULOS_STATUS_PEDIDO[p.status] ?? p.status}</span></td>
              <td>{reais(p.valores.totalCentavos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Avaliar({ produtoId, nome }: { produtoId: string; nome: string }) {
  const { avisar } = useAvisos();
  const [aberto, setAberto] = useState(false);
  const [nota, setNota] = useState(5);
  const [comentario, setComentario] = useState("");
  const [exibirNome, setExibirNome] = useState(false);
  const [enviado, setEnviado] = useState(false);
  if (enviado) return <span className="texto-pequeno texto-ok">Avaliação enviada para moderação.</span>;
  if (!aberto) return <button className="btn-link texto-pequeno" onClick={() => setAberto(true)}>Avaliar {nome}</button>;
  return (
    <form className="bloco" onSubmit={async (e) => {
      e.preventDefault();
      try { await chamar("lojaApi", "avaliarProduto", { produtoId, nota, comentario, exibirNome }); setEnviado(true); }
      catch (er) { avisar(mensagemErro(er), "erro"); }
    }}>
      <label className="campo"><span>Nota</span><select value={nota} onChange={(e) => setNota(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}</select></label>
      <label className="campo"><span>Comentário</span><textarea minLength={10} maxLength={1500} required value={comentario} onChange={(e) => setComentario(e.target.value)} /></label>
      <label className="caixa-marcacao"><input type="checkbox" checked={exibirNome} onChange={(e) => setExibirNome(e.target.checked)} />Exibir meu primeiro nome (caso contrário, “Cliente verificado”)</label>
      <button className="btn btn-primario btn-pequeno">Enviar avaliação</button>
    </form>
  );
}

export function PedidoDaConta() {
  const { id = "" } = useParams();
  const { pedidos } = usePedidosCliente();
  const { avisar } = useAvisos();
  const [motivo, setMotivo] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const pedido = pedidos?.find((p) => p.id === id);
  if (pedidos === null) return <p className="texto-suave">Carregando…</p>;
  if (!pedido) return <div className="alerta alerta-erro">Pedido não encontrado.</div>;
  const podeCancelar = ["aguardando_pagamento", "pago", "em_separacao"].includes(pedido.status) && !pedido.cancelamentoSolicitado;

  async function cancelar() {
    setCancelando(true);
    try {
      const r = await chamar<{ resultado: string }>("contaApi", "cancelarPedido", { pedidoId: id, motivo });
      avisar(r.resultado === "solicitado" ? "Solicitação de cancelamento enviada. Responderemos em breve." : "Pedido cancelado.", "sucesso");
      setMotivo("");
    } catch (e) { avisar(mensagemErro(e), "erro"); } finally { setCancelando(false); }
  }

  return (
    <>
      <Link className="btn-link texto-pequeno" to="/minha-conta/pedidos">← Meus pedidos</Link>
      <h2 style={{ marginTop: 8 }}>Pedido {pedido.codigo}</h2>
      {pedido.cancelamentoSolicitado && <div className="alerta alerta-info">Cancelamento solicitado. Nossa equipe está analisando.</div>}
      <DetalhePedido pedido={pedido} id={id} />
      {pedido.status === "entregue" && (
        <section className="bloco"><h2>Avalie sua compra</h2>{pedido.itens.map((i) => <div key={i.produtoId}><Avaliar produtoId={i.produtoId} nome={i.nome} /></div>)}</section>
      )}
      {podeCancelar && (
        <section className="bloco">
          <h2>Cancelar pedido</h2>
          <p className="texto-pequeno texto-suave">{pedido.status === "aguardando_pagamento" ? "O pedido será cancelado imediatamente e o estoque liberado." : "Como o pagamento já foi aprovado, enviaremos a solicitação para a equipe e o estorno será feito pelo mesmo meio."}</p>
          <label className="campo"><span>Motivo</span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} minLength={3} maxLength={300} /></label>
          <button className="btn btn-perigo" disabled={cancelando || motivo.trim().length < 3} onClick={() => void cancelar()}>{cancelando ? "Enviando…" : "Cancelar pedido"}</button>
        </section>
      )}
    </>
  );
}
