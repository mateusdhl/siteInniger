import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { chamar, mensagemErro } from "../lib/api";
import { reais } from "../lib/formato";
import Carregando from "../loja/componentes/Carregando";

interface Resumo { pedidosCriados: number; pedidosPagos: number; faturamentoCentavos: number; ticketMedioCentavos: number; itensVendidos: number; cancelados: number; reembolsosCentavos: number; taxasCentavos: number }
interface Dashboard {
  dias: number; atual: Resumo | null; anterior: Resumo | null;
  serie: { dia: string; faturamentoCentavos: number; pedidosPagos: number; pedidosCriados: number }[];
  filas: { aguardandoPagamento: number; aPreparar: number; emSeparacao: number; cancelamentosSolicitados: number; chamadosAbertos: number | null };
  estoqueBaixo: { id: string; nome: string; sku: string; fisico: number; reservado: number; minimo: number; variacoes: { nome: string; disponivel: number }[] }[];
  maisVendidos: { id: string; nome: string; vendas: number }[];
}

function variacao(atual: number, anterior: number): string {
  if (!anterior) return atual ? "sem base de comparação" : "—";
  const v = Math.round(((atual - anterior) / anterior) * 100);
  return `${v >= 0 ? "+" : ""}${v}% vs. período anterior`;
}

export default function Visao() {
  const [dias, setDias] = useState(30);
  const [dados, setDados] = useState<(Dashboard & { geradoEm: number }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tabela, setTabela] = useState(false);

  useEffect(() => {
    setDados(null);
    chamar<Dashboard>("adminApi", "dashboardResumo", { dias }).then((r) => setDados({ ...r, geradoEm: Date.now() })).catch((e) => setErro(mensagemErro(e)));
  }, [dias]);

  if (erro) return <div className="alerta alerta-erro">{erro}</div>;
  if (!dados) return <Carregando />;
  const a = dados.atual, b = dados.anterior;
  // Completa os dias sem movimento com zero (eixo contínuo).
  const serie = Array.from({ length: dias }, (_, i) => {
    const d = new Date(dados.geradoEm - (dias - 1 - i) * 86_400_000);
    const chave = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
    return dados.serie.find((s) => s.dia === chave) ?? { dia: chave, faturamentoCentavos: 0, pedidosPagos: 0, pedidosCriados: 0 };
  });
  const max = Math.max(1, ...serie.map((s) => s.faturamentoCentavos));
  const f = dados.filas;

  return (
    <>
      <div className="painel-topo">
        <h1>Visão geral</h1>
        <div className="filtros-linha" style={{ margin: 0 }}>
          <label className="sr-only" htmlFor="periodo">Período</label>
          <select id="periodo" value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            <option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option>
          </select>
        </div>
      </div>

      <div className="indicadores">
        <Link to="/admin/pedidos?status=pago" className="indicador"><span>Pedidos a preparar</span><strong>{f.aPreparar}</strong><small>pagos, aguardando separação</small></Link>
        <Link to="/admin/pedidos?status=em_separacao" className="indicador"><span>Em separação</span><strong>{f.emSeparacao}</strong></Link>
        <Link to="/admin/pedidos?status=aguardando_pagamento" className="indicador"><span>Aguardando pagamento</span><strong>{f.aguardandoPagamento}</strong></Link>
        <Link to="/admin/pedidos?cancelamento=1" className="indicador"><span>Cancelamentos solicitados</span><strong>{f.cancelamentosSolicitados}</strong></Link>
        {f.chamadosAbertos !== null && <Link to="/admin/atendimento" className="indicador"><span>Chamados abertos</span><strong>{f.chamadosAbertos}</strong></Link>}
      </div>

      {a && b && (
        <>
          <div className="indicadores">
            <div className="indicador"><span>Faturamento (pagos)</span><strong>{reais(a.faturamentoCentavos)}</strong><small>{variacao(a.faturamentoCentavos, b.faturamentoCentavos)}</small></div>
            <div className="indicador"><span>Pedidos pagos</span><strong>{a.pedidosPagos}</strong><small>{variacao(a.pedidosPagos, b.pedidosPagos)}</small></div>
            <div className="indicador"><span>Ticket médio</span><strong>{reais(a.ticketMedioCentavos)}</strong><small>{variacao(a.ticketMedioCentavos, b.ticketMedioCentavos)}</small></div>
            <div className="indicador"><span>Conversão de pedidos</span><strong>{a.pedidosCriados ? `${Math.round((a.pedidosPagos / a.pedidosCriados) * 100)}%` : "—"}</strong><small>{a.pedidosCriados} criados · {a.cancelados} cancelados</small></div>
          </div>
          <section className="bloco">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0 }}>Faturamento diário</h2>
              <button className="btn-link texto-pequeno" onClick={() => setTabela((v) => !v)} aria-expanded={tabela}>{tabela ? "Ver gráfico" : "Ver tabela"}</button>
            </div>
            {tabela ? (
              <div className="tabela-rolagem" style={{ maxHeight: 320, marginTop: 10 }}>
                <table className="tabela"><thead><tr><th>Dia</th><th>Faturamento</th><th>Pagos</th><th>Criados</th></tr></thead>
                  <tbody>{serie.slice().reverse().map((s) => <tr key={s.dia}><td>{s.dia.split("-").reverse().join("/")}</td><td>{reais(s.faturamentoCentavos)}</td><td>{s.pedidosPagos}</td><td>{s.pedidosCriados}</td></tr>)}</tbody></table>
              </div>
            ) : (
              <>
                <div className="grafico-barras" role="img" aria-label={`Faturamento diário nos últimos ${dias} dias; máximo de ${reais(max)} em um dia.`}>
                  {serie.map((s) => <div key={s.dia} className="barra" style={{ height: `${Math.max(s.faturamentoCentavos ? 2 : 0, (s.faturamentoCentavos / max) * 100)}%` }} data-dica={`${s.dia.split("-").reverse().join("/")}: ${reais(s.faturamentoCentavos)} · ${s.pedidosPagos} pagos`} />)}
                </div>
                <div className="grafico-eixo"><span>{serie[0].dia.split("-").reverse().join("/")}</span><span>máx. {reais(max)}/dia</span><span>hoje</span></div>
              </>
            )}
          </section>
        </>
      )}

      <div className="cartoes">
        <section className="cartao">
          <h2 style={{ fontSize: 17 }}>Estoque baixo</h2>
          {dados.estoqueBaixo.length === 0 ? <p className="texto-suave texto-pequeno">Nenhum produto publicado abaixo do mínimo.</p> : (
            <ul style={{ paddingLeft: 18, fontSize: 14 }}>{dados.estoqueBaixo.map((p) => <li key={p.id}><Link className="btn-link" to={`/admin/produtos/${p.id}`}>{p.nome}</Link> — {p.variacoes.length ? p.variacoes.map((v) => `${v.nome}: ${v.disponivel}`).join(", ") : `${p.fisico - p.reservado} disponíveis (mín. ${p.minimo})`}</li>)}</ul>
          )}
        </section>
        <section className="cartao">
          <h2 style={{ fontSize: 17 }}>Mais vendidos</h2>
          {dados.maisVendidos.length === 0 ? <p className="texto-suave texto-pequeno">Ainda sem vendas registradas.</p> : (
            <ol style={{ paddingLeft: 18, fontSize: 14 }}>{dados.maisVendidos.map((p) => <li key={p.id}><Link className="btn-link" to={`/admin/produtos/${p.id}`}>{p.nome}</Link> — {p.vendas} un.</li>)}</ol>
          )}
        </section>
      </div>
    </>
  );
}
