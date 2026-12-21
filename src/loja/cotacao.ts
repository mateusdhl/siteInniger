import { useEffect, useRef, useState } from "react";
import { chamar, mensagemErro } from "../lib/api";
import type { ItemCarrinho } from "./contexto/contextos";

/* Cotação oficial do carrinho (preços, estoque, cupom e frete calculados no backend). */

export interface LinhaCotada {
  produtoId: string; variacaoId: string | null; sku: string; nome: string; variacaoNome: string | null; imagem: string | null;
  slug: string; quantidade: number; precoUnitarioCentavos: number; totalCentavos: number;
}
export interface ProblemaCarrinho { produtoId: string; variacaoId: string | null; tipo: string; mensagem: string; disponivel?: number }
export interface OpcaoFrete { id: string; provedor: string; nome: string; transportadora: string; valorCentavos: number; valorOriginalCentavos: number; prazoMinDias: number; prazoMaxDias: number }
export interface FormaPagamento { provedor: string; nome: string; metodos: string[]; confirmacaoAutomatica: boolean }
export interface Cotacao {
  linhas: LinhaCotada[]; problemas: ProblemaCarrinho[]; subtotalCentavos: number; descontoCentavos: number;
  cupom: { valido: boolean; codigo?: string; descontoCentavos: number; freteGratis: boolean; mensagem?: string; motivo?: string } | null;
  opcoesFrete: OpcaoFrete[] | null; erroFrete: string | null; pedidoMinimoCentavos: number; formasPagamento: FormaPagamento[];
}

export function useCotacao(itens: ItemCarrinho[], cep: string | null, cupom: string | null) {
  const [cotacao, setCotacao] = useState<Cotacao | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const seq = useRef(0);
  const chave = JSON.stringify([itens.map((i) => [i.produtoId, i.variacaoId, i.quantidade]), cep, cupom]);

  useEffect(() => {
    const atual = ++seq.current;
    if (itens.length === 0) { setCotacao(null); setErro(null); return; }
    setCarregando(true);
    const t = setTimeout(() => {
      chamar<Cotacao>("lojaApi", "cotar", {
        itens: itens.map((i) => ({ produtoId: i.produtoId, variacaoId: i.variacaoId, quantidade: i.quantidade })),
        ...(cep ? { cep } : {}),
        ...(cupom ? { cupom } : {}),
      }).then((r) => { if (atual === seq.current) { setCotacao(r); setErro(null); } })
        .catch((e) => { if (atual === seq.current) setErro(mensagemErro(e)); })
        .finally(() => { if (atual === seq.current) setCarregando(false); });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  return { cotacao, carregando, erro };
}
