import { Link } from "react-router-dom";
import { limit, orderBy, where } from "firebase/firestore";
import { formatarDataHora } from "../lib/formato";
import { Titulo, useColecao } from "./comum";

interface Produto { nome: string; sku: string; estoque: { fisico: number; reservado: number; minimo: number }; variacoes: { nome: string; ativo: boolean; estoque: { fisico: number; reservado: number; minimo: number } }[] }
interface Movimentacao { produtoId: string; variacaoId: string | null; tipo: string; deltaFisico: number; deltaReservado: number; saldoFisicoApos?: number; motivo: string; pedidoId: string | null; responsavel: string; criadoEm: unknown }
const TIPOS: Record<string, string> = { entrada: "Entrada", saida: "Saída", ajuste: "Ajuste", reserva: "Reserva", liberacao: "Liberação", venda: "Baixa (venda)", venda_sem_reserva: "Baixa (venda)", devolucao: "Devolução" };

export default function Estoque() {
  const { itens: alertas } = useColecao<Produto>("produtos", [where("alertaEstoque", "==", true), limit(100)]);
  const { itens: movs, recarregar } = useColecao<Movimentacao>("movimentacoesEstoque", [orderBy("criadoEm", "desc"), limit(100)]);
  return (
    <>
      <Titulo titulo="Estoque"><button className="btn btn-secundario btn-pequeno" onClick={recarregar}>Atualizar</button></Titulo>
      <section className="bloco">
        <h2>Alertas de estoque baixo</h2>
        {!alertas ? <p className="texto-suave">Carregando…</p> : alertas.length === 0 ? <p className="texto-suave">Nenhum produto abaixo do mínimo.</p> : (
          <table className="tabela"><thead><tr><th>Produto</th><th>Disponível</th><th>Mínimo</th></tr></thead>
            <tbody>{alertas.map((p) => <tr key={p.id}><td><Link className="btn-link" to={`/admin/produtos/${p.id}`}>{p.nome}</Link> <span className="texto-pequeno texto-suave">{p.sku}</span>{p.variacoes.filter((v) => v.ativo && v.estoque.fisico - v.estoque.reservado <= v.estoque.minimo).map((v) => <div key={v.nome} className="texto-pequeno">↳ {v.nome}: {v.estoque.fisico - v.estoque.reservado}</div>)}</td><td>{p.estoque.fisico - p.estoque.reservado}</td><td>{p.estoque.minimo}</td></tr>)}</tbody>
          </table>
        )}
      </section>
      <section className="bloco">
        <h2>Movimentações recentes</h2>
        <p className="texto-pequeno texto-suave">Entradas, saídas e ajustes são lançados na página de cada produto (aba “Estoque e envio”). Reservas e baixas são automáticas pelos pedidos.</p>
        {!movs ? <p className="texto-suave">Carregando…</p> : (
          <div className="tabela-rolagem"><table className="tabela"><thead><tr><th>Data</th><th>Tipo</th><th>Produto</th><th>Físico</th><th>Reservado</th><th>Motivo</th></tr></thead>
            <tbody>{movs.map((m) => <tr key={m.id}><td className="texto-pequeno">{formatarDataHora(m.criadoEm as never)}</td><td>{TIPOS[m.tipo] ?? m.tipo}</td><td><Link className="btn-link" to={`/admin/produtos/${m.produtoId}`}>ver</Link>{m.pedidoId && <> · <Link className="btn-link" to={`/admin/pedidos/${m.pedidoId}`}>{m.pedidoId}</Link></>}</td><td>{m.deltaFisico > 0 ? "+" : ""}{m.deltaFisico}</td><td>{m.deltaReservado > 0 ? "+" : ""}{m.deltaReservado}</td><td className="texto-pequeno">{m.motivo}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
