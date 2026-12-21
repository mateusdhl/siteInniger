
import type { Timestamp } from "firebase-admin/firestore";

import type {
  TipoProduto,
  DimensoesProduto,
  AtributoProduto,
  ValorMonetario,
} from "./produto";

import type {
  StatusDisponibilidadeFornecedor,
  TipoIntegracaoFornecedor,
} from "./fornecedor";

/* =========================================================
   CONFIGURAÇÕES DO MODELO
========================================================= */

export const VERSAO_SCHEMA_IMPORTACAO = 1 as const;

export const STATUS_IMPORTACAO = [
  "pendente",
  "processando",
  "concluida",
  "parcial",
  "falhou",
  "cancelada",
  "expirada",
] as const;

export const STATUS_REVISAO_IMPORTACAO = [
  "pendente",
  "em_revisao",
  "aprovada",
  "reprovada",
] as const;

export const METODOS_EXTRACAO = [
  "api_oficial",
  "feed",
  "json_ld",
  "open_graph",
  "microdados",
  "metadados_html",
  "html_especifico",
  "arquivo",
  "manual",
] as const;

export const PLATAFORMAS_FORNECEDOR = [
  "vtex",
  "shopify",
  "woocommerce",
  "magento",
  "nuvemshop",
  "tray",
  "loja_integrada",
  "proprietaria",
  "desconhecida",
] as const;

export const NIVEIS_CONFIANCA_EXTRACAO = [
  "alta",
  "media",
  "baixa",
  "desconhecida",
] as const;

export const STATUS_CAMPO_IMPORTADO = [
  "extraido",
  "normalizado",
  "derivado",
  "nao_encontrado",
  "invalido",
  "conflitante",
  "restrito",
] as const;

/* =========================================================
   TIPOS FUNDAMENTAIS
========================================================= */

export type StatusImportacao =
  (typeof STATUS_IMPORTACAO)[number];

export type StatusRevisaoImportacao =
  (typeof STATUS_REVISAO_IMPORTACAO)[number];

export type MetodoExtracao =
  (typeof METODOS_EXTRACAO)[number];

export type PlataformaFornecedor =
  (typeof PLATAFORMAS_FORNECEDOR)[number];

export type NivelConfiancaExtracao =
  (typeof NIVEIS_CONFIANCA_EXTRACAO)[number];

export type StatusCampoImportado =
  (typeof STATUS_CAMPO_IMPORTADO)[number];

/* =========================================================
   ORIGEM DA IMPORTAÇÃO
========================================================= */

export interface OrigemImportacaoProduto {
  tipoIntegracao: TipoIntegracaoFornecedor;

  fornecedorId: string;

  urlOriginal: string | null;

  urlFinal: string | null;

  dominio: string | null;

  plataforma: PlataformaFornecedor;

  adaptadorId: string;

  versaoAdaptador: string;

  metodosExtracao: MetodoExtracao[];

  coletadoEm: Timestamp | null;
}

/* =========================================================
   EVIDÊNCIA DA EXTRAÇÃO

   Não armazenar HTML completo, credenciais,
   cookies ou cabeçalhos de autenticação.
========================================================= */

export interface EvidenciaExtracao {
  metodo: MetodoExtracao;

  referencia: string | null;

  urlOrigem: string | null;

  confianca: NivelConfiancaExtracao;
}

/* =========================================================
   RASTREABILIDADE DOS CAMPOS

   Exemplos de campo:
   identificacao.nome
   identificacao.gtin
   descricao.completa
   precificacao.precoAnunciadoCentavos
========================================================= */

export interface RastreabilidadeImportacao {
  campo: string;

  status: StatusCampoImportado;

  evidencias: EvidenciaExtracao[];

  exigeRevisao: boolean;

  observacao: string | null;
}

/* =========================================================
   IDENTIFICAÇÃO IMPORTADA

   Os códigos externos não substituem
   o SKU interno da Inniger.
========================================================= */

export interface IdentificacaoProdutoImportado {
  nome: string | null;

  produtoExternoId: string | null;

  skuExterno: string | null;

  referencia: string | null;

  gtin: string | null;

  marca: string | null;

  fabricante: string | null;

  modelo: string | null;

  tipoProduto: TipoProduto | null;
}

/* =========================================================
   CLASSIFICAÇÃO EXTERNA

   As categorias do fornecedor deverão ser
   relacionadas às categorias internas da Inniger.
========================================================= */

export interface ClassificacaoProdutoImportado {
  departamento: string | null;

  categoria: string | null;

  subcategoria: string | null;

  caminhoCategorias: string[];

  tags: string[];

  adulto: boolean | null;
}

/* =========================================================
   DESCRIÇÃO IMPORTADA

   O conteúdo deverá ser sanitizado antes
   de ser apresentado no formulário.
========================================================= */

export interface DescricaoProdutoImportado {
  curta: string | null;

  completa: string | null;

  beneficios: string[];

  caracteristicas: string[];

  modoDeUso: string | null;

  composicao: string | null;

  precaucoes: string[];
}

/* =========================================================
   FICHA TÉCNICA IMPORTADA
========================================================= */

export interface FichaTecnicaProdutoImportado {
  conteudo: string | null;

  embalagem: string | null;

  material: string | null;

  paisOrigem: string | null;

  atributos: AtributoProduto[];
}

/* =========================================================
   LOGÍSTICA IMPORTADA

   Peso em gramas.
   Dimensões em milímetros.

   O conteúdo líquido do produto não deve ser
   confundido com seu peso para transporte.
========================================================= */

export interface LogisticaProdutoImportado {
  dimensoesProduto: DimensoesProduto | null;

  dimensoesEmbalagem: DimensoesProduto | null;

  exigeTransporteEspecial: boolean | null;
}

/* =========================================================
   PREÇOS EXTERNOS

   Valores monetários em centavos.

   Nenhum desses valores representa automaticamente
   o preço de venda ou custo negociado da Inniger.
========================================================= */

export interface PrecificacaoProdutoImportado {
  moeda: string | null;

  precoAnunciadoCentavos: ValorMonetario | null;

  precoOriginalCentavos: ValorMonetario | null;

  precoPromocionalCentavos: ValorMonetario | null;

  precoAtacadoCentavos: ValorMonetario | null;

  quantidadeMinimaAtacado: number | null;

  quantidadePorEmbalagem: number | null;
}

/* =========================================================
   DISPONIBILIDADE EXTERNA

   Uma página que informa "disponível" não significa
   necessariamente que a quantidade seja conhecida.
========================================================= */

export interface DisponibilidadeProdutoImportado {
  status: StatusDisponibilidadeFornecedor;

  quantidadeDisponivel: number | null;

  prazoPreparacaoDias: number | null;

  prazoReposicaoDias: number | null;
}

/* =========================================================
   MÍDIAS IMPORTADAS

   URLs externas são apenas referências candidatas.

   Não representam arquivos validados ou autorizados
   para publicação no catálogo da Inniger.
========================================================= */

export type TipoMidiaImportada =
  | "imagem"
  | "video";

export type StatusMidiaImportada =
  | "pendente"
  | "validada"
  | "rejeitada"
  | "armazenada";

export interface MidiaProdutoImportada {
  id: string;

  tipo: TipoMidiaImportada;

  urlOrigem: string;

  descricaoAlternativa: string | null;

  ordem: number;

  principal: boolean;

  larguraPixels: number | null;

  alturaPixels: number | null;

  mimeType: string | null;

  tamanhoBytes: number | null;

  status: StatusMidiaImportada;

  midiaArmazenadaId: string | null;

  exigeAutorizacaoConteudo: boolean;

  codigoErro: string | null;
}

/* =========================================================
   OPÇÕES DE VARIAÇÃO IMPORTADAS
========================================================= */

export interface OpcaoVariacaoImportada {
  nome: string;

  valores: string[];
}

export interface ValorVariacaoImportada {
  opcao: string;

  valor: string;
}

/* =========================================================
   VARIAÇÕES IMPORTADAS

   Cada variação poderá possuir código, preço,
   disponibilidade e imagens independentes.
========================================================= */

export interface VariacaoProdutoImportada {
  id: string;

  produtoExternoId: string | null;

  variacaoExternaId: string | null;

  skuExterno: string | null;

  referencia: string | null;

  gtin: string | null;

  nome: string | null;

  valores: ValorVariacaoImportada[];

  precificacao: PrecificacaoProdutoImportado;

  disponibilidade: DisponibilidadeProdutoImportado;

  logistica: LogisticaProdutoImportado | null;

  midiaIds: string[];

  urlOrigem: string | null;
}

/* =========================================================
   SEO IMPORTADO

   O SEO externo será utilizado como referência.
   O conteúdo final deverá ser revisado pela Inniger.
========================================================= */

export interface SeoProdutoImportado {
  titulo: string | null;

  descricao: string | null;

  palavrasChave: string[];

  urlCanonica: string | null;
}

/* =========================================================
   INFORMAÇÕES NORMALIZADAS DO PRODUTO

   Estrutura independente do fornecedor,
   da plataforma e do método de extração.
========================================================= */

export interface DadosProdutoImportado {
  identificacao: IdentificacaoProdutoImportado;

  classificacao: ClassificacaoProdutoImportado;

  descricao: DescricaoProdutoImportado;

  fichaTecnica: FichaTecnicaProdutoImportado;

  logistica: LogisticaProdutoImportado;

  precificacao: PrecificacaoProdutoImportado;

  disponibilidade: DisponibilidadeProdutoImportado;

  midias: MidiaProdutoImportada[];

  opcoesVariacao: OpcaoVariacaoImportada[];

  variacoes: VariacaoProdutoImportada[];

  seo: SeoProdutoImportado;
}

/* =========================================================
   AVISOS DA IMPORTAÇÃO
========================================================= */

export const CODIGOS_AVISO_IMPORTACAO = [
  "CAMPO_NAO_ENCONTRADO",
  "CAMPO_INVALIDO",
  "CAMPO_CONFLITANTE",
  "CONTEUDO_RESTRITO",
  "CONTEUDO_TRUNCADO",
  "PRECO_NAO_IDENTIFICADO",
  "MOEDA_NAO_IDENTIFICADA",
  "ESTOQUE_NAO_IDENTIFICADO",
  "DIMENSOES_NAO_IDENTIFICADAS",
  "GTIN_INVALIDO",
  "IMAGEM_NAO_VALIDADA",
  "IMAGEM_SEM_AUTORIZACAO",
  "VARIACAO_INCOMPLETA",
  "CATEGORIA_NAO_MAPEADA",
  "POSSIVEL_DUPLICIDADE",
  "PLATAFORMA_NAO_IDENTIFICADA",
  "EXTRACAO_PARCIAL",
] as const;

export type CodigoAvisoImportacao =
  (typeof CODIGOS_AVISO_IMPORTACAO)[number];

export interface AvisoImportacao {
  codigo: CodigoAvisoImportacao;

  campo: string | null;

  mensagem: string;

  exigeRevisao: boolean;
}

/* =========================================================
   ERROS DA IMPORTAÇÃO
========================================================= */

export const CODIGOS_ERRO_IMPORTACAO = [
  "URL_INVALIDA",
  "PROTOCOLO_NAO_PERMITIDO",
  "DOMINIO_NAO_AUTORIZADO",
  "DESTINO_NAO_PERMITIDO",
  "REDIRECIONAMENTO_NAO_PERMITIDO",
  "FORNECEDOR_NAO_ENCONTRADO",
  "FORNECEDOR_INATIVO",
  "IMPORTACAO_DESABILITADA",
  "ADAPTADOR_NAO_ENCONTRADO",
  "ACESSO_EXTERNO_NEGADO",
  "AUTENTICACAO_EXTERNA_NECESSARIA",
  "LIMITE_EXTERNO_EXCEDIDO",
  "TEMPO_LIMITE_EXCEDIDO",
  "RESPOSTA_MUITO_GRANDE",
  "TIPO_CONTEUDO_INVALIDO",
  "PRODUTO_NAO_ENCONTRADO",
  "DADOS_INSUFICIENTES",
  "FALHA_EXTRACAO",
  "FALHA_NORMALIZACAO",
  "FALHA_PERSISTENCIA",
  "IMPORTACAO_EXPIRADA",
  "IMPORTACAO_CANCELADA",
  "ERRO_INTERNO",
] as const;

export type CodigoErroImportacao =
  (typeof CODIGOS_ERRO_IMPORTACAO)[number];

export interface ErroImportacaoProduto {
  codigo: CodigoErroImportacao;

  mensagem: string;

  permiteNovaTentativa: boolean;

  statusHttpExterno: number | null;
}

/* =========================================================
   DETECÇÃO DE DUPLICIDADE

   Uma correspondência não autoriza a fusão
   automática de produtos.
========================================================= */

export type CriterioDuplicidadeProduto =
  | "gtin"
  | "sku_externo"
  | "referencia_fornecedor"
  | "produto_externo_id"
  | "url_origem"
  | "nome_marca";

export interface PossivelProdutoDuplicado {
  produtoId: string;

  variacaoId: string | null;

  fornecedorId: string | null;

  nome: string;

  skuInterno: string;

  criterios: CriterioDuplicidadeProduto[];

  confianca: NivelConfiancaExtracao;
}

/* =========================================================
   QUALIDADE DA IMPORTAÇÃO

   Indicadores informativos.

   A completude não substitui as regras de
   validação obrigatórias do cadastro.
========================================================= */

export interface QualidadeImportacao {
  camposAvaliados: number;

  camposExtraidos: number;

  camposNormalizados: number;

  camposDerivados: number;

  camposAusentes: number;

  camposInvalidos: number;

  camposConflitantes: number;

  camposRestritos: number;

  completudePercentual: number;

  confiancaGeral: NivelConfiancaExtracao;

  camposObrigatoriosPendentes: string[];

  exigeRevisao: boolean;
}

/* =========================================================
   MÉTRICAS OPERACIONAIS
========================================================= */

export interface MetricasImportacao {
  duracaoMilissegundos: number | null;

  quantidadeRequisicoes: number;

  quantidadeRedirecionamentos: number;

  bytesRecebidos: number;

  imagensEncontradas: number;

  variacoesEncontradas: number;

  tentativas: number;
}

/* =========================================================
   RESULTADO DA EXTRAÇÃO

   Contrato utilizado pelos importadores.
========================================================= */

export type ResultadoExtracaoProduto =
  | {
      sucesso: true;

      status: "concluida" | "parcial";

      dados: DadosProdutoImportado;

      plataforma: PlataformaFornecedor;

      metodosExtracao: MetodoExtracao[];

      rastreabilidade: RastreabilidadeImportacao[];

      avisos: AvisoImportacao[];

      qualidade: QualidadeImportacao;

      metricas: MetricasImportacao;
    }
  | {
      sucesso: false;

      erro: ErroImportacaoProduto;

      avisos: AvisoImportacao[];

      metricas: MetricasImportacao;
    };

/* =========================================================
   CONTROLE DE REVISÃO ADMINISTRATIVA
========================================================= */

export interface RevisaoImportacaoProduto {
  status: StatusRevisaoImportacao;

  camposRevisados: string[];

  camposCorrigidos: string[];

  revisadoPor: string | null;

  iniciadoEm: Timestamp | null;

  concluidoEm: Timestamp | null;

  observacao: string | null;
}

/* =========================================================
   DESTINO DA IMPORTAÇÃO
========================================================= */

export type FinalidadeImportacao =
  | "novo_produto"
  | "vincular_fornecedor"
  | "atualizar_dados_fornecedor";

export interface DestinoImportacaoProduto {
  finalidade: FinalidadeImportacao;

  produtoId: string | null;

  variacaoId: string | null;

  vinculoFornecedorId: string | null;
}

/* =========================================================
   SOLICITAÇÃO DE IMPORTAÇÃO POR URL

   O backend deverá identificar e validar
   o fornecedor e o adaptador.

   Não permite informar:
   - cabeçalhos HTTP personalizados;
   - cookies;
   - credenciais;
   - endereço IP de destino;
   - configuração de proxy;
   - adaptador arbitrário;
   - dados de auditoria.
========================================================= */

export interface SolicitarImportacaoProduto {
  url: string;

  fornecedorId?: string;

  finalidade: FinalidadeImportacao;

  produtoId?: string;

  variacaoId?: string;

  vinculoFornecedorId?: string;

  chaveIdempotencia: string;
}

/* =========================================================
   IMPORTAÇÃO PERSISTIDA

   Coleção: importacoesProdutos

   Informações exclusivamente administrativas.

   Não armazenar respostas HTTP completas,
   tokens, senhas ou conteúdo bruto ilimitado.
========================================================= */

export interface ImportacaoProduto {
  id: string;

  versaoSchema: typeof VERSAO_SCHEMA_IMPORTACAO;

  versao: number;

  status: StatusImportacao;

  origem: OrigemImportacaoProduto;

  destino: DestinoImportacaoProduto;

  dados: DadosProdutoImportado | null;

  rastreabilidade: RastreabilidadeImportacao[];

  avisos: AvisoImportacao[];

  duplicidades: PossivelProdutoDuplicado[];

  qualidade: QualidadeImportacao | null;

  metricas: MetricasImportacao;

  revisao: RevisaoImportacaoProduto;

  erro: ErroImportacaoProduto | null;

  chaveIdempotencia: string;

  requestId: string;

  solicitadoPor: string;

  criadoEm: Timestamp;

  atualizadoEm: Timestamp;

  iniciadoEm: Timestamp | null;

  concluidoEm: Timestamp | null;

  expiraEm: Timestamp | null;

  consumidoEm: Timestamp | null;

  consumidoPor: string | null;
}

/* =========================================================
   ATUALIZAÇÃO DA REVISÃO

   O servidor deverá validar os campos revisados
   e verificar se pertencem à importação.
========================================================= */

export interface AtualizarRevisaoImportacao {
  importacaoId: string;

  versaoEsperada: number;

  camposRevisados: string[];

  camposCorrigidos: string[];

  observacao: string | null;
}

/* =========================================================
   CONCLUIR REVISÃO
========================================================= */

export interface ConcluirRevisaoImportacao {
  importacaoId: string;

  versaoEsperada: number;

  decisao: "aprovar" | "reprovar";

  observacao: string | null;
}

/* =========================================================
   CANCELAR IMPORTAÇÃO
========================================================= */

export interface CancelarImportacaoProduto {
  importacaoId: string;

  versaoEsperada: number;

  motivo: string;
}

/* =========================================================
   SOLICITAR NOVA TENTATIVA
========================================================= */

export interface RepetirImportacaoProduto {
  importacaoId: string;

  versaoEsperada: number;

  chaveIdempotencia: string;
}

/* =========================================================
   FILTROS ADMINISTRATIVOS
========================================================= */

export interface FiltrosImportacoesProdutos {
  fornecedorId?: string;

  produtoId?: string;

  status?: StatusImportacao;

  statusRevisao?: StatusRevisaoImportacao;

  finalidade?: FinalidadeImportacao;

  solicitadoPor?: string;

  dataInicial?: string;

  dataFinal?: string;

  limite?: number;

  cursor?: string;
}

/* =========================================================
   RESPOSTA DA SOLICITAÇÃO

   Datas da API no formato ISO 8601.
========================================================= */

export interface ImportacaoProdutoSolicitada {
  id: string;

  status: StatusImportacao;

  versao: number;

  fornecedorId: string;

  criadoEm: string;
}

/* =========================================================
   RESPOSTA DETALHADA DA API

   Não expõe chave de idempotência interna,
   credenciais ou detalhes técnicos sensíveis.
========================================================= */

export interface ResultadoImportacaoProdutoApi {
  id: string;

  versao: number;

  status: StatusImportacao;

  origem: Omit<
    OrigemImportacaoProduto,
    "coletadoEm"
  > & {
    coletadoEm: string | null;
  };

  destino: DestinoImportacaoProduto;

  dados: DadosProdutoImportado | null;

  rastreabilidade: RastreabilidadeImportacao[];

  avisos: AvisoImportacao[];

  duplicidades: PossivelProdutoDuplicado[];

  qualidade: QualidadeImportacao | null;

  revisao: Omit<
    RevisaoImportacaoProduto,
    "iniciadoEm" | "concluidoEm"
  > & {
    iniciadoEm: string | null;

    concluidoEm: string | null;
  };

  erro: ErroImportacaoProduto | null;

  criadoEm: string;

  atualizadoEm: string;

  concluidoEm: string | null;

  expiraEm: string | null;

  consumidoEm: string | null;
}
