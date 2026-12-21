import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
} from "react";

import { useNavigate } from "react-router-dom";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  Info,
  Link2,
  LoaderCircle,
  PackagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Store,
} from "lucide-react";

import {
  criarSolicitacaoImportacao,
  importarProduto,
  consultarImportacaoProduto,
  importacaoEmProcessamento,
  importacaoPossuiDadosParaRevisao,
} from "../../../services/importacaoProdutoService";

import type {
  SolicitacaoImportacaoPorLink,
} from "../../../services/importacaoProdutoService";

import type {
  ImportacaoProdutoSolicitada,
  ResultadoImportacaoProdutoApi,
  StatusImportacao,
} from "../../../types/importacaoProduto";

/* =========================================================
   INNIGER — IMPORTAÇÃO DE PRODUTOS POR LINK

   Responsabilidades:
   - Selecionar fornecedor.
   - Receber URL do produto.
   - Solicitar importação pelo backend.
   - Preservar a chave de idempotência.
   - Consultar o resultado da importação.
   - Apresentar informações extraídas.
   - Preparar a revisão administrativa.

   Não realiza:
   - Acesso direto ao fornecedor.
   - Gravação direta no Firestore.
   - Download de imagens externas.
   - Cadastro automático.
   - Publicação automática.
   - Alterações de estoque.
========================================================= */

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface FornecedorDisponivel {
  readonly id: string;

  readonly nome: string;

  readonly dominio: string;

  readonly exemploUrl: string;

  readonly dominiosPermitidos:
    readonly string[];
}

type EstadoOperacao =
  | "ocioso"
  | "importando"
  | "consultando";

/* =========================================================
   FORNECEDORES

   Lista inicial de apresentação.

   Posteriormente será substituída pela consulta
   de fornecedores autorizados no backend.

   Esta configuração não concede autorização
   para realizar importações.
========================================================= */

const FORNECEDORES:
  readonly FornecedorDisponivel[] = [
    {
      id: "miess",

      nome: "Miess",

      dominio: "www.miess.com.br",

      exemploUrl:
        "https://www.miess.com.br/produto/p",

      dominiosPermitidos: [
        "www.miess.com.br",
        "miess.com.br",
      ],
    },
  ];

/* =========================================================
   ESTILIZAÇÃO

   Tailwind CSS diretamente no TSX.
========================================================= */

const ESTILO_CAMPO = `
  block
  w-full
  rounded-lg
  border
  border-[#CBD5E1]
  bg-white
  px-4
  py-3
  text-sm
  text-[#1A1719]
  outline-none
  transition
  placeholder:text-[#64748B]
  focus:border-[#B91F52]
  focus:ring-2
  focus:ring-[#B91F52]/20
  disabled:cursor-not-allowed
  disabled:bg-[#F1F5F9]
  disabled:text-[#64748B]
`;

const ESTILO_BOTAO_PRINCIPAL = `
  inline-flex
  min-h-12
  items-center
  justify-center
  gap-2
  rounded-lg
  bg-[#B91F52]
  px-5
  py-3
  text-sm
  font-semibold
  text-white
  transition
  hover:bg-[#9D1745]
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-[#B91F52]
  focus-visible:ring-offset-2
  disabled:cursor-not-allowed
  disabled:opacity-60
`;

const ESTILO_BOTAO_SECUNDARIO = `
  inline-flex
  min-h-12
  items-center
  justify-center
  gap-2
  rounded-lg
  border
  border-[#CBD5E1]
  bg-white
  px-5
  py-3
  text-sm
  font-semibold
  text-[#30282C]
  transition
  hover:bg-[#F8FAFC]
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-[#B91F52]
  focus-visible:ring-offset-2
  disabled:cursor-not-allowed
  disabled:opacity-60
`;

/* =========================================================
   CONFIGURAÇÃO DOS STATUS
========================================================= */

const STATUS_VISUAIS: Record<
  StatusImportacao,
  {
    titulo: string;

    descricao: string;

    estilo: string;
  }
> = {
  pendente: {
    titulo: "Pendente",

    descricao:
      "A importação está aguardando processamento.",

    estilo:
      "border-amber-200 bg-amber-50 text-amber-900",
  },

  processando: {
    titulo: "Processando",

    descricao:
      "O servidor está coletando e normalizando os dados.",

    estilo:
      "border-blue-200 bg-blue-50 text-blue-900",
  },

  concluida: {
    titulo: "Concluída",

    descricao:
      "Os dados foram extraídos e aguardam revisão administrativa.",

    estilo:
      "border-emerald-200 bg-emerald-50 text-emerald-900",
  },

  parcial: {
    titulo: "Importação parcial",

    descricao:
      "Os dados disponíveis foram extraídos. Existem informações que precisam de confirmação.",

    estilo:
      "border-amber-200 bg-amber-50 text-amber-900",
  },

  falhou: {
    titulo: "Falha na importação",

    descricao:
      "Não foi possível concluir a extração dos dados.",

    estilo:
      "border-red-200 bg-red-50 text-red-900",
  },

  cancelada: {
    titulo: "Cancelada",

    descricao:
      "A importação foi cancelada.",

    estilo:
      "border-slate-200 bg-slate-100 text-slate-800",
  },

  expirada: {
    titulo: "Expirada",

    descricao:
      "O prazo de utilização desta importação terminou.",

    estilo:
      "border-slate-200 bg-slate-100 text-slate-800",
  },
};

/* =========================================================
   FORMATAR DATA
========================================================= */

function formatarData(
  valor: string | null,
): string {
  if (!valor) {
    return "Não informado";
  }

  const data = new Date(valor);

  if (
    !Number.isFinite(data.getTime())
  ) {
    return "Não informado";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle: "short",

      timeStyle: "short",
    },
  ).format(data);
}

/* =========================================================
   FORMATAR PREÇO EXTERNO

   O preço anunciado não representa
   o custo de aquisição da Inniger.
========================================================= */

function formatarPreco(
  centavos: number | null,

  moeda: string | null,
): string {
  if (
    centavos === null ||
    moeda === null ||
    !Number.isSafeInteger(centavos) ||
    centavos < 0
  ) {
    return "Não identificado";
  }

  try {
    return new Intl.NumberFormat(
      "pt-BR",
      {
        style: "currency",

        currency: moeda,

        minimumFractionDigits: 2,

        maximumFractionDigits: 2,
      },
    ).format(centavos / 100);

  } catch {
    return "Não identificado";
  }
}

/* =========================================================
   FORMATAR DISPONIBILIDADE
========================================================= */

function formatarDisponibilidade(
  valor: string,
): string {
  switch (valor) {
    case "disponivel":
      return "Disponível no fornecedor";

    case "indisponivel":
      return "Indisponível no fornecedor";

    case "sob_encomenda":
      return "Sob encomenda";

    default:
      return "Não confirmada";
  }
}

/* =========================================================
   VALIDAR DOMÍNIO DO FORNECEDOR

   Validação auxiliar de interface.

   A autorização definitiva permanece
   exclusivamente no backend.
========================================================= */

function validarDominioFornecedor(
  valor: string,

  fornecedor: FornecedorDisponivel,
): void {
  let url: URL;

  try {
    url = new URL(valor.trim());

  } catch {
    throw new Error(
      "Informe um endereço de produto válido.",
    );
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  ) {
    throw new Error(
      "Informe um endereço HTTPS sem credenciais, fragmentos ou portas personalizadas.",
    );
  }

  const dominio =
    url.hostname.toLowerCase();

  if (
    !fornecedor.dominiosPermitidos
      .includes(dominio)
  ) {
    throw new Error(
      `O endereço informado não pertence ao fornecedor ${fornecedor.nome}.`,
    );
  }
}

/* =========================================================
   TRATAMENTO DE ERROS

   Não exibir stack traces, tokens,
   respostas HTML ou objetos internos.
========================================================= */

function obterMensagemErro(
  erro: unknown,
): string {
  if (
    erro instanceof Error &&
    erro.message.trim().length > 0
  ) {
    return erro.message
      .replace(
        // eslint-disable-next-line no-control-regex -- Remove caracteres de controle.
        /[\u0000-\u001F\u007F]/g,
        " ",
      )
      .slice(0, 500);
  }

  return (
    "Não foi possível concluir a operação. " +
    "Verifique a conexão e tente novamente."
  );
}

/* =========================================================
   COMPONENTE AUXILIAR — INFORMAÇÃO
========================================================= */

interface InformacaoProps {
  titulo: string;

  valor: string | null;
}

function Informacao({
  titulo,

  valor,
}: InformacaoProps) {
  return (
    <div
      className="
        min-w-0
        rounded-lg
        border
        border-[#E2E8F0]
        bg-[#F8FAFC]
        p-4
      "
    >
      <dt
        className="
          text-xs
          font-semibold
          uppercase
          tracking-wide
          text-[#514950]
        "
      >
        {titulo}
      </dt>

      <dd
        className="
          mt-2
          break-words
          text-sm
          font-medium
          text-[#1A1719]
        "
      >
        {valor || "Não identificado"}
      </dd>
    </div>
  );
}

/* =========================================================
   COMPONENTE PRINCIPAL
========================================================= */

export default function ImportarProduto() {
  const navigate = useNavigate();
  /* =======================================================
     ESTADOS
  ======================================================= */

  const [
    fornecedorId,

    setFornecedorId,
  ] = useState(
    FORNECEDORES[0]?.id ?? "",
  );

  const [
    urlProduto,

    setUrlProduto,
  ] = useState("");

  const [
    operacao,

    setOperacao,
  ] = useState<EstadoOperacao>(
    "ocioso",
  );

  const [
    solicitacaoEnviada,

    setSolicitacaoEnviada,
  ] =
    useState<ImportacaoProdutoSolicitada | null>(
      null,
    );

  const [
    resultado,

    setResultado,
  ] =
    useState<ResultadoImportacaoProdutoApi | null>(
      null,
    );

  const [
    erro,

    setErro,
  ] = useState<string | null>(null);

  const [
    possuiSolicitacaoPendente,

    setPossuiSolicitacaoPendente,
  ] = useState(false);

  /* =======================================================
     REFERÊNCIAS

     Impedem envios simultâneos e preservam
     a chave de idempotência durante tentativas.
  ======================================================= */

  const operacaoEmAndamento =
    useRef(false);

  const componenteAtivo =
    useRef(true);

  const solicitacaoAtual =
    useRef<SolicitacaoImportacaoPorLink | null>(
      null,
    );

  const campoUrlRef =
    useRef<HTMLInputElement>(null);

  /* =======================================================
     CICLO DE VIDA
  ======================================================= */

  useEffect(() => {
    componenteAtivo.current = true;

    return () => {
      componenteAtivo.current = false;
    };
  }, []);

  /* =======================================================
     VALORES DERIVADOS
  ======================================================= */

  const fornecedorSelecionado =
    FORNECEDORES.find(
      (fornecedor) =>
        fornecedor.id === fornecedorId,
    );

  const carregando =
    operacao !== "ocioso";

  const statusAtual =
    resultado?.status ??
    solicitacaoEnviada?.status ??
    null;

  const configuracaoStatus =
    statusAtual
      ? STATUS_VISUAIS[statusAtual]
      : null;

  const dadosImportados =
    resultado?.dados ?? null;

  const qualidade =
    resultado?.qualidade ?? null;

  const podeRevisar =
    resultado !== null &&
    importacaoPossuiDadosParaRevisao(
      resultado,
    );

  const aguardandoProcessamento =
    resultado !== null
      ? importacaoEmProcessamento(
          resultado,
        )
      : solicitacaoEnviada !== null &&
        importacaoEmProcessamento(
          solicitacaoEnviada,
        );

  const identificadorImportacao =
    resultado?.id ??
    solicitacaoEnviada?.id ??
    null;

  const formularioBloqueado =
    carregando ||
    solicitacaoEnviada !== null ||
    possuiSolicitacaoPendente;

  /* =======================================================
     CONSULTAR RESULTADO

     Não inicia uma nova importação.

     Não utiliza polling automático ilimitado.
  ======================================================= */

  async function consultarResultado(
    importacaoId: string,
  ): Promise<void> {
    const resposta =
      await consultarImportacaoProduto(
        importacaoId,
      );

    if (!componenteAtivo.current) {
      return;
    }

    setResultado(resposta);
  }

  /* =======================================================
     EXECUTAR SOLICITAÇÃO

     Em caso de falha, a solicitação original
     permanece disponível para nova tentativa.
  ======================================================= */

  async function executarSolicitacao(
    solicitacao: SolicitacaoImportacaoPorLink,
  ): Promise<void> {
    if (operacaoEmAndamento.current) {
      return;
    }

    operacaoEmAndamento.current = true;

    setOperacao("importando");

    setErro(null);

    setPossuiSolicitacaoPendente(true);

    try {
      const resposta =
        await importarProduto(
          solicitacao,
        );

      if (!componenteAtivo.current) {
        return;
      }

      setSolicitacaoEnviada(
        resposta,
      );

      setPossuiSolicitacaoPendente(
        false,
      );

      setOperacao("consultando");

      await consultarResultado(
        resposta.id,
      );

    } catch (falha) {
      if (componenteAtivo.current) {
        setErro(
          obterMensagemErro(falha),
        );
      }

    } finally {
      operacaoEmAndamento.current =
        false;

      if (componenteAtivo.current) {
        setOperacao("ocioso");
      }
    }
  }

  /* =======================================================
     ENVIAR FORMULÁRIO
  ======================================================= */

  async function handleImportar(
    evento: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    evento.preventDefault();

    if (
      operacaoEmAndamento.current ||
      solicitacaoEnviada !== null ||
      solicitacaoAtual.current !== null
    ) {
      return;
    }

    setErro(null);

    try {
      if (!fornecedorSelecionado) {
        throw new Error(
          "Selecione um fornecedor.",
        );
      }

      const url =
        urlProduto.trim();

      if (!url) {
        throw new Error(
          "Informe o link do produto.",
        );
      }

      validarDominioFornecedor(
        url,

        fornecedorSelecionado,
      );

      const solicitacao =
        criarSolicitacaoImportacao({
          url,

          fornecedorId:
            fornecedorSelecionado.id,
        });

      solicitacaoAtual.current =
        solicitacao;

      await executarSolicitacao(
        solicitacao,
      );

    } catch (falha) {
      if (componenteAtivo.current) {
        setErro(
          obterMensagemErro(falha),
        );
      }
    }
  }

  /* =======================================================
     REPETIR SOLICITAÇÃO

     Reutiliza a chave de idempotência original.

     Não cria uma nova importação automaticamente.
  ======================================================= */

  async function handleTentarNovamente():
    Promise<void> {
    if (
      operacaoEmAndamento.current ||
      solicitacaoEnviada !== null ||
      solicitacaoAtual.current === null
    ) {
      return;
    }

    await executarSolicitacao(
      solicitacaoAtual.current,
    );
  }

  /* =======================================================
     ATUALIZAR CONSULTA
  ======================================================= */

  async function handleAtualizar():
    Promise<void> {
    if (
      operacaoEmAndamento.current ||
      !identificadorImportacao
    ) {
      return;
    }

    operacaoEmAndamento.current = true;

    setOperacao("consultando");

    setErro(null);

    try {
      await consultarResultado(
        identificadorImportacao,
      );

    } catch (falha) {
      if (componenteAtivo.current) {
        setErro(
          obterMensagemErro(falha),
        );
      }

    } finally {
      operacaoEmAndamento.current =
        false;

      if (componenteAtivo.current) {
        setOperacao("ocioso");
      }
    }
  }

  /* =======================================================
     LIMPAR INTERFACE

     Não cancela nem exclui registros no backend.
  ======================================================= */

  function handleNovaImportacao(): void {
    if (operacaoEmAndamento.current) {
      return;
    }

    if (
      possuiSolicitacaoPendente ||
      aguardandoProcessamento
    ) {
      const confirmar =
        window.confirm(
          "A solicitação anterior pode continuar " +
          "existindo no servidor. Limpar esta tela " +
          "não cancela a importação. Deseja continuar?",
        );

      if (!confirmar) {
        return;
      }
    }

    solicitacaoAtual.current = null;

    setSolicitacaoEnviada(null);

    setResultado(null);

    setErro(null);

    setUrlProduto("");

    setPossuiSolicitacaoPendente(false);

    setOperacao("ocioso");
  }

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <main
      className="
        min-h-screen
        bg-[#F1F5F9]
        px-4
        py-6
        text-[#1A1719]
        sm:px-6
        lg:px-8
        lg:py-8
      "
    >
      <div
        className="
          mx-auto
          max-w-7xl
          space-y-6
        "
      >
        {/* ===============================================
            CABEÇALHO
        =============================================== */}

        <header
          className="
            flex
            flex-col
            gap-4
            sm:flex-row
            sm:items-center
            sm:justify-between
          "
        >
          <div
            className="
              flex
              items-start
              gap-4
            "
          >
            <div
              className="
                flex
                h-14
                w-14
                shrink-0
                items-center
                justify-center
                rounded-xl
                border
                border-[#FBCFE8]
                bg-[#FCE7F3]
                text-[#B91F52]
              "
            >
              <PackagePlus
                size={28}
                aria-hidden="true"
              />
            </div>

            <div>
              <p
                className="
                  mb-1
                  text-xs
                  font-semibold
                  uppercase
                  tracking-widest
                  text-[#B91F52]
                "
              >
                Gestão de produtos
              </p>

              <h1
                className="
                  text-2xl
                  font-bold
                  tracking-tight
                  text-[#1A1719]
                  sm:text-3xl
                "
              >
                Importar produto
              </h1>

              <p
                className="
                  mt-2
                  text-sm
                  leading-relaxed
                  text-[#514950]
                "
              >
                Importe informações de produtos
                diretamente dos fornecedores
                autorizados.
              </p>
            </div>
          </div>

          <span
            className="
              inline-flex
              w-fit
              items-center
              gap-2
              rounded-full
              border
              border-emerald-200
              bg-emerald-50
              px-3
              py-2
              text-xs
              font-semibold
              text-emerald-800
            "
          >
            <ShieldCheck
              size={15}
              aria-hidden="true"
            />

            Operação administrativa
          </span>
        </header>

        {/* ===============================================
            MENSAGEM DE ERRO
        =============================================== */}

        {erro && (
          <div
            role="alert"
            className="
              flex
              items-start
              gap-3
              rounded-xl
              border
              border-red-200
              bg-red-50
              p-4
              text-red-900
            "
          >
            <AlertCircle
              size={22}
              className="shrink-0"
              aria-hidden="true"
            />

            <div className="min-w-0">
              <h2
                className="
                  text-sm
                  font-semibold
                "
              >
                Não foi possível concluir
                a operação
              </h2>

              <p
                className="
                  mt-1
                  break-words
                  text-sm
                  leading-relaxed
                "
              >
                {erro}
              </p>
            </div>
          </div>
        )}

        {/* ===============================================
            ÁREA PRINCIPAL
        =============================================== */}

        <div
          className="
            grid
            grid-cols-1
            items-start
            gap-6
            xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]
          "
        >
          {/* =============================================
              FORMULÁRIO
          ============================================= */}

          <section
            className="
              overflow-hidden
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              shadow-sm
            "
          >
            <div
              className="
                flex
                items-center
                gap-3
                border-b
                border-[#E2E8F0]
                bg-[#F8FAFC]
                px-5
                py-4
                sm:px-6
              "
            >
              <Store
                size={22}
                className="text-[#B91F52]"
                aria-hidden="true"
              />

              <div>
                <h2
                  className="
                    font-semibold
                    text-[#1A1719]
                  "
                >
                  Dados da importação
                </h2>

                <p
                  className="
                    mt-1
                    text-xs
                    text-[#514950]
                  "
                >
                  Selecione o fornecedor e
                  informe o link do produto.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleImportar}
              aria-busy={carregando}
              className="
                space-y-6
                p-5
                sm:p-6
              "
            >
              <fieldset
                disabled={formularioBloqueado}
                className="space-y-6"
              >
                {/* FORNECEDOR */}

                <div>
                  <label
                    htmlFor="fornecedor-importacao"
                    className="
                      mb-2
                      block
                      text-sm
                      font-semibold
                      text-[#30282C]
                    "
                  >
                    Fornecedor

                    <span
                      className="
                        ml-1
                        text-[#B91F52]
                      "
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </label>

                  <select
                    id="fornecedor-importacao"
                    value={fornecedorId}
                    onChange={(evento) => {
                      setFornecedorId(
                        evento.target.value,
                      );

                      setUrlProduto("");

                      setErro(null);
                    }}
                    required
                    className={ESTILO_CAMPO}
                  >
                    <option value="">
                      Selecione um fornecedor
                    </option>

                    {FORNECEDORES.map(
                      (fornecedor) => (
                        <option
                          key={fornecedor.id}
                          value={fornecedor.id}
                        >
                          {fornecedor.nome}
                        </option>
                      ),
                    )}
                  </select>

                  {fornecedorSelecionado && (
                    <p
                      className="
                        mt-2
                        break-all
                        text-xs
                        text-[#514950]
                      "
                    >
                      Domínio esperado:{" "}

                      <span
                        className="
                          font-medium
                          text-[#30282C]
                        "
                      >
                        {
                          fornecedorSelecionado
                            .dominio
                        }
                      </span>
                    </p>
                  )}
                </div>

                {/* URL DO PRODUTO */}

                <div>
                  <label
                    htmlFor="url-produto-importacao"
                    className="
                      mb-2
                      block
                      text-sm
                      font-semibold
                      text-[#30282C]
                    "
                  >
                    Link do produto

                    <span
                      className="
                        ml-1
                        text-[#B91F52]
                      "
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </label>

                  <div className="relative">
                    <Link2
                      size={19}
                      aria-hidden="true"
                      className="
                        pointer-events-none
                        absolute
                        left-4
                        top-1/2
                        -translate-y-1/2
                        text-[#64748B]
                      "
                    />

                    <input
                      ref={campoUrlRef}
                      id="url-produto-importacao"
                      type="url"
                      inputMode="url"
                      value={urlProduto}
                      onChange={(evento) => {
                        setUrlProduto(
                          evento.target.value,
                        );

                        setErro(null);
                      }}
                      placeholder={
                        fornecedorSelecionado
                          ?.exemploUrl ??
                        "https://"
                      }
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={2048}
                      required
                      aria-describedby="ajuda-url-importacao"
                      className={
                        `${ESTILO_CAMPO} pl-12`
                      }
                    />
                  </div>

                  <div
                    className="
                      mt-2
                      flex
                      flex-wrap
                      justify-between
                      gap-2
                      text-xs
                      text-[#514950]
                    "
                  >
                    <p id="ajuda-url-importacao">
                      Cole o endereço completo
                      da página do produto.
                    </p>

                    <span>
                      {urlProduto.length}/2048
                    </span>
                  </div>
                </div>

                {/* INFORMAÇÃO SOBRE PREÇOS */}

                <div
                  className="
                    flex
                    items-start
                    gap-3
                    rounded-lg
                    border
                    border-blue-200
                    bg-blue-50
                    p-4
                    text-blue-900
                  "
                >
                  <Info
                    size={19}
                    className="shrink-0"
                    aria-hidden="true"
                  />

                  <p
                    className="
                      text-sm
                      leading-relaxed
                    "
                  >
                    Os preços encontrados no
                    fornecedor serão tratados
                    como referências externas.
                    Eles não definirão
                    automaticamente o custo
                    de aquisição ou o preço
                    de venda da Inniger.
                  </p>
                </div>
              </fieldset>

              {/* BOTÕES */}

              <div
                className="
                  flex
                  flex-col
                  gap-3
                  border-t
                  border-[#E2E8F0]
                  pt-5
                  sm:flex-row
                  sm:flex-wrap
                "
              >
                {!solicitacaoEnviada &&
                  !possuiSolicitacaoPendente && (
                    <button
                      type="submit"
                      disabled={
                        carregando ||
                        !urlProduto.trim() ||
                        !fornecedorSelecionado
                      }
                      className={
                        ESTILO_BOTAO_PRINCIPAL
                      }
                    >
                      <Download
                        size={18}
                        aria-hidden="true"
                      />

                      Importar produto
                    </button>
                  )}

                {possuiSolicitacaoPendente &&
                  !solicitacaoEnviada && (
                    <button
                      type="button"
                      onClick={
                        handleTentarNovamente
                      }
                      disabled={carregando}
                      className={
                        ESTILO_BOTAO_PRINCIPAL
                      }
                    >
                      {carregando ? (
                        <LoaderCircle
                          size={18}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <RefreshCw
                          size={18}
                          aria-hidden="true"
                        />
                      )}

                      {carregando
                        ? "Importando..."
                        : "Tentar novamente"}
                    </button>
                  )}

                {identificadorImportacao && (
                  <button
                    type="button"
                    onClick={handleAtualizar}
                    disabled={carregando}
                    className={
                      ESTILO_BOTAO_PRINCIPAL
                    }
                  >
                    {carregando ? (
                      <LoaderCircle
                        size={18}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <RefreshCw
                        size={18}
                        aria-hidden="true"
                      />
                    )}

                    {carregando
                      ? "Consultando..."
                      : "Atualizar resultado"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={
                    handleNovaImportacao
                  }
                  disabled={carregando}
                  className={
                    ESTILO_BOTAO_SECUNDARIO
                  }
                >
                  <RotateCcw
                    size={18}
                    aria-hidden="true"
                  />

                  {solicitacaoEnviada ||
                  possuiSolicitacaoPendente
                    ? "Nova importação"
                    : "Limpar campos"}
                </button>
              </div>
            </form>
          </section>

          {/* =============================================
              PAINEL LATERAL
          ============================================= */}

          <aside
            className="
              space-y-5
            "
          >
            <section
              className="
                rounded-xl
                border
                border-[#E2E8F0]
                bg-white
                p-5
                shadow-sm
              "
            >
              <div
                className="
                  flex
                  items-center
                  gap-3
                "
              >
                <ShieldCheck
                  size={24}
                  className="text-[#B91F52]"
                  aria-hidden="true"
                />

                <h2
                  className="
                    font-semibold
                    text-[#1A1719]
                  "
                >
                  Importação segura
                </h2>
              </div>

              <p
                className="
                  mt-3
                  text-sm
                  leading-relaxed
                  text-[#514950]
                "
              >
                A importação é processada
                pelo servidor e depende das
                permissões administrativas
                e da autorização do fornecedor.
              </p>

              <ul
                className="
                  mt-5
                  space-y-4
                "
              >
                {[
                  "Validação do fornecedor",

                  "Extração controlada dos dados",

                  "Registro de auditoria no backend",

                  "Revisão administrativa obrigatória",

                  "Nenhuma publicação automática",
                ].map((item) => (
                  <li
                    key={item}
                    className="
                      flex
                      items-start
                      gap-2
                      text-sm
                      text-[#30282C]
                    "
                  >
                    <CheckCircle2
                      size={17}
                      className="
                        mt-0.5
                        shrink-0
                        text-emerald-700
                      "
                      aria-hidden="true"
                    />

                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {/* ETAPAS */}

            <section
              className="
                rounded-xl
                border
                border-[#E2E8F0]
                bg-white
                p-5
                shadow-sm
              "
            >
              <h2
                className="
                  font-semibold
                  text-[#1A1719]
                "
              >
                Etapas da importação
              </h2>

              <ol
                className="
                  mt-5
                  space-y-5
                "
              >
                {[
                  {
                    titulo: "Informar o link",

                    descricao:
                      "Selecionar o fornecedor e a página do produto.",
                  },

                  {
                    titulo: "Extrair informações",

                    descricao:
                      "O servidor coleta e normaliza os dados.",
                  },

                  {
                    titulo: "Revisar os dados",

                    descricao:
                      "Confirmar as informações antes do cadastro.",
                  },

                  {
                    titulo: "Cadastrar produto",

                    descricao:
                      "Criar um rascunho após a aprovação administrativa.",
                  },
                ].map((etapa, indice) => (
                  <li
                    key={etapa.titulo}
                    className="
                      flex
                      items-start
                      gap-3
                    "
                  >
                    <span
                      className="
                        flex
                        h-8
                        w-8
                        shrink-0
                        items-center
                        justify-center
                        rounded-full
                        bg-[#FCE7F3]
                        text-sm
                        font-bold
                        text-[#9D1745]
                      "
                    >
                      {indice + 1}
                    </span>

                    <div>
                      <h3
                        className="
                          text-sm
                          font-semibold
                          text-[#1A1719]
                        "
                      >
                        {etapa.titulo}
                      </h3>

                      <p
                        className="
                          mt-1
                          text-xs
                          leading-relaxed
                          text-[#514950]
                        "
                      >
                        {etapa.descricao}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>

        {/* ===============================================
            CARREGAMENTO
        =============================================== */}

        {carregando && (
          <section
            role="status"
            aria-live="polite"
            className="
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              p-6
              shadow-sm
            "
          >
            <div
              className="
                flex
                items-start
                gap-4
              "
            >
              <LoaderCircle
                size={30}
                className="
                  shrink-0
                  animate-spin
                  text-[#B91F52]
                "
                aria-hidden="true"
              />

              <div>
                <h2
                  className="
                    font-semibold
                    text-[#1A1719]
                  "
                >
                  {operacao === "importando"
                    ? "Importando informações"
                    : "Consultando importação"}
                </h2>

                <p
                  className="
                    mt-2
                    text-sm
                    leading-relaxed
                    text-[#514950]
                  "
                >
                  Aguarde enquanto o servidor
                  processa a solicitação.
                  Não é necessário enviar
                  novamente o formulário.
                </p>
              </div>
            </div>

            <div
              className="
                mt-5
                h-2
                overflow-hidden
                rounded-full
                bg-[#FCE7F3]
              "
              aria-hidden="true"
            >
              <div
                className="
                  h-full
                  w-full
                  animate-pulse
                  rounded-full
                  bg-[#B91F52]/70
                "
              />
            </div>
          </section>
        )}

        {/* ===============================================
            STATUS DA IMPORTAÇÃO
        =============================================== */}

        {configuracaoStatus && (
          <section
            aria-live="polite"
            className="
              overflow-hidden
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              shadow-sm
            "
          >
            <div
              className="
                flex
                items-center
                gap-3
                border-b
                border-[#E2E8F0]
                bg-[#F8FAFC]
                p-5
              "
            >
              <FileText
                size={22}
                className="text-[#B91F52]"
                aria-hidden="true"
              />

              <h2
                className="
                  font-semibold
                  text-[#1A1719]
                "
              >
                Resultado da importação
              </h2>
            </div>

            <div
              className="
                space-y-5
                p-5
                sm:p-6
              "
            >
              <div
                className={
                  `flex items-start gap-3
                   rounded-lg border p-4
                   ${configuracaoStatus.estilo}`
                }
              >
                {aguardandoProcessamento ? (
                  <Clock3
                    size={22}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                ) : statusAtual ===
                    "concluida" ? (
                  <CheckCircle2
                    size={22}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <Info
                    size={22}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                )}

                <div>
                  <h3
                    className="
                      text-sm
                      font-semibold
                    "
                  >
                    {configuracaoStatus.titulo}
                  </h3>

                  <p
                    className="
                      mt-1
                      text-sm
                      leading-relaxed
                    "
                  >
                    {
                      configuracaoStatus
                        .descricao
                    }
                  </p>
                </div>
              </div>

              <dl
                className="
                  grid
                  grid-cols-1
                  gap-3
                  sm:grid-cols-2
                  lg:grid-cols-3
                "
              >
                <Informacao
                  titulo="Identificador"
                  valor={
                    identificadorImportacao
                  }
                />

                <Informacao
                  titulo="Fornecedor"
                  valor={
                    fornecedorSelecionado
                      ?.nome ?? fornecedorId
                  }
                />

                <Informacao
                  titulo="Solicitado em"
                  valor={formatarData(
                    resultado?.criadoEm ??
                    solicitacaoEnviada
                      ?.criadoEm ??
                    null,
                  )}
                />

                <Informacao
                  titulo="Concluído em"
                  valor={formatarData(
                    resultado?.concluidoEm ??
                    null,
                  )}
                />

                <Informacao
                  titulo="Validade da importação"
                  valor={formatarData(
                    resultado?.expiraEm ??
                    null,
                  )}
                />

                <Informacao
                  titulo="Versão"
                  valor={String(
                    resultado?.versao ??
                    solicitacaoEnviada
                      ?.versao ??
                    1,
                  )}
                />
              </dl>

              {aguardandoProcessamento && (
                <p
                  className="
                    text-sm
                    leading-relaxed
                    text-[#514950]
                  "
                >
                  Utilize o botão Atualizar
                  resultado para consultar
                  o processamento sem criar
                  uma nova solicitação.
                </p>
              )}

              {resultado?.erro && (
                <div
                  role="alert"
                  className="
                    rounded-lg
                    border
                    border-red-200
                    bg-red-50
                    p-4
                    text-red-900
                  "
                >
                  <p
                    className="
                      text-sm
                      font-semibold
                    "
                  >
                    {resultado.erro.codigo}
                  </p>

                  <p
                    className="
                      mt-2
                      break-words
                      text-sm
                    "
                  >
                    {
                      resultado.erro.mensagem
                    }
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ===============================================
            PRÉVIA DOS DADOS IMPORTADOS
        =============================================== */}

        {dadosImportados && (
          <section
            className="
              overflow-hidden
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              shadow-sm
            "
          >
            <div
              className="
                flex
                items-center
                gap-3
                border-b
                border-[#E2E8F0]
                bg-[#F8FAFC]
                p-5
              "
            >
              <PackagePlus
                size={22}
                className="text-[#B91F52]"
                aria-hidden="true"
              />

              <div>
                <h2
                  className="
                    font-semibold
                    text-[#1A1719]
                  "
                >
                  Prévia do produto
                </h2>

                <p
                  className="
                    mt-1
                    text-xs
                    text-[#514950]
                  "
                >
                  Informações extraídas,
                  ainda não cadastradas.
                </p>
              </div>
            </div>

            <div
              className="
                space-y-6
                p-5
                sm:p-6
              "
            >
              <div>
                <p
                  className="
                    text-xs
                    font-semibold
                    uppercase
                    tracking-wide
                    text-[#B91F52]
                  "
                >
                  Produto identificado
                </p>

                <h3
                  className="
                    mt-2
                    break-words
                    text-xl
                    font-bold
                    text-[#1A1719]
                  "
                >
                  {
                    dadosImportados
                      .identificacao.nome ??
                    "Nome não identificado"
                  }
                </h3>

                {dadosImportados
                  .descricao.curta && (
                    <p
                      className="
                        mt-3
                        whitespace-pre-wrap
                        break-words
                        text-sm
                        leading-relaxed
                        text-[#514950]
                      "
                    >
                      {
                        dadosImportados
                          .descricao.curta
                      }
                    </p>
                  )}
              </div>

              <dl
                className="
                  grid
                  grid-cols-1
                  gap-3
                  sm:grid-cols-2
                  lg:grid-cols-3
                "
              >
                <Informacao
                  titulo="SKU do fornecedor"
                  valor={
                    dadosImportados
                      .identificacao.skuExterno
                  }
                />

                <Informacao
                  titulo="Código de barras"
                  valor={
                    dadosImportados
                      .identificacao.gtin
                  }
                />

                <Informacao
                  titulo="Marca"
                  valor={
                    dadosImportados
                      .identificacao.marca
                  }
                />

                <Informacao
                  titulo="Fabricante"
                  valor={
                    dadosImportados
                      .identificacao.fabricante
                  }
                />

                <Informacao
                  titulo="Categoria externa"
                  valor={
                    dadosImportados
                      .classificacao.categoria
                  }
                />

                <Informacao
                  titulo="Material"
                  valor={
                    dadosImportados
                      .fichaTecnica.material
                  }
                />

                <Informacao
                  titulo="Preço anunciado"
                  valor={formatarPreco(
                    dadosImportados
                      .precificacao
                      .precoAnunciadoCentavos,

                    dadosImportados
                      .precificacao.moeda,
                  )}
                />

                <Informacao
                  titulo="Disponibilidade"
                  valor={
                    formatarDisponibilidade(
                      dadosImportados
                        .disponibilidade.status,
                    )
                  }
                />

                <Informacao
                  titulo="Referências de mídia"
                  valor={String(
                    dadosImportados
                      .midias.length,
                  )}
                />
              </dl>

              {/* DESCRIÇÃO COMPLETA */}

              {dadosImportados
                .descricao.completa && (
                  <div
                    className="
                      rounded-lg
                      border
                      border-[#E2E8F0]
                      p-4
                    "
                  >
                    <h3
                      className="
                        text-sm
                        font-semibold
                        text-[#1A1719]
                      "
                    >
                      Descrição extraída
                    </h3>

                    <div
                      className="
                        mt-3
                        max-h-72
                        overflow-y-auto
                        whitespace-pre-wrap
                        break-words
                        text-sm
                        leading-relaxed
                        text-[#514950]
                      "
                    >
                      {
                        dadosImportados
                          .descricao.completa
                      }
                    </div>
                  </div>
                )}

              {/* MÍDIAS */}

              {dadosImportados
                .midias.length > 0 && (
                  <div
                    className="
                      flex
                      items-start
                      gap-3
                      rounded-lg
                      border
                      border-amber-200
                      bg-amber-50
                      p-4
                      text-amber-900
                    "
                  >
                    <Info
                      size={20}
                      className="shrink-0"
                      aria-hidden="true"
                    />

                    <div>
                      <h3
                        className="
                          text-sm
                          font-semibold
                        "
                      >
                        Mídias pendentes
                        de validação
                      </h3>

                      <p
                        className="
                          mt-1
                          text-sm
                          leading-relaxed
                        "
                      >
                        Foram identificadas{" "}
                        {
                          dadosImportados
                            .midias.length
                        }{" "}
                        referências de mídia.
                        As imagens externas
                        não serão carregadas
                        automaticamente nesta
                        etapa.
                      </p>
                    </div>
                  </div>
                )}
            </div>
          </section>
        )}

        {/* ===============================================
            QUALIDADE DA IMPORTAÇÃO
        =============================================== */}

        {qualidade && (
          <section
            className="
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              p-5
              shadow-sm
              sm:p-6
            "
          >
            <h2
              className="
                font-semibold
                text-[#1A1719]
              "
            >
              Qualidade da importação
            </h2>

            <div
              className="
                mt-5
                flex
                items-center
                justify-between
                gap-4
              "
            >
              <span
                className="
                  text-sm
                  font-medium
                  text-[#514950]
                "
              >
                Completude dos campos
                avaliados
              </span>

              <span
                className="
                  text-2xl
                  font-bold
                  text-[#B91F52]
                "
              >
                {
                  qualidade
                    .completudePercentual
                }%
              </span>
            </div>

            <div
              role="progressbar"
              aria-label="Completude dos campos avaliados"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                qualidade
                  .completudePercentual
              }
              className="
                mt-3
                h-3
                overflow-hidden
                rounded-full
                bg-[#FCE7F3]
              "
            >
              <div
                className="
                  h-full
                  rounded-full
                  bg-[#B91F52]
                  transition-all
                "
                style={{
                  width:
                    `${Math.max(
                      0,

                      Math.min(
                        100,

                        qualidade
                          .completudePercentual,
                      ),
                    )}%`,
                }}
              />
            </div>

            <dl
              className="
                mt-5
                grid
                grid-cols-2
                gap-3
                lg:grid-cols-4
              "
            >
              <Informacao
                titulo="Avaliados"
                valor={String(
                  qualidade.camposAvaliados,
                )}
              />

              <Informacao
                titulo="Normalizados"
                valor={String(
                  qualidade.camposNormalizados,
                )}
              />

              <Informacao
                titulo="Ausentes"
                valor={String(
                  qualidade.camposAusentes,
                )}
              />

              <Informacao
                titulo="Conflitantes"
                valor={String(
                  qualidade.camposConflitantes,
                )}
              />
            </dl>

            <p
              className="
                mt-4
                text-xs
                leading-relaxed
                text-[#514950]
              "
            >
              Este indicador representa a
              completude dos campos avaliados
              pelo importador. Não representa
              aprovação para cadastro ou
              publicação.
            </p>

            {qualidade
              .camposObrigatoriosPendentes
              .length > 0 && (
                <div
                  className="
                    mt-5
                    rounded-lg
                    border
                    border-amber-200
                    bg-amber-50
                    p-4
                    text-amber-900
                  "
                >
                  <h3
                    className="
                      text-sm
                      font-semibold
                    "
                  >
                    Campos pendentes
                  </h3>

                  <ul
                    className="
                      mt-3
                      list-disc
                      space-y-2
                      pl-5
                      text-sm
                    "
                  >
                    {qualidade
                      .camposObrigatoriosPendentes
                      .map((campo, indice) => (
                        <li
                          key={
                            `${campo}-${indice}`
                          }
                          className="break-words"
                        >
                          {campo}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
          </section>
        )}

        {/* ===============================================
            AVISOS DA IMPORTAÇÃO
        =============================================== */}

        {resultado &&
          resultado.avisos.length > 0 && (
            <section
              className="
                rounded-xl
                border
                border-[#E2E8F0]
                bg-white
                p-5
                shadow-sm
                sm:p-6
              "
            >
              <div
                className="
                  flex
                  items-center
                  gap-3
                "
              >
                <AlertCircle
                  size={22}
                  className="text-amber-700"
                  aria-hidden="true"
                />

                <h2
                  className="
                    font-semibold
                    text-[#1A1719]
                  "
                >
                  Avisos da importação

                  <span
                    className="
                      ml-2
                      text-sm
                      text-[#514950]
                    "
                  >
                    ({resultado.avisos.length})
                  </span>
                </h2>
              </div>

              <div
                className="
                  mt-5
                  max-h-96
                  space-y-3
                  overflow-y-auto
                "
              >
                {resultado.avisos.map(
                  (aviso, indice) => (
                    <div
                      key={
                        `${aviso.codigo}-${indice}`
                      }
                      className="
                        rounded-lg
                        border
                        border-[#E2E8F0]
                        bg-[#F8FAFC]
                        p-4
                      "
                    >
                      <div
                        className="
                          flex
                          flex-wrap
                          items-center
                          gap-2
                        "
                      >
                        <p
                          className="
                            break-all
                            text-xs
                            font-semibold
                            text-[#30282C]
                          "
                        >
                          {aviso.codigo}
                        </p>

                        {aviso.exigeRevisao && (
                          <span
                            className="
                              rounded-full
                              bg-amber-100
                              px-2
                              py-1
                              text-xs
                              font-medium
                              text-amber-900
                            "
                          >
                            Revisão necessária
                          </span>
                        )}
                      </div>

                      <p
                        className="
                          mt-2
                          break-words
                          text-sm
                          leading-relaxed
                          text-[#514950]
                        "
                      >
                        {aviso.mensagem}
                      </p>

                      {aviso.campo && (
                        <p
                          className="
                            mt-2
                            break-all
                            text-xs
                            text-[#514950]
                          "
                        >
                          Campo: {aviso.campo}
                        </p>
                      )}
                    </div>
                  ),
                )}
              </div>
            </section>
          )}

        {/* ===============================================
            PRÓXIMA ETAPA — REVISÃO

            Navegação para a revisão administrativa.
        =============================================== */}

        {podeRevisar && (
          <section
            className="
              rounded-xl
              border
              border-[#E2E8F0]
              bg-white
              p-5
              shadow-sm
              sm:p-6
            "
          >
            <div
              className="
                flex
                flex-col
                gap-4
                sm:flex-row
                sm:items-center
                sm:justify-between
              "
            >
              <div
                className="
                  flex
                  items-start
                  gap-3
                "
              >
                <CheckCircle2
                  size={25}
                  className="
                    shrink-0
                    text-emerald-700
                  "
                  aria-hidden="true"
                />

                <div>
                  <h2
                    className="
                      font-semibold
                      text-[#1A1719]
                    "
                  >
                    Dados disponíveis
                    para revisão
                  </h2>

                  <p
                    className="
                      mt-2
                      text-sm
                      leading-relaxed
                      text-[#514950]
                    "
                  >
                    A importação possui
                    informações que poderão
                    ser revisadas antes da
                    confirmação do cadastro.
                  </p>

                  <p
                    className="
                      mt-2
                      text-xs
                      font-medium
                      text-[#514950]
                    "
                  >
                    Confira os dados e complete as informações
                    comerciais antes de confirmar o cadastro.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={carregando || !podeRevisar || !resultado?.id}
                onClick={() => {
                  if (carregando || operacaoEmAndamento.current || !podeRevisar || !resultado?.id) {
                    return;
                  }

                  navigate(
                    `/admin/produtos/importar/${encodeURIComponent(resultado.id)}/revisar`,
                  );
                }}
                className={
                  `${ESTILO_BOTAO_PRINCIPAL}
                   shrink-0`
                }
              >
                Revisar produto

                <ArrowRight
                  size={18}
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>
        )}

        {/* ===============================================
            RODAPÉ INFORMATIVO
        =============================================== */}

        <footer
          className="
            border-t
            border-[#CBD5E1]
            py-4
            text-center
            text-xs
            leading-relaxed
            text-[#514950]
          "
        >
          Inniger — Gestão administrativa
          de produtos e fornecedores.
        </footer>
      </div>
    </main>
  );
}