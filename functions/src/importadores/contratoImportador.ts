
import type {
  MetodoExtracao,
  PlataformaFornecedor,
  ResultadoExtracaoProduto,
  CodigoErroImportacao,
} from "../types/importacaoProduto";

import type {
  TipoIntegracaoFornecedor,
} from "../types/fornecedor";

/* =========================================================
   VERSÃO DO CONTRATO

   Permite evoluir a arquitetura dos importadores
   sem aceitar silenciosamente adaptadores incompatíveis.
========================================================= */

export const VERSAO_CONTRATO_IMPORTADOR = 1 as const;

/* =========================================================
   LIMITES PADRÃO DE IMPORTAÇÃO

   Os limites deverão ser aplicados efetivamente
   pelo serviço central e pelo cliente HTTP seguro.

   Adaptadores não poderão ampliar esses limites.
========================================================= */

export const LIMITES_PADRAO_IMPORTACAO = Object.freeze({
  timeoutTotalMs: 20000,

  timeoutRequisicaoMs: 8000,

  maximoRequisicoes: 5,

  maximoRedirecionamentos: 3,

  maximoBytesPorResposta: 2 * 1024 * 1024,

  maximoBytesTotais: 5 * 1024 * 1024,

  maximoImagens: 20,

  maximoVariacoes: 100,

  maximoAtributos: 100,

  maximoCaracteresDescricao: 30000,

  maximoAvisos: 100,

  maximoCamposRastreabilidade: 150,

  maximoEvidenciasPorCampo: 5,
});

/* =========================================================
   LIMITES DE EXECUÇÃO
========================================================= */

export interface LimitesImportador {
  readonly timeoutTotalMs: number;

  readonly timeoutRequisicaoMs: number;

  readonly maximoRequisicoes: number;

  readonly maximoRedirecionamentos: number;

  readonly maximoBytesPorResposta: number;

  readonly maximoBytesTotais: number;

  readonly maximoImagens: number;

  readonly maximoVariacoes: number;

  readonly maximoAtributos: number;

  readonly maximoCaracteresDescricao: number;

  readonly maximoAvisos: number;

  readonly maximoCamposRastreabilidade: number;

  readonly maximoEvidenciasPorCampo: number;
}

/* =========================================================
   CAPACIDADES DO IMPORTADOR

   Informa quais recursos o adaptador é capaz
   de processar.

   Uma capacidade não garante que o fornecedor
   disponibilize aquela informação.
========================================================= */

export interface CapacidadesImportador {
  readonly identificacao: boolean;

  readonly classificacao: boolean;

  readonly descricoes: boolean;

  readonly fichaTecnica: boolean;

  readonly atributos: boolean;

  readonly precos: boolean;

  readonly precosAtacado: boolean;

  readonly disponibilidade: boolean;

  readonly quantidadeEstoque: boolean;

  readonly imagens: boolean;

  readonly videos: boolean;

  readonly variacoes: boolean;

  readonly dimensoes: boolean;

  readonly seo: boolean;
}

/* =========================================================
   IDENTIFICAÇÃO DO IMPORTADOR
========================================================= */

export interface IdentificacaoImportador {
  readonly id: string;

  readonly nome: string;

  readonly descricao: string;

  readonly versao: string;

  readonly versaoContrato:
    typeof VERSAO_CONTRATO_IMPORTADOR;

  readonly plataformas:
    readonly PlataformaFornecedor[];

  readonly tiposIntegracao:
    readonly TipoIntegracaoFornecedor[];

  readonly dominiosSuportados:
    readonly string[];

  readonly metodosExtracao:
    readonly MetodoExtracao[];

  readonly generico: boolean;

  readonly prioridade: number;
}

/* =========================================================
   CONFIGURAÇÃO AUTORIZADA DO FORNECEDOR

   Deve ser construída pelo backend a partir
   das configurações persistidas do fornecedor.

   Não utilizar configurações enviadas diretamente
   pelo frontend.
========================================================= */

export interface FornecedorAutorizadoImportador {
  readonly id: string;

  readonly nome: string;

  readonly adaptadorId: string | null;

  readonly dominiosPermitidos:
    readonly string[];

  readonly permiteImportacaoImagens: boolean;

  readonly permiteImportacaoDescricoes: boolean;

  readonly permiteImportacaoPrecos: boolean;

  readonly permiteImportacaoEstoque: boolean;

  readonly requerAutenticacaoExterna: boolean;
}

/* =========================================================
   CONTEXTO DE IDENTIFICAÇÃO DO ADAPTADOR

   A identificação deve ser local e determinística.

   Não deverá realizar requisições externas.
========================================================= */

export interface ContextoIdentificacaoImportador {
  readonly url: string;

  readonly dominio: string;

  readonly fornecedor:
    FornecedorAutorizadoImportador;

  readonly plataformaDetectada:
    PlataformaFornecedor | null;
}

/* =========================================================
   RESULTADO DE COMPATIBILIDADE
========================================================= */

export type ResultadoCompatibilidadeImportador =
  | {
      readonly compativel: true;

      readonly confianca: number;

      readonly plataforma:
        PlataformaFornecedor;

      readonly motivo: string;
    }
  | {
      readonly compativel: false;

      readonly motivo: string;
    };

/* =========================================================
   TIPOS DE CONTEÚDO EXTERNO PERMITIDOS
========================================================= */

export const TIPOS_CONTEUDO_IMPORTACAO = [
  "text/html",
  "application/xhtml+xml",
  "application/json",
  "application/ld+json",
  "application/xml",
  "text/xml",
  "text/plain",
] as const;

export type TipoConteudoImportacao =
  (typeof TIPOS_CONTEUDO_IMPORTACAO)[number];

/* =========================================================
   REQUISIÇÃO EXTERNA

   Não permite que o adaptador configure:
   - credenciais;
   - cookies;
   - cabeçalhos arbitrários;
   - proxies;
   - resolução DNS;
   - endereço IP;
   - métodos de escrita;
   - política de redirecionamento.

   A implementação do cliente HTTP será centralizada.
========================================================= */

export interface RequisicaoExternaImportador {
  readonly url: string;

  readonly tiposConteudoAceitos:
    readonly TipoConteudoImportacao[];
}

/* =========================================================
   RESPOSTA EXTERNA

   O corpo deverá ser limitado e decodificado
   pelo cliente HTTP seguro antes de ser entregue
   ao adaptador.

   Não expõe cookies ou cabeçalhos sensíveis.
========================================================= */

export interface RespostaExternaImportador {
  readonly urlFinal: string;

  readonly statusHttp: number;

  readonly tipoConteudo: string;

  readonly corpo: string;

  readonly tamanhoBytes: number;

  readonly quantidadeRedirecionamentos: number;

  readonly duracaoMilissegundos: number;
}

/* =========================================================
   ERROS DE REQUISIÇÃO EXTERNA
========================================================= */

export interface FalhaRequisicaoExterna {
  readonly codigo: CodigoErroImportacao;

  readonly mensagem: string;

  readonly statusHttpExterno: number | null;

  readonly permiteNovaTentativa: boolean;
}

export type ResultadoRequisicaoExterna =
  | {
      readonly sucesso: true;

      readonly resposta:
        RespostaExternaImportador;
    }
  | {
      readonly sucesso: false;

      readonly erro:
        FalhaRequisicaoExterna;
    };

/* =========================================================
   CONSUMO DO ORÇAMENTO DE IMPORTAÇÃO

   Controlado pelo serviço central.

   O orçamento deverá ser compartilhado por todas
   as requisições da mesma importação, inclusive
   eventuais tentativas com adaptadores alternativos.
========================================================= */

export interface ConsumoImportacao {
  readonly requisicoesRealizadas: number;

  readonly requisicoesRestantes: number;

  readonly redirecionamentosRealizados: number;

  readonly bytesRecebidos: number;

  readonly bytesRestantes: number;

  readonly tempoDecorridoMs: number;

  readonly tempoRestanteMs: number;
}

/* =========================================================
   CLIENTE HTTP SEGURO

   Todos os adaptadores deverão utilizar este cliente
   para realizar requisições externas.

   A implementação deverá garantir:
   - proteção SSRF;
   - validação de protocolo;
   - validação de domínio;
   - resolução DNS segura;
   - validação de endereços IP;
   - validação de redirecionamentos;
   - limites de tamanho;
   - timeout;
   - cancelamento;
   - controle de consumo acumulado.
========================================================= */

export interface ClienteHttpImportador {
  obter(
    requisicao: RequisicaoExternaImportador
  ): Promise<ResultadoRequisicaoExterna>;

  obterConsumo(): ConsumoImportacao;
}

/* =========================================================
   PÁGINA INICIAL DO PRODUTO

   Permite reutilizar uma página previamente obtida
   pelo serviço central, evitando requisições
   desnecessárias.

   A página deverá ter passado pelo cliente HTTP seguro.
========================================================= */

export interface PaginaInicialImportador {
  readonly url: string;

  readonly tipoConteudo: string;

  readonly corpo: string;

  readonly tamanhoBytes: number;
}

/* =========================================================
   CONTEXTO DE EXECUÇÃO

   Construído exclusivamente pelo backend.

   O adaptador não recebe acesso direto ao Firestore,
   ao Storage ou às credenciais administrativas.
========================================================= */

export interface ContextoExecucaoImportador {
  readonly importacaoId: string;

  readonly requestId: string;

  readonly url: string;

  readonly dominio: string;

  readonly fornecedor:
    FornecedorAutorizadoImportador;

  readonly plataformaDetectada:
    PlataformaFornecedor | null;

  readonly limites: LimitesImportador;

  readonly clienteHttp:
    ClienteHttpImportador;

  readonly paginaInicial:
    PaginaInicialImportador | null;

  readonly signal: AbortSignal;
}

/* =========================================================
   CONTRATO PRINCIPAL DO IMPORTADOR

   Todos os adaptadores deverão implementar
   esta interface.

   Responsabilidades:
   1. Identificar compatibilidade.
   2. Coletar informações autorizadas.
   3. Extrair dados do fornecedor.
   4. Normalizar informações.
   5. Informar campos ausentes.
   6. Informar conflitos e avisos.
   7. Retornar dados no padrão Inniger.

   Não são responsabilidades do adaptador:
   - cadastrar produtos;
   - publicar produtos;
   - alterar estoque próprio;
   - alterar preços de venda;
   - gravar diretamente no Firestore;
   - modificar permissões;
   - armazenar credenciais;
   - aprovar conteúdo automaticamente.
========================================================= */

export interface ImportadorProduto {
  readonly identificacao:
    IdentificacaoImportador;

  readonly capacidades:
    CapacidadesImportador;

  verificarCompatibilidade(
    contexto: ContextoIdentificacaoImportador
  ): ResultadoCompatibilidadeImportador;

  importar(
    contexto: ContextoExecucaoImportador
  ): Promise<ResultadoExtracaoProduto>;
}

/* =========================================================
   REGISTRO DO IMPORTADOR

   Utilizado futuramente pelo registro central
   de adaptadores autorizados.
========================================================= */

export interface RegistroImportador {
  readonly importador: ImportadorProduto;

  readonly habilitado: boolean;
}

/* =========================================================
   CANDIDATO À IMPORTAÇÃO
========================================================= */

export interface CandidatoImportador {
  readonly importador: ImportadorProduto;

  readonly confianca: number;

  readonly prioridade: number;

  readonly plataforma:
    PlataformaFornecedor;

  readonly motivo: string;
}

/* =========================================================
   RESULTADO DA SELEÇÃO DO IMPORTADOR
========================================================= */

export type ResultadoSelecaoImportador =
  | {
      readonly sucesso: true;

      readonly candidato:
        CandidatoImportador;
    }
  | {
      readonly sucesso: false;

      readonly codigo:
        | "ADAPTADOR_NAO_ENCONTRADO"
        | "DOMINIO_NAO_AUTORIZADO"
        | "IMPORTACAO_DESABILITADA"
        | "ERRO_INTERNO";

      readonly mensagem: string;
    };

/* =========================================================
   INFORMAÇÕES PÚBLICAS DO ADAPTADOR

   Resposta administrativa para identificação
   dos importadores disponíveis.

   Não contém instâncias executáveis, credenciais
   ou configurações internas de rede.
========================================================= */

export interface InformacoesImportador {
  readonly id: string;

  readonly nome: string;

  readonly descricao: string;

  readonly versao: string;

  readonly plataformas:
    readonly PlataformaFornecedor[];

  readonly tiposIntegracao:
    readonly TipoIntegracaoFornecedor[];

  readonly capacidades:
    CapacidadesImportador;

  readonly generico: boolean;

  readonly habilitado: boolean;
}
