import { createContext, useContext } from "react";
import type { EntradaIndice, Vitrine } from "../../lib/catalogo";

export interface LojaValor {
  vitrine: Vitrine | null;
  indice: EntradaIndice[];
  carregando: boolean;
  erro: string | null;
  recarregar(): Promise<void>;
}

export interface ItemCarrinho {
  produtoId: string;
  variacaoId: string | null;
  quantidade: number;
  /** Apenas para exibição imediata; valores oficiais vêm do backend (cotar). */
  nome: string;
  variacaoNome: string | null;
  imagem: string | null;
  slug: string;
  precoCentavos: number;
}

export interface CarrinhoValor {
  itens: ItemCarrinho[];
  quantidadeTotal: number;
  adicionar(item: ItemCarrinho): void;
  alterarQuantidade(produtoId: string, variacaoId: string | null, quantidade: number): void;
  remover(produtoId: string, variacaoId: string | null): void;
  limpar(): void;
  aberto: boolean;
  setAberto(v: boolean): void;
}

export type TipoAviso = "sucesso" | "erro" | "info";
export interface AvisosValor { avisar(mensagem: string, tipo?: TipoAviso): void }

export const LojaContexto = createContext<LojaValor | null>(null);
export const CarrinhoContexto = createContext<CarrinhoValor | null>(null);
export const AvisosContexto = createContext<AvisosValor | null>(null);

function useObrigatorio<T>(ctx: React.Context<T | null>, nome: string): T {
  const valor = useContext(ctx);
  if (!valor) throw new Error(`${nome} precisa estar dentro do provedor correspondente.`);
  return valor;
}

export const useLoja = () => useObrigatorio(LojaContexto, "useLoja");
export const useCarrinho = () => useObrigatorio(CarrinhoContexto, "useCarrinho");
export const useAvisos = () => useObrigatorio(AvisosContexto, "useAvisos");
