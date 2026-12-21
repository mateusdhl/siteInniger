import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { collection, doc, limit, onSnapshot, orderBy, query, where, type QueryConstraint } from "firebase/firestore";
import { db } from "../firebase";
import { chamar, mensagemErro } from "../lib/api";
import { formatarDataHora, mascaraCep, mascaraCpf, mascaraTelefone, reais, ROTULOS_STATUS_PAGAMENTO, ROTULOS_STATUS_PEDIDO } from "../lib/formato";
import { classeStatus, type PedidoCliente } from "../loja/paginas/Pedido";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { Titulo } from "./comum";

interface PedidoAdmin extends PedidoCliente {
  id: string; usuarioId: string;
  cliente: { nome: string; email: string; telefone: string; cpf: string };
  pagamento: PedidoCliente["pagamento"] & { referenciaExterna: string | null; taxaCentavos: number | null; reembolsadoCentavos: number };
  observacaoCliente: string | null; observacaoInterna: string | null; cupom: { codigo: string } | null;
  itens: (PedidoCliente["itens"][number] & { sku: string })[];
}

export function ListaPedidosAdmin() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const cancelamento = params.get("cancelamento") === "1";
  const [codigo, setCodigo] = useState("");
  const [pedidos, setPedidos] = useState<PedidoAdmin[] | null>(null);

  useEffect(() => {
    const filtros: QueryConstraint[] = cancelamento
      ? [where("cancelamentoSolicitado", "==", true), where("status", "in", ["pago", "em_separacao"])]
      : status ? [where("status", "==", status), orderBy("criadoEm", "desc")] : [orderBy("criadoEm", "desc")];
    return onSnapshot(query(collection(db, "pedidos"), ...filtros, limit(100)),
      (s) => setPedidos(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PedidoAdmin, "id">) }))), () => setPedidos([]));
  }, [status, cancelamento]);

  const lista = (pedidos ?? []).filter((p) => !codigo || p.codigo.includes(codigo.toUpperCase()) || p.cliente.nome.toLowerCase().includes(codigo.toLowerCase()));
  return (
    <>
      <Titulo titulo="Pedidos" />
      <div className="filtros-linha">
        <select value={cancelamento ? "cancelamento" : status} onChange={(e) => setParams(e.target.value === "cancelamento" ? { cancelamento: "1" } : e.target.value ? { status: e.target.value } : {})} aria-label="Status">
          <option value="">Todos os status</option>
          {Object.entries(ROTULOS_STATUS_PEDIDO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          <option value="cancelamento">Cancelamento solicitado</option>
        </select>
        <input type="search" placeholder="Código ou nome do cliente" value={codigo} onChange={(e) => setCodigo(e.target.value)} aria-label="Buscar" />
      </div>
      {pedidos === null ? <Carregando /> : lista.length === 0 ? <div className="vazio"><p>Nenhum pedido.</p></div> : (
        <div className="tabela-rolagem bloco" style={{ padding: 0 }}>
          <table className="tabela">
            <thead><tr><th>Pedido</th><th>Data</th><th>Cliente</th><th>Total</th><th>Pagamento</th><th>Status</th></tr></thead>
            <tbody>{lista.map((p) => (
              <tr key={p.id}>
                <td><Link className="btn-link" to={`/admin/pedidos/${p.id}`}>{p.codigo}</Link>{p.cancelamentoSolicitado && <div><span className="etiqueta etiqueta-erro">cancelamento solicitado</span></div>}</td>
                <td className="texto-pequeno">{formatarDataHora(p.criadoEm as never)}</td>
                <td>{p.cliente.nome}{p.visitante && <span className="texto-pequeno texto-suave"> (visitante)</span>}</td>
                <td>{reais(p.valores.totalCentavos)}</td>
                <td className="texto-pequeno">{p.pagamento.provedor} · <span className={classeStatus(p.pagamento.status)}>{ROTULOS_STATUS_PAGAMENTO[p.pagamento.status] ?? p.pagamento.status}</span></td>
                <td><span className={classeStatus(p.status)}>{ROTULOS_STATUS_PEDIDO[p.status]}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function DetalhePedidoAdmin() {
  const { id = "" } = useParams();
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const [p, setP] = useState<PedidoAdmin | null | undefined>(undefined);
  const [envio, setEnvio] = useState({ codigoRastreio: "", transportadora: "Correios", urlRastreio: "" });
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => onSnapshot(doc(db, "pedidos", id), (s) => {
    const dados = s.exists() ? ({ id: s.id, ...(s.data() as Omit<PedidoAdmin, "id">) }) : null;
    setP(dados);
    if (dados) setNota((n) => n || dados.observacaoInterna || "");
  }, () => setP(null)), [id]);

  async function executar(acao: string, dados: Record<string, unknown>, sucesso: string) {
    setOcupado(true);
    try { await chamar("adminApi", acao, { pedidoId: id, ...dados }); avisar(sucesso, "sucesso"); }
    catch (e) { avisar(mensagemErro(e), "erro"); } finally { setOcupado(false); }
  }

  if (p === undefined) return <Carregando />;
  if (p === null) return <div className="alerta alerta-erro">Pedido não encontrado.</div>;
  const gerenciar = possuiPermissao(PERMISSOES.PEDIDOS_GERENCIAR);
  const urlCorreios = (codigo: string) => `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(codigo)}`;

  return (
    <>
      <Titulo titulo={`Pedido ${p.codigo}`}><Link className="btn btn-secundario btn-pequeno" to="/admin/pedidos">Voltar</Link></Titulo>
      <p><span className={classeStatus(p.status)}>{ROTULOS_STATUS_PEDIDO[p.status]}</span> <span className={classeStatus(p.pagamento.status)}>Pagamento {ROTULOS_STATUS_PAGAMENTO[p.pagamento.status] ?? p.pagamento.status}</span> <span className="texto-pequeno texto-suave">{formatarDataHora(p.criadoEm as never)}</span></p>
      {p.cancelamentoSolicitado && <div className="alerta alerta-aviso">O cliente solicitou cancelamento. Avalie e use “Cancelar e estornar”.</div>}
      <div className="layout-compra">
        <div>
          <section className="bloco">
            <h2>Itens</h2>
            <table className="tabela"><thead><tr><th>Produto</th><th>SKU</th><th>Qtd.</th><th>Total</th></tr></thead>
              <tbody>{p.itens.map((i) => <tr key={`${i.produtoId}-${i.variacaoId}`}><td><Link className="btn-link" to={`/admin/produtos/${i.produtoId}`}>{i.nome}</Link>{i.variacaoNome && ` (${i.variacaoNome})`}</td><td className="texto-pequeno">{i.sku}</td><td>{i.quantidade}</td><td>{reais(i.totalCentavos)}</td></tr>)}</tbody>
            </table>
            {p.observacaoCliente && <div className="alerta alerta-info" style={{ marginTop: 10 }}><strong>Observação do cliente:</strong> {p.observacaoCliente}</div>}
          </section>

          {gerenciar && (
            <section className="bloco">
              <h2>Ações</h2>
              {p.status === "aguardando_pagamento" && p.pagamento.provedor === "pix_manual" && possuiPermissao(PERMISSOES.PAGAMENTOS_VISUALIZAR) && (
                <div className="alerta alerta-info">
                  Confira no extrato do banco um Pix de <strong>{reais(p.valores.totalCentavos)}</strong> com identificador <strong>{p.codigo.replace(/-/g, "")}</strong>.
                  <label className="campo" style={{ marginTop: 8 }}><span>Comprovação (ex.: ID da transação / horário)</span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                  <button className="btn btn-primario btn-pequeno" disabled={ocupado || motivo.trim().length < 3} onClick={() => void executar("pedidoConfirmarPagamento", { nota: motivo }, "Pagamento confirmado.").then(() => setMotivo(""))}>Confirmar pagamento recebido</button>
                </div>
              )}
              {p.status === "aguardando_pagamento" && p.pagamento.provedor === "mercadopago" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                  <button className="btn btn-secundario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoConsultarProvedor", {}, "Situação consultada no Mercado Pago.")}>Consultar Mercado Pago</button>
                  <button className="btn btn-secundario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoReenviarCobranca", {}, "Nova cobrança gerada.")}>Gerar novo link</button>
                </div>
              )}
              {p.status === "pago" && <button className="btn btn-primario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoStatus", { status: "em_separacao" }, "Pedido em separação.")}>Iniciar separação</button>}
              {(p.status === "pago" || p.status === "em_separacao") && (
                <div className="bloco" style={{ marginTop: 10 }}>
                  <h3>Marcar como enviado</h3>
                  <div className="grade-form">
                    <label className="campo"><span>Código de rastreio</span><input value={envio.codigoRastreio} onChange={(e) => setEnvio({ ...envio, codigoRastreio: e.target.value.toUpperCase(), urlRastreio: envio.transportadora === "Correios" ? urlCorreios(e.target.value.toUpperCase()) : envio.urlRastreio })} /></label>
                    <label className="campo"><span>Transportadora</span><input value={envio.transportadora} onChange={(e) => setEnvio({ ...envio, transportadora: e.target.value })} /></label>
                    <label className="campo inteiro"><span>Link de rastreio (opcional)</span><input type="url" value={envio.urlRastreio} onChange={(e) => setEnvio({ ...envio, urlRastreio: e.target.value })} /></label>
                  </div>
                  <button className="btn btn-primario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoStatus", { status: "enviado", codigoRastreio: envio.codigoRastreio || null, transportadora: envio.transportadora || null, urlRastreio: envio.urlRastreio || null }, "Pedido marcado como enviado. O cliente foi avisado.")}>Confirmar envio</button>
                </div>
              )}
              {p.status === "enviado" && <button className="btn btn-primario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoStatus", { status: "entregue" }, "Pedido entregue.")}>Marcar como entregue</button>}

              {["aguardando_pagamento", "pago", "em_separacao", "enviado", "entregue"].includes(p.status) && possuiPermissao(PERMISSOES.PEDIDOS_CANCELAR) && (
                <div className="bloco" style={{ marginTop: 10 }}>
                  <h3>{p.status === "aguardando_pagamento" ? "Cancelar pedido" : "Cancelar / reembolsar"}</h3>
                  <label className="campo"><span>Motivo (fica no histórico)</span><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
                  {p.status === "aguardando_pagamento"
                    ? <button className="btn btn-perigo btn-pequeno" disabled={ocupado || motivo.trim().length < 3} onClick={() => confirm("Cancelar o pedido e liberar o estoque?") && void executar("pedidoCancelar", { motivo }, "Pedido cancelado.")}>Cancelar pedido</button>
                    : possuiPermissao(PERMISSOES.PAGAMENTOS_ESTORNAR) && <button className="btn btn-perigo btn-pequeno" disabled={ocupado || motivo.trim().length < 3} onClick={() => confirm("Estornar o pagamento e devolver os itens ao estoque?") && void executar("pedidoReembolsar", { motivo }, "Reembolso processado (ou registrado para estorno manual no caso de Pix).")}>Cancelar e estornar</button>}
                </div>
              )}
            </section>
          )}

          <section className="bloco">
            <h2>Histórico</h2>
            <ol className="linha-tempo">{p.historico.slice().reverse().map((h, i) => <li key={i}><strong>{ROTULOS_STATUS_PEDIDO[h.status] ?? h.status}</strong> · {formatarDataHora(h.em as never)}{h.nota && <div className="texto-pequeno texto-suave">{h.nota}</div>}</li>)}</ol>
            <label className="campo" style={{ marginTop: 12 }}><span>Nota interna (não visível ao cliente)</span><textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} /></label>
            <button className="btn btn-secundario btn-pequeno" disabled={ocupado} onClick={() => void executar("pedidoNota", { nota }, "Nota salva.")}>Salvar nota</button>
          </section>
        </div>
        <aside className="resumo">
          <dl>
            <dt>Subtotal</dt><dd>{reais(p.valores.subtotalCentavos)}</dd>
            <dt>Desconto{p.cupom ? ` (${p.cupom.codigo})` : ""}</dt><dd>− {reais(p.valores.descontoCentavos)}</dd>
            <dt>Frete ({p.frete.nome})</dt><dd>{reais(p.valores.freteCentavos)}</dd>
            <dt className="total">Total</dt><dd className="total">{reais(p.valores.totalCentavos)}</dd>
            {p.pagamento.taxaCentavos != null && <><dt>Taxa do meio</dt><dd>{reais(p.pagamento.taxaCentavos)}</dd></>}
            {p.pagamento.reembolsadoCentavos > 0 && <><dt>Reembolsado</dt><dd>{reais(p.pagamento.reembolsadoCentavos)}</dd></>}
          </dl>
          <p className="texto-pequeno"><strong>Pagamento:</strong> {p.pagamento.provedor} / {p.pagamento.metodo}{p.pagamento.referenciaExterna && <><br />Ref.: {p.pagamento.referenciaExterna}</>}</p>
          <p className="texto-pequeno"><strong>Cliente</strong><br />{p.cliente.nome}<br />{p.cliente.email}<br />{mascaraTelefone(p.cliente.telefone)} · CPF {mascaraCpf(p.cliente.cpf)}{!p.visitante && possuiPermissao(PERMISSOES.CLIENTES_VISUALIZAR) && <><br /><Link className="btn-link" to={`/admin/clientes/${p.usuarioId}`}>ver cliente</Link></>}</p>
          {p.endereco && <p className="texto-pequeno"><strong>Entrega</strong><br />{p.endereco.destinatario}<br />{p.endereco.logradouro}, {p.endereco.numero}{p.endereco.complemento ? ` — ${p.endereco.complemento}` : ""}<br />{p.endereco.bairro} · {p.endereco.cidade}/{p.endereco.uf}<br />CEP {mascaraCep(p.endereco.cep)}</p>}
          <button className="btn btn-secundario btn-bloco btn-pequeno" onClick={() => window.print()}>Imprimir</button>
        </aside>
      </div>
    </>
  );
}
