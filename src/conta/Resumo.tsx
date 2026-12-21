import { Link } from "react-router-dom";
import { usePedidosCliente } from "./dados";
import { formatarData, reais, ROTULOS_STATUS_PEDIDO } from "../lib/formato";
import { classeStatus } from "../loja/paginas/Pedido";
import { useAuth } from "../hooks/useAuth";

export default function Resumo() {
  const { pedidos } = usePedidosCliente(3);
  const { cliente } = useAuth();
  return (
    <>
      {cliente && !cliente.emailVerificado && <div className="alerta alerta-aviso">Confirme seu e-mail para receber as atualizações dos pedidos. <Link className="btn-link" to="/verificar-email">Reenviar confirmação</Link></div>}
      <div className="cartoes">
        <Link to="/minha-conta/pedidos" className="cartao"><strong>Pedidos</strong><p className="texto-pequeno texto-suave">Acompanhe, pague ou cancele.</p></Link>
        <Link to="/minha-conta/enderecos" className="cartao"><strong>Endereços</strong><p className="texto-pequeno texto-suave">Agilize suas próximas compras.</p></Link>
        <Link to="/minha-conta/favoritos" className="cartao"><strong>Favoritos</strong><p className="texto-pequeno texto-suave">Produtos que você salvou.</p></Link>
        <Link to="/minha-conta/privacidade" className="cartao"><strong>Privacidade</strong><p className="texto-pequeno texto-suave">Baixe ou exclua seus dados.</p></Link>
      </div>
      <h2 style={{ marginTop: 28, fontSize: 20 }}>Pedidos recentes</h2>
      {pedidos === null ? <p className="texto-suave">Carregando…</p> : pedidos.length === 0 ? <p className="texto-suave">Você ainda não fez pedidos. <Link className="btn-link" to="/produtos">Explorar a loja</Link></p> : (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {pedidos.map((p) => (
            <li key={p.id} className="cartao" style={{ marginBottom: 8, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <Link to={`/minha-conta/pedidos/${p.id}`}><strong>{p.codigo}</strong> · {formatarData(p.criadoEm as never)}</Link>
              <span><span className={classeStatus(p.status)}>{ROTULOS_STATUS_PEDIDO[p.status]}</span> {reais(p.valores.totalCentavos)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
