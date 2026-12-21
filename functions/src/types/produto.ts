
import type { Timestamp } from "firebase-admin/firestore";

/* =========================================================
   CONFIGURAÇÕES DO MODELO
========================================================= */

export const VERSAO_SCHEMA_PRODUTO = 1 as const;

export const STATUS_PRODUTO = [
  "rascunho",
  "publicado",
  "arquivado",
] as const;

export const TIPOS_PRODUTO = [
  "simples",
  "variavel",
] as const;

export const ORIGENS_PRODUTO = [
  "manual",
  "importacao_url",
  "importacao_arquivo",
  "integracao_api",
] as const;

export const MODALIDADES_ESTOQUE = [
  "proprio",
  "fornecedor",
  "hibrido",
] as const;

/* =========================================================
   TIPOS FUNDAMENTAIS
========================================================= */

export type StatusProduto =
  (typeof STATUS_PRODUTO)[number];

export type TipoProduto =
  (typeof TIPOS_PRODUTO)[number];

export type OrigemProduto =
  (typeof ORIGENS_PRODUTO)[number];

export type ModalidadeEstoque =
  (typeof MODALIDADES_ESTOQUE)[number];

export type MoedaProduto = "BRL";

/**
 * Valor monetário em centavos inteiros.
 *
 * Exemplo:
 * R$ 29,90 = 2990
 *
 * A integridade do valor deverá ser garantida
 * pela validação do backend.
 */
export type ValorMonetario = number;

/* =========================================================
   IDENTIFICAÇÃO
========================================================= */

export interface IdentificacaoProduto {
  nome: string;

  slug: string;

  sku: string;

  gtin: string | null;

  marca: string | null;

  fabricante: string | null;

  modelo: string | null;
}

/* =========================================================
   CLASSIFICAÇÃO
========================================================= */

export interface ClassificacaoProduto {
  departamentoId: string | null;

  categoriaId: string | null;

  subcategoriaId: string | null;

  tags: string[];

  adulto: boolean;
}

/* =========================================================
   DESCRIÇÃO
========================================================= */

export interface DescricaoProduto {
  curta: string;

  completa: string;

  beneficios: string[];

  caracteristicas: string[];

  modoDeUso: string | null;

  composicao: string | null;

  precaucoes: string[];
}

/* =========================================================
   ATRIBUTOS TÉCNICOS DINÂMICOS

   Permite cadastrar características diferentes
   para cada tipo de produto.
========================================================= */

export type ValorAtributoProduto =
  | string
  | number
  | boolean;

export interface AtributoProduto {
  chave: string;

  nome: string;

  valor: ValorAtributoProduto;

  unidade: string | null;
}

/* =========================================================
   FICHA TÉCNICA
========================================================= */

export interface FichaTecnicaProduto {
  conteudo: string | null;

  embalagem: string | null;

  material: string | null;

  paisOrigem: string | null;

  atributos: AtributoProduto[];
}

/* =========================================================
   DIMENSÕES LOGÍSTICAS

   Peso: gramas.
   Dimensões: milímetros.

   null representa informação desconhecida.
========================================================= */

export interface DimensoesProduto {
  pesoGramas: number | null;

  alturaMilimetros: number | null;

  larguraMilimetros: number | null;

  comprimentoMilimetros: number | null;
}

/* =========================================================
   LOGÍSTICA
========================================================= */

export interface LogisticaProduto {
  produto: DimensoesProduto;

  embalagem: DimensoesProduto;

  exigeTransporteEspecial: boolean;
}

/* =========================================================
   PRECIFICAÇÃO
========================================================= */

export interface PrecificacaoProduto {
  moeda: MoedaProduto;

  custoAquisicaoCentavos: ValorMonetario | null;

  precoVendaCentavos: ValorMonetario | null;

  precoPromocionalCentavos: ValorMonetario | null;

  custoEmbalagemCentavos: ValorMonetario | null;

  custoFreteAbsorvidoCentavos: ValorMonetario | null;

  /**
   * Percentuais em pontos-base.
   *
   * 1% = 100
   * 5% = 500
   * 100% = 10000
   */
  taxaPagamentoPontosBase: number | null;

  impostoEstimadoPontosBase: number | null;
}

/* =========================================================
   ESTOQUE

   O estoque do fornecedor será armazenado
   separadamente do estoque próprio.
========================================================= */

export interface EstoqueProduto {
  modalidade: ModalidadeEstoque;

  controlarEstoque: boolean;

  quantidadeFisica: number;

  quantidadeReservada: number;

  quantidadeMinima: number;

  permitirVendaSemEstoque: boolean;
}

/* =========================================================
   IMAGENS E MÍDIAS
========================================================= */

export type TipoMidiaProduto =
  | "imagem"
  | "video";

export type OrigemMidiaProduto =
  | "upload"
  | "fornecedor";

export interface MidiaProduto {
  id: string;

  tipo: TipoMidiaProduto;

  origem: OrigemMidiaProduto;

  caminhoStorage: string;

  urlPublica: string | null;

  descricaoAlternativa: string;

  ordem: number;

  principal: boolean;

  mimeType: string;

  tamanhoBytes: number;

  larguraPixels: number | null;

  alturaPixels: number | null;
}

/* =========================================================
   OPÇÕES DE VARIAÇÃO

   Exemplos:
   Cor: Rosa, Preto.
   Tamanho: P, M, G.
   Volume: 50ml, 100ml.
========================================================= */

export interface OpcaoVariacaoProduto {
  id: string;

  nome: string;

  valores: string[];
}

export interface ValorVariacaoProduto {
  opcaoId: string;

  valor: string;
}

/* =========================================================
   VARIAÇÕES

   Cada variação comercial possui identidade,
   SKU, preço e estoque próprios.
========================================================= */

export interface VariacaoProduto {
  id: string;

  produtoId: string;

  sku: string;

  gtin: string | null;

  nome: string;

  valores: ValorVariacaoProduto[];

  precificacao: PrecificacaoProduto;

  estoque: EstoqueProduto;

  logistica: LogisticaProduto | null;

  midiaIds: string[];

  ativo: boolean;

  versao: number;

  criadoEm: Timestamp;

  atualizadoEm: Timestamp;
}

/* =========================================================
   SEO
========================================================= */

export interface SeoProduto {
  titulo: string | null;

  descricao: string | null;

  palavrasChave: string[];
}

/* =========================================================
   ORIGEM DOS DADOS

   A origem não depende do nome de um fornecedor.
========================================================= */

export interface OrigemCadastroProduto {
  tipo: OrigemProduto;

  importacaoId: string | null;
}

/* =========================================================
   RASTREABILIDADE DOS CAMPOS
========================================================= */

export type OrigemCampoProduto =
  | "manual"
  | "importado"
  | "calculado"
  | "sistema";

export interface RastreabilidadeCampoProduto {
  campo: string;

  origem: OrigemCampoProduto;

  importacaoId: string | null;

  revisado: boolean;

  revisadoPor: string | null;

  revisadoEm: Timestamp | null;
}

/* =========================================================
   CONTROLE DE REVISÃO
========================================================= */

export interface RevisaoProduto {
  status:
    | "pendente"
    | "aprovado"
    | "reprovado";

  revisadoPor: string | null;

  revisadoEm: Timestamp | null;

  observacao: string | null;
}

/* =========================================================
   DADOS DE CADASTRO

   Contrato de entrada para criação de um rascunho.

   Não permite informar:
   - ID persistido;
   - status de publicação;
   - responsável pelo cadastro;
   - datas do servidor;
   - quantidade reservada;
   - versão do documento;
   - aprovação da revisão.
========================================================= */

export interface NovoProduto {
  tipo: TipoProduto;

  identificacao: IdentificacaoProduto;

  classificacao: ClassificacaoProduto;

  descricao: DescricaoProduto;

  fichaTecnica: FichaTecnicaProduto;

  logistica: LogisticaProduto;

  precificacao: PrecificacaoProduto;

  estoque: Omit<
    EstoqueProduto,
    "quantidadeReservada"
  >;

  midiaIds: string[];

  opcoesVariacao: OpcaoVariacaoProduto[];

  seo: SeoProduto;

  origem: OrigemCadastroProduto;
}

/* =========================================================
   PRODUTO INTERNO PERSISTIDO

   Coleção: produtos

   Informações restritas à administração.
========================================================= */

export interface Produto {
  id: string;

  versaoSchema: typeof VERSAO_SCHEMA_PRODUTO;

  versao: number;

  tipo: TipoProduto;

  status: StatusProduto;

  identificacao: IdentificacaoProduto;

  classificacao: ClassificacaoProduto;

  descricao: DescricaoProduto;

  fichaTecnica: FichaTecnicaProduto;

  logistica: LogisticaProduto;

  precificacao: PrecificacaoProduto;

  estoque: EstoqueProduto;

  midias: MidiaProduto[];

  opcoesVariacao: OpcaoVariacaoProduto[];

  seo: SeoProduto;

  origem: OrigemCadastroProduto;

  rastreabilidade: RastreabilidadeCampoProduto[];

  revisao: RevisaoProduto;

  disponivelParaVenda: boolean;

  destaque: boolean;

  criadoPor: string;

  atualizadoPor: string;

  publicadoPor: string | null;

  arquivadoPor: string | null;

  criadoEm: Timestamp;

  atualizadoEm: Timestamp;

  publicadoEm: Timestamp | null;

  arquivadoEm: Timestamp | null;
}

/* =========================================================
   ATUALIZAÇÃO DE PRODUTO

   Alterações comerciais, estoque, publicação
   e arquivamento terão operações específicas.

   A versão esperada impede sobrescritas
   silenciosas em edições concorrentes.
========================================================= */

export interface AtualizarProduto {
  produtoId: string;

  versaoEsperada: number;

  dados: Partial<
    Pick<
      NovoProduto,
      | "identificacao"
      | "classificacao"
      | "descricao"
      | "fichaTecnica"
      | "logistica"
      | "seo"
    >
  >;
}

/* =========================================================
   ATUALIZAÇÃO DE PRECIFICAÇÃO
========================================================= */

export interface AtualizarPrecificacaoProduto {
  produtoId: string;

  variacaoId: string | null;

  versaoEsperada: number;

  precificacao: PrecificacaoProduto;
}

/* =========================================================
   AJUSTE DE ESTOQUE
========================================================= */

export type TipoMovimentacaoEstoque =
  | "entrada"
  | "saida"
  | "ajuste";

export interface AjustarEstoqueProduto {
  produtoId: string;

  variacaoId: string | null;

  versaoEsperada: number;

  tipo: TipoMovimentacaoEstoque;

  quantidade: number;

  motivo: string;
}

/* =========================================================
   CONTROLE DE PUBLICAÇÃO
========================================================= */

export interface AlterarStatusProduto {
  produtoId: string;

  versaoEsperada: number;

  motivo: string | null;
}

/* =========================================================
   MÍDIA PÚBLICA

   Não expõe caminhos internos do Storage,
   referências privadas ou dados do fornecedor.
========================================================= */

export interface MidiaPublicaProduto {
  id: string;

  tipo: TipoMidiaProduto;

  url: string;

  descricaoAlternativa: string;

  ordem: number;

  principal: boolean;
}

/* =========================================================
   PRECIFICAÇÃO PÚBLICA
========================================================= */

export interface PrecificacaoPublicaProduto {
  moeda: MoedaProduto;

  precoVendaCentavos: ValorMonetario;

  precoPromocionalCentavos: ValorMonetario | null;
}

/* =========================================================
   VARIAÇÃO PÚBLICA
========================================================= */

export interface VariacaoPublicaProduto {
  id: string;

  nome: string;

  valores: ValorVariacaoProduto[];

  precificacao: PrecificacaoPublicaProduto;

  disponivel: boolean;

  midiaIds: string[];
}

/* =========================================================
   CATÁLOGO PÚBLICO

   Coleção: catalogo

   Projeção pública criada exclusivamente
   pelo backend.

   Não contém:
   - custos;
   - margens;
   - fornecedores;
   - usuários administrativos;
   - histórico de importações;
   - quantidade física de estoque;
   - informações de auditoria.
========================================================= */

export interface ProdutoCatalogo {
  id: string;

  tipo: TipoProduto;

  nome: string;

  slug: string;

  marca: string | null;

  classificacao: ClassificacaoProduto;

  descricao: DescricaoProduto;

  fichaTecnica: FichaTecnicaProduto;

  precificacao: PrecificacaoPublicaProduto | null;

  midias: MidiaPublicaProduto[];

  opcoesVariacao: OpcaoVariacaoProduto[];

  variacoes: VariacaoPublicaProduto[];

  seo: SeoProduto;

  disponivel: boolean;

  destaque: boolean;

  publicadoEm: Timestamp;

  atualizadoEm: Timestamp;
}

/* =========================================================
   CONTRATOS DE RESPOSTA DA API

   Datas retornadas ao frontend no formato ISO 8601.
========================================================= */

export interface ProdutoCadastrado {
  id: string;

  sku: string;

  slug: string;

  status: "rascunho";

  versao: number;

  criadoEm: string;
}

/* =========================================================
   FILTROS ADMINISTRATIVOS
========================================================= */

export interface FiltrosProdutos {
  busca?: string;

  status?: StatusProduto;

  tipo?: TipoProduto;

  categoriaId?: string;

  marca?: string;

  disponivel?: boolean;

  destaque?: boolean;

  limite?: number;

  cursor?: string;
}
