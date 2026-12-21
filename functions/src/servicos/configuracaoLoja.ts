import { adminDb } from "../config/firebaseAdmin";
import { REGRAS_FRETE_PADRAO } from "../dominio/frete";
import type { RegrasFrete } from "../types/loja";

/* =========================================================
   CONFIGURAÇÕES OPERACIONAIS DA LOJA
   Documento `configuracoes/loja`, editado no painel.
   Cache em memória de 60 s para economizar leituras.
========================================================= */

export interface ConfiguracaoLoja {
  frete: RegrasFrete;
  mostrarItensNosEmails: boolean;
  estoqueBaixoPadrao: number;
  pedidoMinimoCentavos: number;
  permitirCompraVisitante: boolean;
  loja: {
    nome: string;
    emailAtendimento: string;
    whatsapp: string | null;
    cnpj: string | null;
    razaoSocial: string | null;
    endereco: string | null;
    instagram: string | null;
    textoAvisoTopo: string | null;
  };
}

export const CONFIGURACAO_PADRAO: ConfiguracaoLoja = {
  frete: REGRAS_FRETE_PADRAO,
  mostrarItensNosEmails: false,
  estoqueBaixoPadrao: 3,
  pedidoMinimoCentavos: 0,
  permitirCompraVisitante: true,
  loja: {
    nome: "Inniger",
    emailAtendimento: "contato@innigersexshop.com.br",
    whatsapp: null,
    cnpj: null,
    razaoSocial: null,
    endereco: null,
    instagram: null,
    textoAvisoTopo: "Embalagem 100% discreta em todos os pedidos",
  },
};

let cache: { expira: number; valor: ConfiguracaoLoja } | null = null;

export function mesclarConfiguracao(dados: Partial<ConfiguracaoLoja> | undefined): ConfiguracaoLoja {
  return {
    ...CONFIGURACAO_PADRAO,
    ...dados,
    frete: { ...CONFIGURACAO_PADRAO.frete, ...(dados?.frete ?? {}) },
    loja: { ...CONFIGURACAO_PADRAO.loja, ...(dados?.loja ?? {}) },
  };
}

export async function obterConfiguracaoLoja(forcar = false): Promise<ConfiguracaoLoja> {
  if (!forcar && cache && cache.expira > Date.now()) return cache.valor;
  const doc = await adminDb.collection("configuracoes").doc("loja").get();
  const valor = mesclarConfiguracao(doc.data() as Partial<ConfiguracaoLoja> | undefined);
  cache = { expira: Date.now() + 60_000, valor };
  return valor;
}

export function invalidarCacheConfiguracao(): void {
  cache = null;
}
