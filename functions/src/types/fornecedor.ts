
import type { Timestamp } from "firebase-admin/firestore";

import type {
  ValorMonetario,
  DimensoesProduto,
} from "./produto";

/* =========================================================
   CONFIGURAÇÕES DO MODELO
========================================================= */

export const VERSAO_SCHEMA_FORNECEDOR = 1 as const;

export const STATUS_FORNECEDOR = [
  "ativo",
  "inativo",
  "bloqueado",
  "pendente",
] as const;

export const TIPOS_FORNECEDOR = [
  "fabricante",
  "distribuidor",
  "atacadista",
  "varejista",
  "importador",
  "outro",
] as const;

export const TIPOS_INTEGRACAO_FORNECEDOR = [
  "manual",
  "url",
  "api",
  "csv",
  "xlsx",
  "xml",
  "json",
] as const;

export const MODALIDADES_FORNECIMENTO = [
  "estoque_proprio",
  "dropshipping",
  "sob_encomenda",
] as const;

export const STATUS_DISPONIBILIDADE_FORNECEDOR = [
  "disponivel",
  "indisponivel",
  "sob_encomenda",
  "desconhecido",
] as const;

export const STATUS_SINCRONIZACAO_FORNECEDOR = [
  "pendente",
  "processando",
  "concluida",
  "parcial",
  "falhou",
] as const;

/* =========================================================
   TIPOS FUNDAMENTAIS
========================================================= */

export type StatusFornecedor =
  (typeof STATUS_FORNECEDOR)[number];

export type TipoFornecedor =
  (typeof TIPOS_FORNECEDOR)[number];

export type TipoIntegracaoFornecedor =
  (typeof TIPOS_INTEGRACAO_FORNECEDOR)[number];

export type ModalidadeFornecimento =
  (typeof MODALIDADES_FORNECIMENTO)[number];

export type StatusDisponibilidadeFornecedor =
  (typeof STATUS_DISPONIBILIDADE_FORNECEDOR)[number];

export type StatusSincronizacaoFornecedor =
  (typeof STATUS_SINCRONIZACAO_FORNECEDOR)[number];

/* =========================================================
   IDENTIFICAÇÃO DO FORNECEDOR
========================================================= */

export interface IdentificacaoFornecedor {
  nomeFantasia: string;

  razaoSocial: string | null;

  cnpj: string | null;

  inscricaoEstadual: string | null;

  tipo: TipoFornecedor;

  site: string | null;

  descricao: string | null;
}

/* =========================================================
   CONTATO COMERCIAL
========================================================= */

export interface ContatoFornecedor {
  responsavel: string | null;

  email: string | null;

  telefone: string | null;

  whatsapp: string | null;

  emailPedidos: string | null;

  emailFinanceiro: string | null;
}

/* =========================================================
   ENDEREÇO DO FORNECEDOR
========================================================= */

export interface EnderecoFornecedor {
  cep: string | null;

  logradouro: string | null;

  numero: string | null;

  complemento: string | null;

  bairro: string | null;

  cidade: string | null;

  estado: string | null;

  pais: string;
}

/* =========================================================
   CONDIÇÕES COMERCIAIS
========================================================= */

export interface CondicoesComerciaisFornecedor {
  moeda: string;

  pedidoMinimoCentavos: ValorMonetario | null;

  quantidadeMinimaPedido: number | null;

  formasPagamento: string[];

  prazoPagamentoDias: number | null;

  descontoPadraoPontosBase: number | null;

  aceitaDevolucao: boolean | null;

  prazoDevolucaoDias: number | null;

  observacoes: string | null;
}

/* =========================================================
   LOGÍSTICA DO FORNECEDOR
========================================================= */

export interface LogisticaFornecedor {
  modalidades: ModalidadeFornecimento[];

  prazoMinimoPreparacaoDias: number | null;

  prazoMaximoPreparacaoDias: number | null;

  entregaDiretaCliente: boolean | null;

  embalagemDiscreta: boolean | null;

  embalagemPersonalizada: boolean | null;

  permiteRetirada: boolean | null;

  possuiRastreamento: boolean | null;

  transportadoras: string[];

  regioesAtendidas: string[];

  observacoes: string | null;
}

/* =========================================================
   CONFIGURAÇÃO DE IMPORTAÇÃO

   O identificador do adaptador deverá corresponder
   a um adaptador registrado e autorizado no backend.

   Exemplos:
   - miess
   - generico
   - vtex
   - shopify

   Nenhuma URL informada pelo usuário será considerada
   confiável apenas por estar cadastrada neste modelo.
========================================================= */

export interface ConfiguracaoImportacaoFornecedor {
  habilitada: boolean;

  adaptadorId: string | null;

  tiposIntegracao: TipoIntegracaoFornecedor[];

  dominiosPermitidos: string[];

  permiteImportacaoImagens: boolean;

  permiteImportacaoDescricoes: boolean;

  permiteImportacaoPrecos: boolean;

  permiteImportacaoEstoque: boolean;

  requerAutenticacaoExterna: boolean;
}

/* =========================================================
   CONFIGURAÇÃO DE SINCRONIZAÇÃO
========================================================= */

export interface ConfiguracaoSincronizacaoFornecedor {
  habilitada: boolean;

  intervaloMinutos: number | null;

  atualizarPrecosFornecedor: boolean;

  atualizarDisponibilidadeFornecedor: boolean;

  atualizarEstoqueFornecedor: boolean;

  detectarAlteracoesConteudo: boolean;

  detectarAlteracoesImagens: boolean;
}

/* =========================================================
   CONTROLE DA SINCRONIZAÇÃO

   Dados preenchidos exclusivamente pelo backend.
========================================================= */

export interface ControleSincronizacaoFornecedor {
  status: StatusSincronizacaoFornecedor;

  ultimaTentativaEm: Timestamp | null;

  ultimaSincronizacaoEm: Timestamp | null;

  proximaSincronizacaoEm: Timestamp | null;

  falhasConsecutivas: number;

  ultimoCodigoErro: string | null;
}

/* =========================================================
   AUTORIZAÇÃO DE USO DE CONTEÚDO
========================================================= */

export type StatusAutorizacaoConteudo =
  | "pendente"
  | "autorizado"
  | "nao_autorizado";

export interface AutorizacaoConteudoFornecedor {
  imagens: StatusAutorizacaoConteudo;

  descricoes: StatusAutorizacaoConteudo;

  videos: StatusAutorizacaoConteudo;

  referenciaAutorizacao: string | null;

  observacoes: string | null;

  verificadoPor: string | null;

  verificadoEm: Timestamp | null;
}

/* =========================================================
   DADOS PARA CADASTRO DE FORNECEDOR

   Não recebe status administrativo, credenciais,
   responsáveis ou datas de controle.
========================================================= */

export interface NovoFornecedor {
  identificacao: IdentificacaoFornecedor;

  contato: ContatoFornecedor;

  endereco: EnderecoFornecedor | null;

  condicoesComerciais: CondicoesComerciaisFornecedor;

  logistica: LogisticaFornecedor;

  observacoesInternas: string | null;
}

/* =========================================================
   FORNECEDOR PERSISTIDO

   Coleção: fornecedores

   Informações exclusivamente administrativas.
========================================================= */

export interface Fornecedor extends NovoFornecedor {
  id: string;

  versaoSchema: typeof VERSAO_SCHEMA_FORNECEDOR;

  versao: number;

  status: StatusFornecedor;

  importacao: ConfiguracaoImportacaoFornecedor;

  sincronizacao: ConfiguracaoSincronizacaoFornecedor;

  controleSincronizacao:
    ControleSincronizacaoFornecedor;

  autorizacaoConteudo:
    AutorizacaoConteudoFornecedor;

  criadoPor: string;

  atualizadoPor: string;

  criadoEm: Timestamp;

  atualizadoEm: Timestamp;
}

/* =========================================================
   IDENTIFICAÇÃO EXTERNA DO PRODUTO

   Os códigos externos não substituem o SKU interno
   da Inniger.
========================================================= */

export interface IdentificacaoProdutoFornecedor {
  produtoExternoId: string | null;

  variacaoExternaId: string | null;

  skuExterno: string | null;

  referencia: string | null;

  gtin: string | null;

  nomeExterno: string | null;

  urlProduto: string | null;
}

/* =========================================================
   PRECIFICAÇÃO DO FORNECEDOR

   O preço anunciado não representa necessariamente
   o custo real de aquisição da Inniger.
========================================================= */

export interface PrecificacaoProdutoFornecedor {
  moeda: string;

  precoAnunciadoCentavos: ValorMonetario | null;

  precoPromocionalCentavos: ValorMonetario | null;

  precoAtacadoCentavos: ValorMonetario | null;

  custoNegociadoCentavos: ValorMonetario | null;

  custoFreteEstimadoCentavos: ValorMonetario | null;

  quantidadeMinimaCompra: number | null;

  quantidadePorEmbalagem: number | null;
}

/* =========================================================
   DISPONIBILIDADE EXTERNA

   null significa que a quantidade não foi informada.

   O estoque externo não será somado automaticamente
   ao estoque físico da Inniger.
========================================================= */

export interface DisponibilidadeProdutoFornecedor {
  status: StatusDisponibilidadeFornecedor;

  quantidadeDisponivel: number | null;

  prazoReposicaoDias: number | null;

  prazoPreparacaoDias: number | null;
}

/* =========================================================
   LOGÍSTICA ESPECÍFICA DO PRODUTO
========================================================= */

export interface LogisticaProdutoFornecedor {
  dimensoesProduto: DimensoesProduto | null;

  dimensoesEmbalagem: DimensoesProduto | null;

  modalidade: ModalidadeFornecimento;

  permiteEntregaDireta: boolean | null;

  embalagemDiscreta: boolean | null;
}

/* =========================================================
   ORIGEM DA INFORMAÇÃO EXTERNA
========================================================= */

export type OrigemInformacaoFornecedor =
  | "manual"
  | "pagina_publica"
  | "area_restrita_autorizada"
  | "api"
  | "arquivo"
  | "negociacao_comercial";

export interface OrigemDadosProdutoFornecedor {
  tipo: OrigemInformacaoFornecedor;

  importacaoId: string | null;

  adaptadorId: string | null;

  coletadoEm: Timestamp | null;
}

/* =========================================================
   VÍNCULO ENTRE PRODUTO E FORNECEDOR

   Coleção: produtosFornecedores

   Um produto pode possuir diversos vínculos.
   Uma variação também pode possuir vínculos próprios.
========================================================= */

export interface ProdutoFornecedor {
  id: string;

  versaoSchema: typeof VERSAO_SCHEMA_FORNECEDOR;

  versao: number;

  produtoId: string;

  variacaoId: string | null;

  fornecedorId: string;

  identificacao: IdentificacaoProdutoFornecedor;

  precificacao: PrecificacaoProdutoFornecedor;

  disponibilidade: DisponibilidadeProdutoFornecedor;

  logistica: LogisticaProdutoFornecedor;

  origem: OrigemDadosProdutoFornecedor;

  sincronizacao: ControleSincronizacaoFornecedor;

  preferencial: boolean;

  ativo: boolean;

  observacoesInternas: string | null;

  criadoPor: string;

  atualizadoPor: string;

  criadoEm: Timestamp;

  atualizadoEm: Timestamp;
}

/* =========================================================
   CRIAR VÍNCULO MANUAL

   Dados coletados automaticamente deverão ser
   recuperados de uma importação validada no servidor.
========================================================= */

export interface VincularProdutoFornecedor {
  produtoId: string;

  variacaoId: string | null;

  fornecedorId: string;

  identificacao: IdentificacaoProdutoFornecedor;

  precificacao: PrecificacaoProdutoFornecedor;

  disponibilidade: DisponibilidadeProdutoFornecedor;

  logistica: LogisticaProdutoFornecedor;

  observacoesInternas: string | null;
}

/* =========================================================
   VINCULAR PRODUTO A PARTIR DE IMPORTAÇÃO
========================================================= */

export interface VincularFornecedorPorImportacao {
  produtoId: string;

  variacaoId: string | null;

  importacaoId: string;
}

/* =========================================================
   ATUALIZAR FORNECEDOR

   Configurações de segurança, autorização de conteúdo
   e integração terão operações específicas.
========================================================= */

export interface AtualizarFornecedor {
  fornecedorId: string;

  versaoEsperada: number;

  dados: Partial<NovoFornecedor>;
}

/* =========================================================
   ATUALIZAR CONFIGURAÇÃO DE IMPORTAÇÃO
========================================================= */

export interface AtualizarImportacaoFornecedor {
  fornecedorId: string;

  versaoEsperada: number;

  configuracao: ConfiguracaoImportacaoFornecedor;
}

/* =========================================================
   ATUALIZAR CONFIGURAÇÃO DE SINCRONIZAÇÃO
========================================================= */

export interface AtualizarSincronizacaoFornecedor {
  fornecedorId: string;

  versaoEsperada: number;

  configuracao: ConfiguracaoSincronizacaoFornecedor;
}

/* =========================================================
   ALTERAR STATUS DO FORNECEDOR
========================================================= */

export interface AlterarStatusFornecedor {
  fornecedorId: string;

  versaoEsperada: number;

  status: StatusFornecedor;

  motivo: string;
}

/* =========================================================
   ATUALIZAR VÍNCULO COMERCIAL
========================================================= */

export interface AtualizarProdutoFornecedor {
  vinculoId: string;

  versaoEsperada: number;

  dados: Partial<
    Pick<
      VincularProdutoFornecedor,
      | "identificacao"
      | "precificacao"
      | "disponibilidade"
      | "logistica"
      | "observacoesInternas"
    >
  >;
}

/* =========================================================
   DEFINIR FORNECEDOR PREFERENCIAL
========================================================= */

export interface DefinirFornecedorPreferencial {
  produtoId: string;

  variacaoId: string | null;

  vinculoId: string;

  versaoEsperada: number;
}

/* =========================================================
   FILTROS ADMINISTRATIVOS
========================================================= */

export interface FiltrosFornecedores {
  busca?: string;

  status?: StatusFornecedor;

  tipo?: TipoFornecedor;

  modalidade?: ModalidadeFornecimento;

  importacaoHabilitada?: boolean;

  limite?: number;

  cursor?: string;
}

export interface FiltrosProdutosFornecedores {
  produtoId?: string;

  variacaoId?: string;

  fornecedorId?: string;

  disponibilidade?: StatusDisponibilidadeFornecedor;

  preferencial?: boolean;

  ativo?: boolean;

  limite?: number;

  cursor?: string;
}

/* =========================================================
   RESPOSTAS DA API

   Datas retornadas no formato ISO 8601.
========================================================= */

export interface FornecedorCadastrado {
  id: string;

  nomeFantasia: string;

  status: StatusFornecedor;

  versao: number;

  criadoEm: string;
}

export interface ProdutoFornecedorVinculado {
  id: string;

  produtoId: string;

  variacaoId: string | null;

  fornecedorId: string;

  versao: number;

  criadoEm: string;
}
