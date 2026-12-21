import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCarrinho } from "../contexto/contextos";
import { useCotacao } from "../cotacao";
import { mascaraCep, reais, somenteDigitos } from "../../lib/formato";
import { useSeo } from "../../lib/seo";

export default function Carrinho() {
  const { itens, alterarQuantidade, remover, adicionar } = useCarrinho();
  const [cep, setCep] = useState(() => sessionStorage.getItem("inniger:cep") ?? "");
  const [cupomDigitado, setCupomDigitado] = useState(() => sessionStorage.getItem("inniger:cupom") ?? "");
  const [cupom, setCupom] = useState<string | null>(() => sessionStorage.getItem("inniger:cupom"));
  const cepValido = somenteDigitos(cep).length === 8 ? somenteDigitos(cep) : null;
  const { cotacao, carregando, erro } = useCotacao(itens, cepValido, cupom);
  useSeo({ titulo: "Carrinho", semIndice: true });

  useEffect(() => { if (cepValido) sessionStorage.setItem("inniger:cep", cepValido); }, [cepValido]);
  useEffect(() => { if (cupom) sessionStorage.setItem("inniger:cupom", cupom); else sessionStorage.removeItem("inniger:cupom"); }, [cupom]);

  // Atualiza preços exibidos com os valores oficiais do backend.
  useEffect(() => {
    if (!cotacao) return;
    for (const l of cotacao.linhas) {
      const item = itens.find((i) => i.produtoId === l.produtoId && i.variacaoId === l.variacaoId);
      if (item && item.precoCentavos !== l.precoUnitarioCentavos) adicionar({ ...item, quantidade: 0, precoCentavos: l.precoUnitarioCentavos });
    }
  }, [cotacao]); // eslint-disable-line react-hooks/exhaustive-deps

  if (itens.length === 0) {
    return <div className="container-site vazio"><h1>Seu carrinho está vazio</h1><p>Explore a loja e encontre algo especial.</p><Link to="/produtos" className="btn btn-primario">Ver produtos</Link></div>;
  }

  const menorFrete = cotacao?.opcoesFrete?.length ? Math.min(...cotacao.opcoesFrete.map((o) => o.valorCentavos)) : null;
  const subtotal = cotacao?.subtotalCentavos ?? itens.reduce((s, i) => s + i.precoCentavos * i.quantidade, 0);
  const desconto = cotacao?.descontoCentavos ?? 0;
  const abaixoMinimo = cotacao ? subtotal < cotacao.pedidoMinimoCentavos : false;

  return (
    <div className="container-site pagina">
      <h1>Carrinho</h1>
      <div className="layout-compra">
        <section aria-label="Itens">
          {erro && <div className="alerta alerta-erro">{erro}</div>}
          {cotacao?.problemas.map((p) => <div key={`${p.produtoId}-${p.variacaoId}`} className="alerta alerta-aviso">{p.mensagem}</div>)}
          {itens.map((i) => {
            const problema = cotacao?.problemas.find((p) => p.produtoId === i.produtoId && p.variacaoId === i.variacaoId);
            return (
              <div key={`${i.produtoId}-${i.variacaoId}`} className="item-carrinho">
                {i.imagem ? <img src={i.imagem} alt="" loading="lazy" /> : <div className="esqueleto" style={{ width: 80, height: 100 }} />}
                <div>
                  <h3><Link to={`/produto/${i.slug}`}>{i.nome}</Link></h3>
                  {i.variacaoNome && <div className="texto-pequeno texto-suave">{i.variacaoNome}</div>}
                  <div className="texto-pequeno">{reais(i.precoCentavos)} cada</div>
                  <div className="quantidade" style={{ height: 36, marginTop: 8 }}>
                    <button aria-label="Diminuir" disabled={i.quantidade <= 1} onClick={() => alterarQuantidade(i.produtoId, i.variacaoId, i.quantidade - 1)}><Minus size={14} /></button>
                    <span style={{ minWidth: 30, textAlign: "center" }} aria-live="polite">{i.quantidade}</span>
                    <button aria-label="Aumentar" onClick={() => alterarQuantidade(i.produtoId, i.variacaoId, i.quantidade + 1)}><Plus size={14} /></button>
                  </div>
                  {problema?.tipo === "estoque_insuficiente" && problema.disponivel ? <button className="btn-link texto-pequeno" onClick={() => alterarQuantidade(i.produtoId, i.variacaoId, problema.disponivel!)}>Ajustar para {problema.disponivel}</button> : null}
                </div>
                <div style={{ textAlign: "right" }}>
                  <strong>{reais(i.precoCentavos * i.quantidade)}</strong><br />
                  <button className="btn-icone" aria-label={`Remover ${i.nome}`} onClick={() => remover(i.produtoId, i.variacaoId)}><Trash2 size={16} /></button>
                </div>
              </div>
            );
          })}
          <Link to="/produtos" className="btn-link" style={{ display: "inline-block", marginTop: 16 }}>Continuar comprando</Link>
        </section>
        <aside className="resumo" aria-label="Resumo">
          <div className="campo">
            <label htmlFor="cep-carrinho">CEP para entrega</label>
            <input id="cep-carrinho" inputMode="numeric" value={cep} placeholder="00000-000" onChange={(e) => setCep(mascaraCep(e.target.value))} />
            {cotacao?.erroFrete && <span className="erro-campo">{cotacao.erroFrete}</span>}
          </div>
          <form className="campo" onSubmit={(e) => { e.preventDefault(); setCupom(cupomDigitado.trim().toUpperCase() || null); }}>
            <label htmlFor="cupom">Cupom de desconto</label>
            <div style={{ display: "flex", gap: 6 }}>
              <input id="cupom" value={cupomDigitado} onChange={(e) => setCupomDigitado(e.target.value.toUpperCase())} maxLength={30} />
              <button className="btn btn-secundario btn-pequeno">Aplicar</button>
            </div>
            {cotacao?.cupom && (cotacao.cupom.valido
              ? <span className="texto-ok texto-pequeno">Cupom {cotacao.cupom.codigo} aplicado. <button type="button" className="btn-link" onClick={() => { setCupom(null); setCupomDigitado(""); }}>Remover</button></span>
              : <span className="erro-campo">{cotacao.cupom.mensagem}</span>)}
          </form>
          <dl>
            <dt>Subtotal</dt><dd>{reais(subtotal)}</dd>
            {desconto > 0 && <><dt>Desconto</dt><dd className="texto-ok">− {reais(desconto)}</dd></>}
            <dt>Frete</dt><dd>{menorFrete === null ? "Informe o CEP" : menorFrete === 0 ? "Grátis" : `a partir de ${reais(menorFrete)}`}</dd>
            <dt className="total">Total estimado</dt><dd className="total">{reais(subtotal - desconto + (menorFrete ?? 0))}</dd>
          </dl>
          {abaixoMinimo && <div className="alerta alerta-aviso">Pedido mínimo: {reais(cotacao!.pedidoMinimoCentavos)}.</div>}
          <Link to="/checkout" className={`btn btn-primario btn-bloco${(cotacao?.problemas.length || abaixoMinimo) ? " desativado" : ""}`} aria-disabled={Boolean(cotacao?.problemas.length || abaixoMinimo)} onClick={(e) => { if (cotacao?.problemas.length || abaixoMinimo) e.preventDefault(); }}>
            {carregando ? "Atualizando…" : "Finalizar compra"}
          </Link>
          <p className="texto-pequeno texto-suave" style={{ marginTop: 10 }}>Valores confirmados no fechamento do pedido.</p>
        </aside>
      </div>
    </div>
  );
}
