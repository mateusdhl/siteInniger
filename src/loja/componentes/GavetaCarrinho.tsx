import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { useCarrinho, useLoja } from "../contexto/contextos";
import { reais } from "../../lib/formato";

export default function GavetaCarrinho() {
  const { itens, aberto, setAberto, alterarQuantidade, remover } = useCarrinho();
  const { vitrine } = useLoja();
  const local = useLocation();
  useEffect(() => { setAberto(false); }, [local.pathname, setAberto]);
  useEffect(() => {
    if (!aberto) return;
    const fechar = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto, setAberto]);
  if (!aberto) return null;

  const subtotal = itens.reduce((s, i) => s + i.precoCentavos * i.quantidade, 0);
  const gratis = vitrine?.frete.freteGratisAcimaCentavos ?? null;

  return (
    <>
      <div className="gaveta-fundo" onClick={() => setAberto(false)} />
      <aside className="gaveta gaveta-direita" role="dialog" aria-modal="true" aria-label="Carrinho">
        <div className="gaveta-topo">
          <strong>Seu carrinho</strong>
          <button className="btn-icone" aria-label="Fechar carrinho" onClick={() => setAberto(false)}><X size={22} /></button>
        </div>
        <div className="gaveta-corpo">
          {itens.length === 0 ? <p className="texto-suave">Seu carrinho está vazio.</p> : itens.map((i) => (
            <div key={`${i.produtoId}-${i.variacaoId}`} className="item-carrinho">
              {i.imagem ? <img src={i.imagem} alt="" loading="lazy" /> : <div className="esqueleto" style={{ width: 80, height: 100 }} />}
              <div>
                <h3><Link to={`/produto/${i.slug}`}>{i.nome}</Link></h3>
                {i.variacaoNome && <div className="texto-pequeno texto-suave">{i.variacaoNome}</div>}
                <div className="quantidade" style={{ height: 34, marginTop: 8 }}>
                  <button aria-label="Diminuir" onClick={() => alterarQuantidade(i.produtoId, i.variacaoId, i.quantidade - 1)} disabled={i.quantidade <= 1}><Minus size={14} /></button>
                  <span style={{ minWidth: 28, textAlign: "center" }}>{i.quantidade}</span>
                  <button aria-label="Aumentar" onClick={() => alterarQuantidade(i.produtoId, i.variacaoId, i.quantidade + 1)}><Plus size={14} /></button>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <strong>{reais(i.precoCentavos * i.quantidade)}</strong><br />
                <button className="btn-icone" aria-label={`Remover ${i.nome}`} onClick={() => remover(i.produtoId, i.variacaoId)}><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
        </div>
        {itens.length > 0 && (
          <div className="gaveta-rodape">
            {gratis != null && (subtotal >= gratis
              ? <span className="texto-ok texto-pequeno">Você ganhou frete grátis nas regiões participantes.</span>
              : <span className="texto-pequeno texto-suave">Faltam {reais(gratis - subtotal)} para frete grátis.</span>)}
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal estimado</span><strong>{reais(subtotal)}</strong></div>
            <Link to="/carrinho" className="btn btn-secundario">Ver carrinho</Link>
            <Link to="/checkout" className="btn btn-primario">Finalizar compra</Link>
          </div>
        )}
      </aside>
    </>
  );
}
