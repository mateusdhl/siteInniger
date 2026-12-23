import type { Timestamp } from "firebase-admin/firestore";

/* =========================================================
   INNIGER - TIPOS DO DOMÍNIO DE E-COMMERCE
   Documentação completa: docs/MODELO_DADOS.md
   Valores monetários sempre em centavos inteiros (BRL).
========================================================= */

export type StatusPublicacao = "rascunho" | "publicado" | "arquivado";

export interface Dimensoes {
  pesoGramas: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
}

export interface ImagemProduto {
  id: string;
  url: string;
  caminhoStorage: string | null;
  alt: string;
  ordem: number;
}

export type VideoProduto =
  | {
      id: string;
      tipo: "youtube";
      youtubeId: string;
      url: string;
      ordem: number;
    }
  | {
      id: string;
      tipo: "arquivo";
      url: string;
      caminhoStorage: string;
      tipoConteudo: "video/mp4" | "video/webm";
      tamanhoBytes: number;
      ordem: number;
    };

export interface EstoqueItem {
  controlar: boolean;
  fisico: number;
  reservado: number;
  minimo: number;
}

export interface VariacaoLoja {
  id: string;
  sku: string;
  gtin: string | null;
  nome: string;
  atributos: Record<string, string>;
  precoCentavos: number | null;
  precoPromocionalCentavos: number | null;
  custoCentavos: number | null;
  estoque: EstoqueItem;
  pesoGramas: number | null;
  ativo: boolean;
}

/** Documento interno `produtos/{id}` (somente backend e administradores). */
export interface ProdutoLoja {
  versaoSchema: 2;
  status: StatusPublicacao;
  nome: string;
  slug: string;
  sku: string;
  gtin: string | null;
  marca: string | null;
  fabricante: string | null;
  fornecedorId: string | null;
  categoriaIds: string[];
  tags: string[];
  descricaoCurta: string;
  descricaoCompleta: string;
  caracteristicas: string[];
  beneficios: string[];
  modoDeUso: string | null;
  composicao: string | null;
  precaucoes: string[];
  precoCentavos: number;
  precoPromocionalCentavos: number | null;
  promocaoInicio: Timestamp | null;
  promocaoFim: Timestamp | null;
  custoCentavos: number | null;
  estoque: EstoqueItem;
  variacoes: VariacaoLoja[];
  /** Nomes das opções, ex.: ["Cor", "Tamanho"]. */
  opcoes: string[];
  imagens: ImagemProduto[];
  videos: VideoProduto[];
  dimensoes: Dimensoes;
  seoTitulo: string | null;
  seoDescricao: string | null;
  classificacaoAdulta: boolean;
  destaque: boolean;
  novidade: boolean;
  vendas: number;
  avaliacaoMedia: number | null;
  totalAvaliacoes: number;
  origem: { tipo: "manual" | "importacao_url"; importacaoId: string | null; linkOrigem?: string | null };
  criadoEm: Timestamp;
  atualizadoEm: Timestamp;
  criadoPor: string;
  atualizadoPor: string;
  versao: number;
  publicadoEm: Timestamp | null;
}

/** Entrada compacta do índice público do catálogo. */
export interface EntradaIndiceCatalogo {
  id: string;
  s: string; // slug
  n: string; // nome
  m: string | null; // marca
  c: string[]; // categorias (ids, incluindo pais)
  p: number; // preço efetivo
  po: number | null; // preço original (quando em promoção)
  i: string | null; // imagem principal
  d: boolean; // disponível
  dq: boolean; // destaque
  nv: boolean; // novidade
  v: number; // vendas
  a: number | null; // avaliação média
  t: string[]; // termos de busca
  cr: number; // criado em (ms)
}

export type StatusPedido =
  | "aguardando_pagamento"
  | "pago"
  | "em_separacao"
  | "enviado"
  | "entregue"
  | "cancelado"
  | "reembolsado";

export type StatusPagamento =
  | "pendente"
  | "em_analise"
  | "aprovado"
  | "recusado"
  | "expirado"
  | "cancelado"
  | "reembolsado"
  | "estornado";

export type MetodoPagamento = "pix" | "cartao" | "boleto" | "checkout";

export interface EnderecoEntrega {
  destinatario: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
  referencia: string | null;
}

export interface ItemPedido {
  produtoId: string;
  variacaoId: string | null;
  sku: string;
  nome: string;
  variacaoNome: string | null;
  imagem: string | null;
  quantidade: number;
  precoUnitarioCentavos: number;
  totalCentavos: number;
  pesoGramas: number;
}

export interface OpcaoFrete {
  id: string;
  provedor: "tabela" | "melhorenvio" | "retirada";
  nome: string;
  transportadora: string;
  valorCentavos: number;
  valorOriginalCentavos: number;
  prazoMinDias: number;
  prazoMaxDias: number;
  servicoExterno: string | null;
}

export interface EventoHistorico {
  status: string;
  em: Timestamp;
  por: "sistema" | "cliente" | "administrador" | "gateway";
  nota: string | null;
}

export interface Pedido {
  codigo: string;
  usuarioId: string;
  visitante: boolean;
  cliente: { nome: string; email: string; telefone: string; cpf: string };
  endereco: EnderecoEntrega | null;
  itens: ItemPedido[];
  valores: { subtotalCentavos: number; descontoCentavos: number; freteCentavos: number; totalCentavos: number };
  cupom: { codigo: string; descontoCentavos: number; freteGratis: boolean } | null;
  frete: OpcaoFrete;
  pagamento: {
    provedor: string;
    metodo: MetodoPagamento;
    status: StatusPagamento;
    referenciaExterna: string | null;
    urlPagamento: string | null;
    pixCopiaECola: string | null;
    expiraEm: Timestamp | null;
    aprovadoEm: Timestamp | null;
    taxaCentavos: number | null;
    valorLiquidoCentavos: number | null;
    reembolsadoCentavos: number;
  };
  status: StatusPedido;
  cancelamentoSolicitado: boolean;
  envio: {
    codigoRastreio: string | null;
    transportadora: string | null;
    urlRastreio: string | null;
    enviadoEm: Timestamp | null;
    entregueEm: Timestamp | null;
  };
  estoque: { reservado: boolean; baixado: boolean; reservaExpiraEm: Timestamp | null };
  historico: EventoHistorico[];
  observacaoCliente: string | null;
  observacaoInterna: string | null;
  chaveIdempotencia: string;
  criadoEm: Timestamp;
  atualizadoEm: Timestamp;
}

export type TipoCupom = "percentual" | "valor_fixo" | "frete_gratis";

export interface Cupom {
  codigo: string;
  descricao: string;
  tipo: TipoCupom;
  /** Percentual em pontos-base (1000 = 10%) ou valor em centavos. */
  valor: number;
  minimoCentavos: number;
  maximoDescontoCentavos: number | null;
  inicio: Timestamp | null;
  fim: Timestamp | null;
  limiteUsos: number | null;
  usos: number;
  limitePorCliente: number | null;
  categoriaIds: string[];
  ativo: boolean;
}

export interface FaixaFrete {
  id: string;
  nome: string;
  transportadora: string;
  /** UFs atendidas. Vazio = todo o Brasil. */
  ufs: string[];
  cepInicio: string | null;
  cepFim: string | null;
  valorCentavos: number;
  pesoBaseGramas: number;
  valorKgAdicionalCentavos: number;
  prazoMinDias: number;
  prazoMaxDias: number;
  ativo: boolean;
}

export interface RegrasFrete {
  freteGratisAcimaCentavos: number | null;
  freteGratisUfs: string[];
  diasManuseio: number;
  faixas: FaixaFrete[];
  retirada: { ativo: boolean; descricao: string; prazoDias: number };
}
