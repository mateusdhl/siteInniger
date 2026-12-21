import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import QRCode from "qrcode";
import { CheckCircle2, Copy } from "lucide-react";
import { auth, db } from "../../firebase";
import { ambiente } from "../../config/ambiente";
import { chamar, mensagemErro } from "../../lib/api";
import { formatarData, formatarDataHora, reais, ROTULOS_STATUS_PAGAMENTO, ROTULOS_STATUS_PEDIDO } from "../../lib/formato";
import { useSeo } from "../../lib/seo";
import { useAvisos } from "../contexto/contextos";
import Carregando from "../componentes/Carregando";

export interface PedidoCliente {
  codigo: string;
  status: string;
  visitante: boolean;
  cliente: { nome: string; email: string };
  endereco: { destinatario: string; logradouro: string; numero: string; complemento: string | null; bairro: string; cidade: string; uf: string; cep: string } | null;
  itens: { produtoId: string; variacaoId: string | null; nome: string; variacaoNome: string | null; imagem: string | null; quantidade: number; precoUnitarioCentavos: number; totalCentavos: number; slug?: string }[];
  valores: { subtotalCentavos: number; descontoCentavos: number; freteCentavos: number; totalCentavos: number };
  frete: { nome: string; prazoMinDias: number; prazoMaxDias: number };
  pagamento: { provedor: string; metodo: string; status: string; urlPagamento: string | null; pixCopiaECola: string | null; expiraEm: unknown };
  envio: { codigoRastreio: string | null; transportadora: string | null; urlRastreio: string | null };
  historico: { status: string; em: unknown; nota: string | null }[];
  cancelamentoSolicitado: boolean;
  criadoEm: unknown;
}

export function classeStatus(status: string): string {
  if (["pago", "em_separacao", "enviado", "entregue", "aprovado"].includes(status)) return "etiqueta etiqueta-ok";
  if (["cancelado", "reembolsado", "recusado", "expirado", "estornado"].includes(status)) return "etiqueta etiqueta-erro";
  return "etiqueta etiqueta-aviso";
}

export function BlocoPix({ codigo }: { codigo: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const { avisar } = useAvisos();
  useEffect(() => { void QRCode.toDataURL(codigo, { margin: 1, width: 440 }).then(setQr); }, [codigo]);
  return (
    <div className="pix-caixa">
      {qr && <img src={qr} alt="QR Code Pix para pagamento" width={220} height={220} />}
      <p className="texto-pequeno texto-suave">Abra o app do seu banco, escolha Pix e escaneie o código ou use o copia-e-cola:</p>
      <textarea className="pix-codigo" readOnly value={codigo} aria-label="Código Pix copia e cola" onFocus={(e) => e.currentTarget.select()} />
      <button className="btn btn-primario" style={{ marginTop: 8 }} onClick={() => void navigator.clipboard.writeText(codigo).then(() => avisar("Código Pix copiado.", "sucesso"))}><Copy size={16} />Copiar código Pix</button>
    </div>
  );
}

export function DetalhePedido({ pedido, id }: { pedido: PedidoCliente; id: string }) {
  const { avisar } = useAvisos();
  const [gerando, setGerando] = useState(false);
  const aguardando = pedido.status === "aguardando_pagamento";

  async function pagarNovamente() {
    setGerando(true);
    try {
      const r = await chamar<{ pagamento: { urlPagamento: string | null; erro: string | null } }>("lojaApi", "pagarPedido", { pedidoId: id });
      if (r.pagamento.erro) avisar(r.pagamento.erro, "erro");
      else if (r.pagamento.urlPagamento) window.location.assign(r.pagamento.urlPagamento);
    } catch (e) { avisar(mensagemErro(e), "erro"); } finally { setGerando(false); }
  }

  async function simular(status: "aprovado" | "recusado") {
    try { await chamar("lojaApi", "simularPagamento", { pedidoId: id, status }); } catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  return (
    <div className="layout-compra">
      <div>
        <section className="bloco">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span className={classeStatus(pedido.status)}>{ROTULOS_STATUS_PEDIDO[pedido.status] ?? pedido.status}</span>
            <span className={classeStatus(pedido.pagamento.status)}>Pagamento: {ROTULOS_STATUS_PAGAMENTO[pedido.pagamento.status] ?? pedido.pagamento.status}</span>
          </div>
          <p className="texto-pequeno texto-suave" style={{ marginTop: 8 }}>Feito em {formatarDataHora(pedido.criadoEm as never)}</p>

          {aguardando && pedido.pagamento.pixCopiaECola && (
            <>
              <h2>Pague com Pix</h2>
              <p>Valor: <strong>{reais(pedido.valores.totalCentavos)}</strong>{pedido.pagamento.expiraEm ? <> · válido até {formatarDataHora(pedido.pagamento.expiraEm as never)}</> : null}</p>
              <BlocoPix codigo={pedido.pagamento.pixCopiaECola} />
              {pedido.pagamento.provedor === "pix_manual" && <div className="alerta alerta-info" style={{ marginTop: 14 }}>Assim que identificarmos o pagamento, o status deste pedido será atualizado e você receberá um e-mail. Isso pode levar algumas horas em dias úteis.</div>}
            </>
          )}
          {aguardando && !pedido.pagamento.pixCopiaECola && pedido.pagamento.provedor !== "simulado" && (
            <div style={{ marginTop: 12 }}>
              <p>Seu pagamento ainda não foi confirmado.</p>
              {pedido.pagamento.urlPagamento
                ? <a className="btn btn-primario" href={pedido.pagamento.urlPagamento}>Ir para o pagamento</a>
                : <button className="btn btn-primario" onClick={() => void pagarNovamente()} disabled={gerando}>{gerando ? "Gerando…" : "Tentar pagar novamente"}</button>}
            </div>
          )}
          {aguardando && pedido.pagamento.provedor === "simulado" && ambiente.usarEmuladores && (
            <div className="alerta alerta-info" style={{ marginTop: 12 }}>
              Ambiente local: simule o retorno do provedor.
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button className="btn btn-primario btn-pequeno" onClick={() => void simular("aprovado")}>Simular aprovação</button>
                <button className="btn btn-secundario btn-pequeno" onClick={() => void simular("recusado")}>Simular recusa</button>
              </div>
            </div>
          )}
          {pedido.envio.codigoRastreio && (
            <div className="alerta alerta-info" style={{ marginTop: 12 }}>
              Rastreio ({pedido.envio.transportadora ?? "transportadora"}): <strong>{pedido.envio.codigoRastreio}</strong>
              {pedido.envio.urlRastreio && <> · <a className="btn-link" href={pedido.envio.urlRastreio} target="_blank" rel="noopener noreferrer">acompanhar entrega</a></>}
            </div>
          )}
        </section>

        <section className="bloco">
          <h2>Itens</h2>
          {pedido.itens.map((i) => (
            <div key={`${i.produtoId}-${i.variacaoId}`} className="item-carrinho">
              {i.imagem ? <img src={i.imagem} alt="" loading="lazy" /> : <div className="esqueleto" style={{ width: 80, height: 100 }} />}
              <div><h3>{i.nome}</h3>{i.variacaoNome && <div className="texto-pequeno texto-suave">{i.variacaoNome}</div>}<div className="texto-pequeno">{i.quantidade} × {reais(i.precoUnitarioCentavos)}</div></div>
              <strong>{reais(i.totalCentavos)}</strong>
            </div>
          ))}
        </section>

        <section className="bloco">
          <h2>Histórico</h2>
          <ol className="linha-tempo">
            {pedido.historico.slice().reverse().map((h, n) => <li key={n}><strong>{ROTULOS_STATUS_PEDIDO[h.status] ?? h.status}</strong> · <span className="texto-suave">{formatarDataHora(h.em as never)}</span>{h.nota && <div className="texto-pequeno texto-suave">{h.nota}</div>}</li>)}
          </ol>
        </section>
      </div>
      <aside className="resumo">
        <dl>
          <dt>Subtotal</dt><dd>{reais(pedido.valores.subtotalCentavos)}</dd>
          {pedido.valores.descontoCentavos > 0 && <><dt>Desconto</dt><dd>− {reais(pedido.valores.descontoCentavos)}</dd></>}
          <dt>Frete ({pedido.frete.nome})</dt><dd>{pedido.valores.freteCentavos === 0 ? "Grátis" : reais(pedido.valores.freteCentavos)}</dd>
          <dt className="total">Total</dt><dd className="total">{reais(pedido.valores.totalCentavos)}</dd>
        </dl>
        {pedido.endereco && (
          <p className="texto-pequeno"><strong>Entrega para</strong><br />{pedido.endereco.destinatario}<br />{pedido.endereco.logradouro}, {pedido.endereco.numero}{pedido.endereco.complemento ? ` — ${pedido.endereco.complemento}` : ""}<br />{pedido.endereco.bairro} · {pedido.endereco.cidade}/{pedido.endereco.uf}</p>
        )}
        <p className="texto-pequeno texto-suave">Prazo estimado: {pedido.frete.prazoMinDias} a {pedido.frete.prazoMaxDias} dias úteis após a postagem.</p>
        <Link to="/atendimento" className="btn btn-secundario btn-bloco">Preciso de ajuda</Link>
      </aside>
    </div>
  );
}

export default function Pedido() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const local = useLocation() as { state?: { novo?: boolean } };
  const [pedido, setPedido] = useState<PedidoCliente | null>(null);
  const [estado, setEstado] = useState<"carregando" | "ok" | "sem_acesso">("carregando");
  useSeo({ titulo: `Pedido ${id}`, semIndice: true });

  useEffect(() => {
    let cancelarDoc: (() => void) | null = null;
    const cancelarAuth = onAuthStateChanged(auth, (usuario) => {
      cancelarDoc?.();
      if (!usuario) { setEstado("sem_acesso"); return; }
      cancelarDoc = onSnapshot(doc(db, "pedidos", id), (snap) => {
        if (!snap.exists()) { setEstado("sem_acesso"); return; }
        setPedido(snap.data() as PedidoCliente);
        setEstado("ok");
      }, () => setEstado("sem_acesso"));
    });
    return () => { cancelarAuth(); cancelarDoc?.(); };
  }, [id]);

  const retorno = params.get("retorno");
  if (estado === "carregando") return <Carregando />;
  if (estado === "sem_acesso" || !pedido) {
    return (
      <div className="pagina-estreita">
        <h1>Pedido {id}</h1>
        <p>Para ver este pedido, entre na conta usada na compra ou consulte pelo código e e-mail.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn btn-primario" to="/login" state={{ voltar: `/pedido/${id}` }}>Entrar</Link>
          <Link className="btn btn-secundario" to={`/acompanhar-pedido?codigo=${encodeURIComponent(id)}`}>Acompanhar sem login</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-site pagina">
      {(local.state?.novo || retorno === "sucesso") && (
        <div className="alerta alerta-ok" style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <CheckCircle2 size={22} />
          <span>Pedido <strong>{pedido.codigo}</strong> recebido! Enviamos os detalhes para {pedido.cliente.email}. {pedido.visitante && "Guarde o código para acompanhar sem login."}</span>
        </div>
      )}
      {retorno === "falha" && <div className="alerta alerta-erro">O pagamento não foi concluído. Você pode tentar novamente abaixo.</div>}
      {retorno === "pendente" && <div className="alerta alerta-aviso">Pagamento em processamento. Atualizaremos este pedido automaticamente.</div>}
      <h1>Pedido {pedido.codigo}</h1>
      <p className="texto-suave texto-pequeno">Realizado em {formatarData(pedido.criadoEm as never)}</p>
      <DetalhePedido pedido={pedido} id={id} />
    </div>
  );
}
