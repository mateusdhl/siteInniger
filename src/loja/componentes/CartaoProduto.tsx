import { Link } from "react-router-dom";
import type { EntradaIndice } from "../../lib/catalogo";
import Preco from "./Preco";
import BotaoFavorito from "./BotaoFavorito";

export default function CartaoProduto({ produto, prioridade = false }: { produto: EntradaIndice; prioridade?: boolean }) {
  return (
    <article className="cartao-produto">
      <Link to={`/produto/${produto.s}`} aria-label={produto.n}>
        <div className="cartao-produto-imagem">
          {produto.i
            ? <img src={produto.i} alt="" loading={prioridade ? "eager" : "lazy"} decoding="async" width={400} height={500} />
            : <div className="esqueleto" style={{ width: "100%", height: "100%" }} />}
          <div className="selos">
            {!produto.d && <span className="selo selo-esgotado">Esgotado</span>}
            {produto.po && produto.d && <span className="selo selo-promo">Oferta</span>}
            {produto.nv && <span className="selo">Novidade</span>}
          </div>
        </div>
      </Link>
      <BotaoFavorito produtoId={produto.id} />
      {produto.m && <span className="marca">{produto.m}</span>}
      <h3><Link to={`/produto/${produto.s}`}>{produto.n}</Link></h3>
      <Preco centavos={produto.p} originalCentavos={produto.po} />
    </article>
  );
}
