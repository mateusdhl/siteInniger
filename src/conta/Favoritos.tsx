import { Link } from "react-router-dom";
import { useFavoritos } from "../loja/favoritos";
import { useLoja } from "../loja/contexto/contextos";
import CartaoProduto from "../loja/componentes/CartaoProduto";

export default function Favoritos() {
  const { favoritos } = useFavoritos();
  const { indice } = useLoja();
  const lista = indice.filter((e) => favoritos.has(e.id));
  return (
    <>
      <h2>Favoritos</h2>
      {lista.length === 0
        ? <p className="texto-suave">Você ainda não salvou produtos. Toque no coração de um produto para guardá-lo aqui. <Link className="btn-link" to="/produtos">Ver produtos</Link></p>
        : <div className="grade-produtos">{lista.map((p) => <CartaoProduto key={p.id} produto={p} />)}</div>}
    </>
  );
}
