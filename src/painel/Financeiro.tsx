import { useState } from "react";
import { chamar, mensagemErro } from "../lib/api";
import { reais } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import { Titulo } from "./comum";

interface Relatorio { totalPedidos: number; truncado: boolean; brutoCentavos: number; produtosCentavos: number; freteCentavos: number; descontosCentavos: number; taxasCentavos: number; reembolsosCentavos: number; pendentesCentavos: number; liquidoCentavos: number; porProvedor: Record<string, { pedidos: number; brutoCentavos: number; taxasCentavos: number }> }

const hoje = () => new Date().toISOString().slice(0, 10);
const inicioMes = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10); };

export default function Financeiro() {
  const { possuiPermissao } = useAuth();
  const { avisar } = useAvisos();
  const [inicio, setInicio] = useState(inicioMes());
  const [fim, setFim] = useState(hoje());
  const [r, setR] = useState<Relatorio | null>(null);
  const [carregando, setCarregando] = useState(false);
  const periodo = () => ({ inicio: new Date(`${inicio}T00:00:00-03:00`).toISOString(), fim: new Date(`${fim}T23:59:59-03:00`).toISOString() });

  async function gerar() {
    setCarregando(true);
    try { setR(await chamar<Relatorio>("adminApi", "financeiroRelatorio", { ...periodo(), formato: "resumo" })); }
    catch (e) { avisar(mensagemErro(e), "erro"); } finally { setCarregando(false); }
  }

  async function exportar() {
    try {
      const { csv } = await chamar<{ csv: string }>("adminApi", "financeiroRelatorio", { ...periodo(), formato: "csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
      a.download = `inniger-pedidos-${inicio}-a-${fim}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { avisar(mensagemErro(e), "erro"); }
  }

  return (
    <>
      <Titulo titulo="Financeiro" />
      <div className="filtros-linha">
        <label>De <input type="date" value={inicio} max={fim} onChange={(e) => setInicio(e.target.value)} /></label>
        <label>até <input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
        <button className="btn btn-primario btn-pequeno" onClick={() => void gerar()} disabled={carregando}>{carregando ? "Gerando…" : "Gerar relatório"}</button>
        {possuiPermissao(PERMISSOES.FINANCEIRO_EXPORTAR) && <button className="btn btn-secundario btn-pequeno" onClick={() => void exportar()}>Exportar CSV</button>}
      </div>
      {r && (
        <>
          {r.truncado && <div className="alerta alerta-aviso">Mais de 5.000 pedidos no período: reduza o intervalo para valores exatos.</div>}
          <div className="indicadores">
            <div className="indicador"><span>Recebido (bruto)</span><strong>{reais(r.brutoCentavos)}</strong><small>pagamentos aprovados</small></div>
            <div className="indicador"><span>Taxas dos meios</span><strong>{reais(r.taxasCentavos)}</strong></div>
            <div className="indicador"><span>Reembolsos</span><strong>{reais(r.reembolsosCentavos)}</strong></div>
            <div className="indicador"><span>Líquido estimado</span><strong>{reais(r.liquidoCentavos)}</strong><small>antes de custos e impostos</small></div>
            <div className="indicador"><span>Aguardando pagamento</span><strong>{reais(r.pendentesCentavos)}</strong></div>
          </div>
          <section className="bloco">
            <h2>Composição</h2>
            <table className="tabela"><tbody>
              <tr><td>Produtos</td><td>{reais(r.produtosCentavos)}</td></tr>
              <tr><td>Frete cobrado</td><td>{reais(r.freteCentavos)}</td></tr>
              <tr><td>Descontos concedidos</td><td>− {reais(r.descontosCentavos)}</td></tr>
              <tr><td>Pedidos no período (todos os status)</td><td>{r.totalPedidos}</td></tr>
            </tbody></table>
            <h3 style={{ marginTop: 16 }}>Por meio de pagamento</h3>
            <table className="tabela"><thead><tr><th>Meio</th><th>Pedidos</th><th>Bruto</th><th>Taxas</th></tr></thead>
              <tbody>{Object.entries(r.porProvedor).map(([k, v]) => <tr key={k}><td>{k.replace(":", " / ")}</td><td>{v.pedidos}</td><td>{reais(v.brutoCentavos)}</td><td>{reais(v.taxasCentavos)}</td></tr>)}</tbody></table>
          </section>
        </>
      )}
      {!r && <p className="texto-suave">Escolha o período e gere o relatório. Os valores vêm dos pedidos registrados — nenhum dado é estimado.</p>}
    </>
  );
}
