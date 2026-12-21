import { Link } from "react-router-dom";
import { Mail, MessageCircle } from "lucide-react";
import { useLoja } from "../contexto/contextos";
import { useAuth } from "../../hooks/useAuth";
import { useSeo } from "../../lib/seo";

export default function Atendimento() {
  const { vitrine } = useLoja();
  const { autenticado } = useAuth();
  const loja = vitrine?.loja;
  useSeo({ titulo: "Atendimento", descricao: "Fale com a Inniger: dúvidas sobre pedidos, trocas e produtos." });
  return (
    <div className="pagina-estreita">
      <h1>Atendimento</h1>
      <p className="texto-suave">Respondemos com discrição, em dias úteis. Para assuntos de um pedido, tenha o código em mãos.</p>
      <div className="cartoes" style={{ marginTop: 20 }}>
        <div className="cartao">
          <h2 style={{ fontSize: 18 }}>Pela sua conta</h2>
          <p className="texto-pequeno texto-suave">Abra um chamado vinculado ao pedido e acompanhe as respostas.</p>
          <Link className="btn btn-primario" to={autenticado ? "/minha-conta/atendimento" : "/login"} state={{ voltar: "/minha-conta/atendimento" }}>{autenticado ? "Abrir chamado" : "Entrar para abrir chamado"}</Link>
        </div>
        {loja?.whatsapp && (
          <div className="cartao">
            <h2 style={{ fontSize: 18 }}><MessageCircle size={18} /> WhatsApp</h2>
            <a className="btn btn-secundario" href={`https://wa.me/${loja.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">Conversar</a>
          </div>
        )}
        {loja?.emailAtendimento && (
          <div className="cartao">
            <h2 style={{ fontSize: 18 }}><Mail size={18} /> E-mail</h2>
            <a className="btn-link" href={`mailto:${loja.emailAtendimento}`}>{loja.emailAtendimento}</a>
          </div>
        )}
      </div>
      <h2 style={{ marginTop: 32 }}>Perguntas frequentes</h2>
      <details className="abas-produto"><summary>A embalagem é discreta?</summary><p>Sim. Os pedidos são enviados em caixa ou envelope neutro, sem logotipo da loja e sem descrição do conteúdo na parte externa.</p></details>
      <details className="abas-produto"><summary>Como aparece a cobrança?</summary><p>No cartão (via Mercado Pago), a fatura mostra um nome curto e neutro. No Pix, aparece o nome do recebedor cadastrado pela loja.</p></details>
      <details className="abas-produto"><summary>Posso devolver um produto?</summary><p>Consulte a <Link className="btn-link" to="/trocas-e-devolucoes">política de trocas e devoluções</Link>.</p></details>
      <details className="abas-produto"><summary>Como acompanho meu pedido?</summary><p>Na sua conta, em “Meus pedidos”, ou em <Link className="btn-link" to="/acompanhar-pedido">Acompanhar pedido</Link> com o código e o e-mail.</p></details>
    </div>
  );
}
