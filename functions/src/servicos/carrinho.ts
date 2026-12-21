import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { adminDb } from "../config/firebaseAdmin";
import { obterConfiguracao } from "../config/ambiente";
import { aplicarCupom, estoqueDisponivel, MENSAGENS_CUPOM, precoEfetivo } from "../dominio/precos";
import { aplicarFreteGratis, cotarPorTabela, ordenarOpcoes } from "../dominio/frete";
import { cotarMelhorEnvio } from "../integracoes/frete/melhorEnvio";
import type { Cupom, ItemPedido, OpcaoFrete, ProdutoLoja, VariacaoLoja } from "../types/loja";
import type { ConfiguracaoLoja } from "./configuracaoLoja";

/* =========================================================
   CÁLCULO DO CARRINHO (fonte única da verdade)

   Usado na cotação exibida ao cliente e, dentro de uma
   transação, na criação do pedido. Preços, estoque,
   descontos e frete vêm sempre do banco de dados: nada
   enviado pelo navegador é considerado, exceto IDs e
   quantidades.
========================================================= */

export interface ItemSolicitado {
  produtoId: string;
  variacaoId: string | null;
  quantidade: number;
}

export interface ProblemaItem {
  produtoId: string;
  variacaoId: string | null;
  tipo: "indisponivel" | "estoque_insuficiente" | "variacao_obrigatoria" | "removido";
  disponivel: number;
  mensagem: string;
}

export interface LinhaCalculada extends ItemPedido {
  slug: string;
  categoriaIds: string[];
  precoOriginalCentavos: number | null;
  disponivel: number;
  dimensoes: ProdutoLoja["dimensoes"];
}

export interface ResultadoCarrinho {
  linhas: LinhaCalculada[];
  problemas: ProblemaItem[];
  subtotalCentavos: number;
  pesoTotalGramas: number;
}

/** Junta itens repetidos (mesmo produto/variação). */
export function consolidarItens(itens: ItemSolicitado[]): ItemSolicitado[] {
  const mapa = new Map<string, ItemSolicitado>();
  for (const item of itens) {
    const chave = `${item.produtoId}|${item.variacaoId ?? ""}`;
    const atual = mapa.get(chave);
    mapa.set(chave, atual ? { ...atual, quantidade: atual.quantidade + item.quantidade } : { ...item });
  }
  return [...mapa.values()];
}

export function calcularLinhas(
  produtos: Map<string, ProdutoLoja | null>,
  itens: ItemSolicitado[],
  agora = Date.now(),
): ResultadoCarrinho {
  const linhas: LinhaCalculada[] = [];
  const problemas: ProblemaItem[] = [];
  for (const item of consolidarItens(itens)) {
    const produto = produtos.get(item.produtoId) ?? null;
    if (!produto || produto.status !== "publicado") {
      problemas.push({ ...item, tipo: "removido", disponivel: 0, mensagem: "Produto indisponível no momento." });
      continue;
    }
    const variacoesAtivas = produto.variacoes.filter((v) => v.ativo);
    let variacao: VariacaoLoja | null = null;
    if (variacoesAtivas.length > 0) {
      variacao = variacoesAtivas.find((v) => v.id === item.variacaoId) ?? null;
      if (!variacao) {
        problemas.push({ ...item, tipo: "variacao_obrigatoria", disponivel: 0, mensagem: `Escolha uma opção de ${produto.nome}.` });
        continue;
      }
    }
    const estoque = variacao ? variacao.estoque : produto.estoque;
    const disponivel = estoqueDisponivel(estoque);
    if (disponivel <= 0) {
      problemas.push({ ...item, tipo: "indisponivel", disponivel: 0, mensagem: `${produto.nome} esgotou.` });
      continue;
    }
    let quantidade = item.quantidade;
    if (quantidade > disponivel) {
      problemas.push({ ...item, tipo: "estoque_insuficiente", disponivel, mensagem: `Só temos ${disponivel} unidade(s) de ${produto.nome}.` });
      quantidade = disponivel;
    }
    const preco = precoEfetivo(produto, variacao, agora);
    const peso = variacao?.pesoGramas ?? produto.dimensoes.pesoGramas;
    linhas.push({
      produtoId: item.produtoId,
      variacaoId: variacao?.id ?? null,
      sku: variacao?.sku ?? produto.sku,
      nome: produto.nome,
      slug: produto.slug,
      variacaoNome: variacao?.nome ?? null,
      imagem: produto.imagens[0]?.url ?? null,
      quantidade,
      precoUnitarioCentavos: preco.precoCentavos,
      precoOriginalCentavos: preco.precoOriginalCentavos,
      totalCentavos: preco.precoCentavos * quantidade,
      pesoGramas: peso,
      categoriaIds: produto.categoriaIds,
      disponivel,
      dimensoes: produto.dimensoes,
    });
  }
  return {
    linhas,
    problemas,
    subtotalCentavos: linhas.reduce((s, l) => s + l.totalCentavos, 0),
    pesoTotalGramas: linhas.reduce((s, l) => s + l.pesoGramas * l.quantidade, 0),
  };
}

export async function lerProdutos(ids: string[], transacao?: Transaction): Promise<Map<string, ProdutoLoja | null>> {
  const unicos = [...new Set(ids)];
  const refs = unicos.map((id) => adminDb.collection("produtos").doc(id));
  const docs: DocumentSnapshot[] = refs.length === 0 ? [] :
    transacao ? await transacao.getAll(...refs) : await adminDb.getAll(...refs);
  return new Map(docs.map((d) => [d.id, d.exists ? (d.data() as ProdutoLoja) : null]));
}

export interface ResultadoCupomCarrinho {
  codigo: string;
  valido: boolean;
  mensagem: string | null;
  descontoCentavos: number;
  freteGratis: boolean;
}

export async function avaliarCupom(
  codigo: string | null,
  linhas: LinhaCalculada[],
  uid: string | null,
  transacao?: Transaction,
): Promise<{ resultado: ResultadoCupomCarrinho | null; cupom: Cupom | null }> {
  if (!codigo) return { resultado: null, cupom: null };
  const codigoNormalizado = codigo.trim().toUpperCase();
  const ref = adminDb.collection("cupons").doc(codigoNormalizado);
  const doc = transacao ? await transacao.get(ref) : await ref.get();
  const cupom = doc.exists ? (doc.data() as Cupom) : null;
  let usosCliente = 0;
  if (cupom && uid && cupom.limitePorCliente !== null) {
    const usoRef = ref.collection("usos").doc(uid);
    const uso = transacao ? await transacao.get(usoRef) : await usoRef.get();
    usosCliente = (uso.data()?.quantidade as number | undefined) ?? 0;
  }
  const r = aplicarCupom(cupom, linhas, usosCliente);
  return {
    cupom,
    resultado: {
      codigo: codigoNormalizado,
      valido: r.valido,
      mensagem: r.motivo ? MENSAGENS_CUPOM[r.motivo] : null,
      descontoCentavos: r.descontoCentavos,
      freteGratis: r.freteGratis,
    },
  };
}

export async function cotarFrete(
  configuracaoLoja: ConfiguracaoLoja,
  destino: { cep: string; uf: string },
  resultado: ResultadoCarrinho,
  freteGratisCupom: boolean,
): Promise<OpcaoFrete[]> {
  if (resultado.linhas.length === 0) return [];
  const config = obterConfiguracao();
  const regras = configuracaoLoja.frete;
  let opcoes: OpcaoFrete[] = [];
  if (config.frete.provedores.includes("tabela")) {
    opcoes = opcoes.concat(cotarPorTabela(regras, destino, resultado.pesoTotalGramas));
  }
  if (config.frete.provedores.includes("melhorenvio")) {
    opcoes = opcoes.concat(await cotarMelhorEnvio(config, destino.cep, resultado.linhas.map((l) => ({
      pesoGramas: l.pesoGramas,
      alturaCm: l.dimensoes.alturaCm,
      larguraCm: l.dimensoes.larguraCm,
      comprimentoCm: l.dimensoes.comprimentoCm,
      valorCentavos: l.precoUnitarioCentavos,
      quantidade: l.quantidade,
    })), regras.diasManuseio));
  } else if (!config.frete.provedores.includes("tabela")) {
    opcoes = cotarPorTabela(regras, destino, resultado.pesoTotalGramas);
  }
  return ordenarOpcoes(aplicarFreteGratis(opcoes, regras, resultado.subtotalCentavos, destino.uf, freteGratisCupom));
}

/** Consulta de endereço pelo CEP (ViaCEP, gratuito) com cache em memória. */
const cacheCep = new Map<string, { uf: string; cidade: string; bairro: string; logradouro: string } | null>();

export async function consultarCep(cep: string) {
  if (cacheCep.has(cep)) return cacheCep.get(cep) ?? null;
  try {
    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), 5_000);
    const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controlador.signal });
    clearTimeout(timer);
    const dados = (await resposta.json()) as { erro?: boolean; uf?: string; localidade?: string; bairro?: string; logradouro?: string };
    const valor = dados.erro || !dados.uf ? null : { uf: dados.uf, cidade: dados.localidade ?? "", bairro: dados.bairro ?? "", logradouro: dados.logradouro ?? "" };
    if (cacheCep.size > 2000) cacheCep.clear();
    cacheCep.set(cep, valor);
    return valor;
  } catch {
    return null;
  }
}

/** Faixa de CEP → UF (fallback quando o ViaCEP não responde). */
export function ufPorCep(cep: string): string | null {
  const n = Number(cep.slice(0, 5));
  const faixas: [number, number, string][] = [
    [1000, 19999, "SP"], [20000, 28999, "RJ"], [29000, 29999, "ES"], [30000, 39999, "MG"],
    [40000, 48999, "BA"], [49000, 49999, "SE"], [50000, 56999, "PE"], [57000, 57999, "AL"],
    [58000, 58999, "PB"], [59000, 59999, "RN"], [60000, 63999, "CE"], [64000, 64999, "PI"],
    [65000, 65999, "MA"], [66000, 68899, "PA"], [68900, 68999, "AP"], [69000, 69299, "AM"],
    [69300, 69399, "RR"], [69400, 69899, "AM"], [69900, 69999, "AC"], [70000, 72799, "DF"],
    [72800, 72999, "GO"], [73000, 73699, "DF"], [73700, 76799, "GO"], [76800, 76999, "RO"],
    [77000, 77999, "TO"], [78000, 78899, "MT"], [79000, 79999, "MS"], [80000, 87999, "PR"],
    [88000, 89999, "SC"], [90000, 99999, "RS"],
  ];
  return faixas.find(([a, b]) => n >= a && n <= b)?.[2] ?? null;
}
