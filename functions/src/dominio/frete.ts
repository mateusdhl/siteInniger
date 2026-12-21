import type { FaixaFrete, OpcaoFrete, RegrasFrete } from "../types/loja";

/* =========================================================
   FRETE POR TABELA (sem custo de API)
   Regras configuradas no painel: faixas por UF/CEP e peso,
   frete grátis acima de um valor e retirada.
========================================================= */

export const REGRAS_FRETE_PADRAO: RegrasFrete = {
  freteGratisAcimaCentavos: null,
  freteGratisUfs: [],
  diasManuseio: 1,
  faixas: [],
  retirada: { ativo: false, descricao: "", prazoDias: 1 },
};

export function cepNaFaixa(cep: string, faixa: Pick<FaixaFrete, "cepInicio" | "cepFim">): boolean {
  if (!faixa.cepInicio || !faixa.cepFim) return true;
  const valor = Number(cep);
  return valor >= Number(faixa.cepInicio) && valor <= Number(faixa.cepFim);
}

export function valorPorPeso(faixa: FaixaFrete, pesoGramas: number): number {
  const excedente = Math.max(0, pesoGramas - faixa.pesoBaseGramas);
  const kgAdicionais = Math.ceil(excedente / 1000);
  return faixa.valorCentavos + kgAdicionais * faixa.valorKgAdicionalCentavos;
}

export function cotarPorTabela(
  regras: RegrasFrete,
  destino: { cep: string; uf: string },
  pesoGramas: number,
): OpcaoFrete[] {
  const opcoes: OpcaoFrete[] = [];
  for (const faixa of regras.faixas) {
    if (!faixa.ativo) continue;
    if (faixa.ufs.length > 0 && !faixa.ufs.includes(destino.uf)) continue;
    if (!cepNaFaixa(destino.cep, faixa)) continue;
    const valor = valorPorPeso(faixa, pesoGramas);
    opcoes.push({
      id: `tabela:${faixa.id}`,
      provedor: "tabela",
      nome: faixa.nome,
      transportadora: faixa.transportadora,
      valorCentavos: valor,
      valorOriginalCentavos: valor,
      prazoMinDias: faixa.prazoMinDias + regras.diasManuseio,
      prazoMaxDias: faixa.prazoMaxDias + regras.diasManuseio,
      servicoExterno: null,
    });
  }
  if (regras.retirada.ativo) {
    opcoes.push({
      id: "retirada",
      provedor: "retirada",
      nome: "Retirada combinada",
      transportadora: regras.retirada.descricao || "Retirada",
      valorCentavos: 0,
      valorOriginalCentavos: 0,
      prazoMinDias: regras.retirada.prazoDias,
      prazoMaxDias: regras.retirada.prazoDias,
      servicoExterno: null,
    });
  }
  return opcoes;
}

/** Aplica frete grátis (regra da loja ou cupom) à opção mais barata elegível. */
export function aplicarFreteGratis(
  opcoes: OpcaoFrete[],
  regras: RegrasFrete,
  subtotalCentavos: number,
  uf: string,
  cupomFreteGratis: boolean,
): OpcaoFrete[] {
  const porValor = regras.freteGratisAcimaCentavos !== null && subtotalCentavos >= regras.freteGratisAcimaCentavos &&
    (regras.freteGratisUfs.length === 0 || regras.freteGratisUfs.includes(uf));
  if (!porValor && !cupomFreteGratis) return opcoes;
  const pagas = opcoes.filter((o) => o.provedor !== "retirada");
  if (pagas.length === 0) return opcoes;
  const maisBarata = pagas.reduce((a, b) => (b.valorCentavos < a.valorCentavos ? b : a));
  return opcoes.map((o) => (o.id === maisBarata.id ? { ...o, valorCentavos: 0 } : o));
}

export function ordenarOpcoes(opcoes: OpcaoFrete[]): OpcaoFrete[] {
  return [...opcoes].sort((a, b) => a.valorCentavos - b.valorCentavos || a.prazoMaxDias - b.prazoMaxDias);
}
