import {
  useEffect,
  useState,
  useRef,
} from "react";

import type {
  FormEvent,
  ReactNode,
} from "react";

import {
  Link,
  useParams,
} from "react-router-dom";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileText,
  Info,
  LoaderCircle,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Tag,
} from "lucide-react";

import {
  consultarImportacaoProduto,
  confirmarCadastroImportado,
  importacaoPossuiDadosParaRevisao,
} from "../../../services/importacaoProdutoService";

import type {
  DadosProdutoImportado,
  ProdutoImportadoCadastrado,
  ResultadoImportacaoProdutoApi,
} from "../../../types/importacaoProduto";

import type { NovoProduto } from "../../../types/produto";

/* =========================================================
   INNIGER — REVISÃO DE PRODUTO IMPORTADO

   Responsabilidades:
   - Consultar a importação pelo identificador.
   - Conferir informações do fornecedor.
   - Permitir correções administrativas.
   - Definir informações comerciais internas.
   - Identificar campos pendentes.
   - Preparar os dados para confirmação.

   Não realiza:
   - Cadastro direto no Firestore.
   - Publicação de produtos.
   - Download de mídias externas.
   - Alterações de estoque.
   - Confirmação definitiva sem backend.
========================================================= */

/* =========================================================
   ESTILIZAÇÃO
========================================================= */

const ESTILO_CAMPO = `
  block w-full rounded-lg border border-[#CBD5E1]
  bg-white px-4 py-3 text-sm text-[#1A1719]
  outline-none transition
  placeholder:text-[#64748B]
  focus:border-[#B91F52]
  focus:ring-2 focus:ring-[#B91F52]/20
  disabled:cursor-not-allowed
  disabled:bg-[#F1F5F9]
`;

const ESTILO_BOTAO_PRINCIPAL = `
  inline-flex min-h-12 items-center justify-center
  gap-2 rounded-lg bg-[#B91F52] px-5 py-3
  text-sm font-semibold text-white transition
  hover:bg-[#9D1745]
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-[#B91F52]
  focus-visible:ring-offset-2
  disabled:cursor-not-allowed
  disabled:opacity-60
`;

const ESTILO_BOTAO_SECUNDARIO = `
  inline-flex min-h-12 items-center justify-center
  gap-2 rounded-lg border border-[#CBD5E1]
  bg-white px-5 py-3 text-sm font-semibold
  text-[#30282C] transition hover:bg-[#F8FAFC]
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-[#B91F52]
  focus-visible:ring-offset-2
  disabled:cursor-not-allowed
  disabled:opacity-60
`;

/* =========================================================
   TIPOS INTERNOS
========================================================= */

interface FormularioRevisao {
  nome: string;

  skuInterno: string;

  slug: string;

  gtin: string;

  marca: string;

  fabricante: string;

  modelo: string;

  adulto: boolean;

  descricaoCurta: string;

  descricaoCompleta: string;

  beneficios: string;

  caracteristicas: string;

  modoDeUso: string;

  composicao: string;

  precaucoes: string;

  material: string;

  conteudoEmbalagem: string;

  paisOrigem: string;

  custoAquisicao: string;

  precoVenda: string;

  precoPromocional: string;

  tituloSeo: string;

  descricaoSeo: string;

  palavrasChave: string;

  observacao: string;
}

type CampoTexto = Exclude<
  keyof FormularioRevisao,
  "adulto"
>;

interface ErroValidacao {
  campo: string;

  mensagem: string;
}

/* =========================================================
   GERAR SLUG
========================================================= */

function gerarSlug(
  valor: string,
): string {
  return valor
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");
}

/* =========================================================
   CONVERTER VALOR MONETÁRIO

   Trabalha com centavos inteiros.
   Não utiliza arredondamento de ponto flutuante.
========================================================= */

function converterCentavos(
  valor: string,
): number | null {
  const texto = valor.trim();

  if (!texto) {
    return null;
  }

  if (
    !/^\d{1,12}(?:[.,]\d{1,2})?$/.test(
      texto,
    )
  ) {
    return null;
  }

  const [
    reais,
    centavos = "",
  ] = texto
    .replace(",", ".")
    .split(".");

  const resultado = Number(
    reais + centavos.padEnd(2, "0"),
  );

  return Number.isSafeInteger(resultado)
    ? resultado
    : null;
}

/* =========================================================
   FORMATAR PREÇO EXTERNO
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
   CRIAR FORMULÁRIO A PARTIR DA IMPORTAÇÃO

   SKU externo não é convertido automaticamente
   em SKU interno.

   Preços externos não são convertidos em custos
   ou preços de venda internos.
========================================================= */

function criarFormulario(
  dados: DadosProdutoImportado,
): FormularioRevisao {
  return {
    nome:
      dados.identificacao.nome ?? "",

    skuInterno: "",

    slug:
      gerarSlug(
        dados.identificacao.nome ?? "",
      ),

    gtin:
      dados.identificacao.gtin ?? "",

    marca:
      dados.identificacao.marca ?? "",

    fabricante:
      dados.identificacao.fabricante ?? "",

    modelo:
      dados.identificacao.modelo ?? "",

    adulto:
      dados.classificacao.adulto ?? true,

    descricaoCurta:
      dados.descricao.curta ?? "",

    descricaoCompleta:
      dados.descricao.completa ?? "",

    beneficios:
      dados.descricao.beneficios.join("\n"),

    caracteristicas:
      dados.descricao.caracteristicas.join("\n"),

    modoDeUso:
      dados.descricao.modoDeUso ?? "",

    composicao:
      dados.descricao.composicao ?? "",

    precaucoes:
      dados.descricao.precaucoes.join("\n"),

    material:
      dados.fichaTecnica.material ?? "",

    conteudoEmbalagem:
      dados.fichaTecnica.conteudo ?? "",

    paisOrigem:
      dados.fichaTecnica.paisOrigem ?? "",

    custoAquisicao: "",

    precoVenda: "",

    precoPromocional: "",

    tituloSeo:
      dados.seo.titulo ?? "",

    descricaoSeo:
      dados.seo.descricao ?? "",

    palavrasChave:
      dados.seo.palavrasChave.join(", "),

    observacao: "",
  };
}

/* =========================================================
   VALIDAR FORMULÁRIO

   Validação preliminar da interface.

   O backend deverá validar novamente todos
   os campos antes da confirmação definitiva.
========================================================= */

function validarFormulario(
  formulario: FormularioRevisao,
): ErroValidacao[] {
  const erros: ErroValidacao[] = [];

  function adicionar(
    campo: string,
    mensagem: string,
  ): void {
    erros.push({
      campo,
      mensagem,
    });
  }

  if (!formulario.nome.trim()) {
    adicionar(
      "nome",
      "Informe o nome do produto.",
    );
  }

  if (
    !/^[A-Z0-9_-]{1,100}$/.test(
      formulario.skuInterno.trim(),
    )
  ) {
    adicionar(
      "skuInterno",
      "Informe um SKU interno válido, com até 100 caracteres.",
    );
  }

  if (
    formulario.slug.length > 180 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(
      formulario.slug,
    )
  ) {
    adicionar(
      "slug",
      "Informe um slug válido.",
    );
  }

  if (
    formulario.gtin.trim() &&
    !/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(
      formulario.gtin.trim(),
    )
  ) {
    adicionar(
      "gtin",
      "O GTIN deve conter 8, 12, 13 ou 14 dígitos.",
    );
  }

  if (!formulario.descricaoCurta.trim()) {
    adicionar(
      "descricaoCurta",
      "Informe a descrição curta.",
    );
  }

  if (!formulario.descricaoCompleta.trim()) {
    adicionar(
      "descricaoCompleta",
      "Informe a descrição completa.",
    );
  }

  const camposMonetarios = [
    {
      campo: "custoAquisicao",
      valor: formulario.custoAquisicao,
      titulo: "Custo de aquisição",
    },
    {
      campo: "precoVenda",
      valor: formulario.precoVenda,
      titulo: "Preço de venda",
    },
    {
      campo: "precoPromocional",
      valor: formulario.precoPromocional,
      titulo: "Preço promocional",
    },
  ];

  for (const item of camposMonetarios) {
    if (
      item.valor.trim() &&
      converterCentavos(item.valor) === null
    ) {
      adicionar(
        item.campo,
        `${item.titulo}: informe um valor monetário válido.`,
      );
    }
  }

  const precoVenda =
    converterCentavos(
      formulario.precoVenda,
    );

  const precoPromocional =
    converterCentavos(
      formulario.precoPromocional,
    );

  if (
    precoVenda !== null &&
    precoVenda <= 0
  ) {
    adicionar(
      "precoVenda",
      "O preço de venda deve ser maior que zero.",
    );
  }

  if (
    precoPromocional !== null &&
    (
      precoVenda === null ||
      precoPromocional <= 0 ||
      precoPromocional >= precoVenda
    )
  ) {
    adicionar(
      "precoPromocional",
      "O preço promocional deve ser positivo e inferior ao preço de venda.",
    );
  }

  if (formulario.tituloSeo.length > 60) {
    adicionar(
      "tituloSeo",
      "O título SEO deve conter até 60 caracteres.",
    );
  }

  if (
    formulario.descricaoSeo.length > 160
  ) {
    adicionar(
      "descricaoSeo",
      "A descrição SEO deve conter até 160 caracteres.",
    );
  }

  return erros;
}

/* =========================================================
   COMPONENTE AUXILIAR — SEÇÃO
========================================================= */

interface SecaoProps {
  titulo: string;

  descricao?: string;

  icone: ReactNode;

  children: ReactNode;
}

function Secao({
  titulo,
  descricao,
  icone,
  children,
}: SecaoProps) {
  return (
    <section
      className="
        overflow-hidden rounded-xl
        border border-[#E2E8F0]
        bg-white shadow-sm
      "
    >
      <header
        className="
          flex items-start gap-3
          border-b border-[#E2E8F0]
          bg-[#F8FAFC] px-5 py-4
          sm:px-6
        "
      >
        <div className="text-[#B91F52]">
          {icone}
        </div>

        <div>
          <h2
            className="
              font-semibold text-[#1A1719]
            "
          >
            {titulo}
          </h2>

          {descricao && (
            <p
              className="
                mt-1 text-xs leading-relaxed
                text-[#514950]
              "
            >
              {descricao}
            </p>
          )}
        </div>
      </header>

      <div className="p-5 sm:p-6">
        {children}
      </div>
    </section>
  );
}

/* =========================================================
   COMPONENTE AUXILIAR — CAMPO
========================================================= */

interface CampoProps {
  nome: CampoTexto;

  titulo: string;

  valor: string;

  onChange: (
    nome: CampoTexto,
    valor: string,
  ) => void;

  obrigatorio?: boolean;

  multiline?: boolean;

  linhas?: number;

  maxLength?: number;

  placeholder?: string;

  ajuda?: string;

  monetario?: boolean;

  erro?: string;
}

function Campo({
  nome,
  titulo,
  valor,
  onChange,
  obrigatorio = false,
  multiline = false,
  linhas = 4,
  maxLength,
  placeholder,
  ajuda,
  monetario = false,
  erro,
}: CampoProps) {
  const id = `revisao-${nome}`;

  const descricaoId = `${id}-descricao`;

  const possuiDescricao =
    Boolean(ajuda || erro);

  const estilo = erro
    ? `${ESTILO_CAMPO} border-red-500`
    : ESTILO_CAMPO;

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="
          mb-2 block text-sm
          font-semibold text-[#30282C]
        "
      >
        {titulo}

        {obrigatorio && (
          <span
            className="ml-1 text-[#B91F52]"
            aria-hidden="true"
          >
            *
          </span>
        )}
      </label>

      {multiline ? (
        <textarea
          id={id}
          name={nome}
          value={valor}
          onChange={(evento) =>
            onChange(
              nome,
              evento.target.value,
            )
          }
          rows={linhas}
          maxLength={maxLength}
          placeholder={placeholder}
          required={obrigatorio}
          aria-invalid={Boolean(erro)}
          aria-describedby={
            possuiDescricao
              ? descricaoId
              : undefined
          }
          className={
            `${estilo} resize-y`
          }
        />
      ) : (
        <input
          id={id}
          name={nome}
          type="text"
          inputMode={
            monetario
              ? "decimal"
              : "text"
          }
          value={valor}
          onChange={(evento) =>
            onChange(
              nome,
              evento.target.value,
            )
          }
          maxLength={maxLength}
          placeholder={placeholder}
          required={obrigatorio}
          autoComplete="off"
          aria-invalid={Boolean(erro)}
          aria-describedby={
            possuiDescricao
              ? descricaoId
              : undefined
          }
          className={estilo}
        />
      )}

      {possuiDescricao && (
        <div
          id={descricaoId}
          className="mt-2 space-y-1"
        >
          {ajuda && (
            <p
              className="
                text-xs leading-relaxed
                text-[#514950]
              "
            >
              {ajuda}
            </p>
          )}

          {erro && (
            <p
              className="
                text-xs font-medium
                text-red-800
              "
            >
              {erro}
            </p>
          )}
        </div>
      )}

      {maxLength !== undefined && (
        <p
          className="
            mt-1 text-right text-xs
            text-[#514950]
          "
        >
          {valor.length}/{maxLength}
        </p>
      )}
    </div>
  );
}

/* =========================================================
   COMPONENTE AUXILIAR — INFORMAÇÃO ORIGINAL
========================================================= */

function InformacaoOriginal({
  titulo,
  valor,
}: {
  titulo: string;

  valor: string | null;
}) {
  return (
    <div
      className="
        min-w-0 rounded-lg border
        border-[#E2E8F0] bg-[#F8FAFC] p-4
      "
    >
      <dt
        className="
          text-xs font-semibold
          uppercase tracking-wide
          text-[#514950]
        "
      >
        {titulo}
      </dt>

      <dd
        className="
          mt-2 break-words text-sm
          font-medium text-[#1A1719]
        "
      >
        {valor || "Não identificado"}
      </dd>
    </div>
  );
}

/* =========================================================
   EDITOR DE REVISÃO

   Mantém os dados originais separados
   dos dados editados pelo administrador.
========================================================= */

interface EditorRevisaoProps {
  importacao: ResultadoImportacaoProdutoApi;

  dados: DadosProdutoImportado;

  atualizar: () => void;
}

function EditorRevisao({
  importacao,
  dados,
  atualizar,
}: EditorRevisaoProps) {
  const [
    formulario,
    setFormulario,
  ] = useState<FormularioRevisao>(
    () => criarFormulario(dados),
  );

  const [
    erros,
    setErros,
  ] = useState<ErroValidacao[]>([]);

  const [
    revisaoValidada,
    setRevisaoValidada,
  ] = useState(false);

  const [
    conferiuInformacoes,
    setConferiuInformacoes,
  ] = useState(false);

  const [
    conferiuAvisos,
    setConferiuAvisos,
  ] = useState(false);

  const [confirmando, setConfirmando] = useState(false);
  const [resultadoCadastro, setResultadoCadastro] =
    useState<ProdutoImportadoCadastrado | null>(null);
  const [erroConfirmacao, setErroConfirmacao] = useState<string | null>(null);
  const bloqueioConfirmacao = useRef(false);

  /* =======================================================
     IDENTIFICAR ALTERAÇÕES
  ======================================================= */

  const formularioOriginal =
    criarFormulario(dados);

  const camposAlterados =
    (
      Object.keys(
        formulario,
      ) as Array<keyof FormularioRevisao>
    ).filter(
      (campo) =>
        formulario[campo] !==
        formularioOriginal[campo],
    );

  const possuiVariacoes =
    dados.identificacao.tipoProduto ===
      "variavel" ||
    dados.opcoesVariacao.length > 0 ||
    dados.variacoes.length > 0;

  /* =======================================================
     ATUALIZAR CAMPO
  ======================================================= */

  function atualizarCampo(
    campo: CampoTexto,
    valor: string,
  ): void {
    const valorNormalizado =
      campo === "skuInterno"
        ? valor.toUpperCase()
        : campo === "gtin"
          ? valor.replace(/\D/g, "")
          : valor;

    setFormulario((anterior) => ({
      ...anterior,

      [campo]: valorNormalizado,
    }));

    setErros((anteriores) =>
      anteriores.filter(
        (erro) => erro.campo !== campo,
      ),
    );

    setRevisaoValidada(false);

    setConferiuInformacoes(false);
  }

  /* =======================================================
     RESTAURAR DADOS
  ======================================================= */

  function restaurarFormulario(): void {
    if (
      camposAlterados.length > 0 &&
      !window.confirm(
        "Deseja descartar as alterações locais e restaurar os dados importados?",
      )
    ) {
      return;
    }

    setFormulario(
      criarFormulario(dados),
    );

    setErros([]);

    setRevisaoValidada(false);

    setConferiuInformacoes(false);

    setConferiuAvisos(false);
  }

  /* =======================================================
     ATUALIZAR IMPORTAÇÃO
  ======================================================= */

  function atualizarImportacao(): void {
    if (
      camposAlterados.length > 0 &&
      !window.confirm(
        "Consultar novamente a importação descartará as alterações locais. Deseja continuar?",
      )
    ) {
      return;
    }

    atualizar();
  }

  /* =======================================================
     VALIDAR REVISÃO LOCAL

     Não envia dados ao backend.
     Não altera o status persistido.
  ======================================================= */

  function handleValidarRevisao(
    evento: FormEvent<HTMLFormElement>,
  ): void {
    evento.preventDefault();
    if (bloqueioConfirmacao.current || resultadoCadastro) return;

    const encontrados =
      validarFormulario(formulario);

    if (
      !importacaoPossuiDadosParaRevisao(
        importacao,
      )
    ) {
      encontrados.push({
        campo: "importacao",

        mensagem:
          "Esta importação não está mais disponível para revisão.",
      });
    }

    if (possuiVariacoes) {
      encontrados.push({
        campo: "variacoes",

        mensagem:
          "Produtos com variações precisam de uma revisão específica antes do cadastro.",
      });
    }

    if (!conferiuInformacoes) {
      encontrados.push({
        campo: "conferencia",

        mensagem:
          "Confirme a conferência das informações do produto.",
      });
    }

    if (!conferiuAvisos) {
      encontrados.push({
        campo: "avisos",

        mensagem:
          "Confirme a leitura dos avisos e das pendências da importação.",
      });
    }

    setErros(encontrados);

    setRevisaoValidada(
      encontrados.length === 0,
    );

    if (encontrados.length > 0) {
      const primeiro =
        encontrados[0];

      const elemento =
        document.getElementById(
          `revisao-${primeiro.campo}`,
        );

      elemento?.focus();
    }
  }

  async function handleConfirmarCadastro(): Promise<void> {
    if (bloqueioConfirmacao.current || resultadoCadastro || !revisaoValidada) return;
    const encontrados = validarFormulario(formulario);
    if (encontrados.length || possuiVariacoes || !conferiuInformacoes ||
        !conferiuAvisos || !importacaoPossuiDadosParaRevisao(importacao)) {
      setErros(encontrados);
      setRevisaoValidada(false);
      setErroConfirmacao("Revise e valide novamente os dados antes de confirmar.");
      return;
    }
    if (formulario.observacao.trim().length > 2000) {
      setErroConfirmacao("A observação deve conter até 2000 caracteres.");
      return;
    }
    const texto = (valor: string): string | null => valor.trim() || null;
    const lista = (valor: string): string[] => valor.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
    const dimensoesVazias = {
      pesoGramas: null, alturaMilimetros: null,
      larguraMilimetros: null, comprimentoMilimetros: null,
    };
    const produto: NovoProduto = {
      tipo: "simples",
      identificacao: {
        nome: formulario.nome.trim(), slug: formulario.slug.trim(),
        sku: formulario.skuInterno.trim(), gtin: texto(formulario.gtin),
        marca: texto(formulario.marca), fabricante: texto(formulario.fabricante),
        modelo: texto(formulario.modelo),
      },
      classificacao: {
        departamentoId: null, categoriaId: null, subcategoriaId: null,
        tags: dados.classificacao.tags, adulto: formulario.adulto,
      },
      descricao: {
        curta: formulario.descricaoCurta.trim(), completa: formulario.descricaoCompleta.trim(),
        beneficios: lista(formulario.beneficios), caracteristicas: lista(formulario.caracteristicas),
        modoDeUso: texto(formulario.modoDeUso), composicao: texto(formulario.composicao),
        precaucoes: lista(formulario.precaucoes),
      },
      fichaTecnica: {
        conteudo: texto(formulario.conteudoEmbalagem), embalagem: dados.fichaTecnica.embalagem,
        material: texto(formulario.material), paisOrigem: texto(formulario.paisOrigem),
        atributos: dados.fichaTecnica.atributos,
      },
      logistica: {
        produto: dados.logistica.dimensoesProduto ?? dimensoesVazias,
        embalagem: dados.logistica.dimensoesEmbalagem ?? dimensoesVazias,
        exigeTransporteEspecial: dados.logistica.exigeTransporteEspecial ?? false,
      },
      precificacao: {
        moeda: "BRL", custoAquisicaoCentavos: converterCentavos(formulario.custoAquisicao),
        precoVendaCentavos: converterCentavos(formulario.precoVenda),
        precoPromocionalCentavos: converterCentavos(formulario.precoPromocional),
        custoEmbalagemCentavos: null, custoFreteAbsorvidoCentavos: null,
        taxaPagamentoPontosBase: null, impostoEstimadoPontosBase: null,
      },
      estoque: {
        modalidade: "proprio", controlarEstoque: true, quantidadeFisica: 0,
        quantidadeMinima: 0, permitirVendaSemEstoque: false,
      },
      midiaIds: [], opcoesVariacao: [],
      seo: {
        titulo: texto(formulario.tituloSeo), descricao: texto(formulario.descricaoSeo),
        palavrasChave: formulario.palavrasChave.split(",").map(v => v.trim()).filter(Boolean),
      },
      origem: { tipo: "importacao_url", importacaoId: importacao.id },
    };
    bloqueioConfirmacao.current = true;
    setConfirmando(true);
    setErroConfirmacao(null);
    try {
      const resultado = await confirmarCadastroImportado({
        importacaoId: importacao.id,
        versaoEsperada: importacao.versao,
        produto,
        observacao: texto(formulario.observacao),
        confirmouInformacoes: conferiuInformacoes,
        confirmouAvisos: conferiuAvisos,
      });
      setResultadoCadastro(resultado);
      setRevisaoValidada(false);
    } catch (erro: unknown) {
      setErroConfirmacao(erro instanceof Error ? erro.message : "Não foi possível confirmar o cadastro.");
      setRevisaoValidada(false);
    } finally {
      bloqueioConfirmacao.current = false;
      setConfirmando(false);
    }
  }

  /* =======================================================
     RENDERIZAR CAMPO
  ======================================================= */

  function renderizarCampo(
    nome: CampoTexto,
    titulo: string,
    opcoes: Partial<
      Omit<
        CampoProps,
        "nome" |
        "titulo" |
        "valor" |
        "onChange" |
        "erro"
      >
    > = {},
  ) {
    return (
      <Campo
        {...opcoes}
        nome={nome}
        titulo={titulo}
        valor={formulario[nome]}
        onChange={atualizarCampo}
        erro={
          erros.find(
            (erro) => erro.campo === nome,
          )?.mensagem
        }
      />
    );
  }

  /* =======================================================
     RENDERIZAÇÃO DO EDITOR
  ======================================================= */

  return (
    <form
      onSubmit={handleValidarRevisao}
      noValidate
      className="space-y-6"
    >
      {resultadoCadastro && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <p className="font-semibold">Produto cadastrado como rascunho.</p>
          <p className="mt-2 text-sm">ID: {resultadoCadastro.id} — SKU: {resultadoCadastro.sku}</p>
          <Link to="/admin" className="mt-3 inline-block underline">Voltar ao painel</Link>
        </div>
      )}
      {erroConfirmacao && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
          {erroConfirmacao} Consulte novamente a importação antes de repetir a confirmação.
        </div>
      )}
      <fieldset disabled={confirmando || resultadoCadastro !== null} className="min-w-0 space-y-6">
      {/* CONTROLE DA IMPORTAÇÃO */}

      <div
        className="
          flex flex-col gap-4 rounded-xl
          border border-[#E2E8F0]
          bg-white p-5 shadow-sm
          sm:flex-row sm:items-center
          sm:justify-between
        "
      >
        <div>
          <p
            className="
              text-xs font-semibold
              uppercase tracking-wide
              text-[#B91F52]
            "
          >
            Revisão local
          </p>

          <p
            className="
              mt-2 text-sm font-semibold
              text-[#1A1719]
            "
          >
            {camposAlterados.length} campo(s)
            alterado(s)
          </p>

          <p
            className="
              mt-1 text-xs text-[#514950]
            "
          >
            As alterações ainda não foram salvas.
          </p>
        </div>

        <div
          className="
            flex flex-col gap-2 sm:flex-row
          "
        >
          <button
            type="button"
            onClick={atualizarImportacao}
            className={
              ESTILO_BOTAO_SECUNDARIO
            }
          >
            <RefreshCw size={17} />

            Atualizar consulta
          </button>

          <button
            type="button"
            onClick={restaurarFormulario}
            className={
              ESTILO_BOTAO_SECUNDARIO
            }
          >
            <RotateCcw size={17} />

            Restaurar dados
          </button>
        </div>
      </div>

      {/* DADOS ORIGINAIS */}

      <Secao
        titulo="Referências do fornecedor"
        descricao="
          Informações originais preservadas
          para conferência.
        "
        icone={<Package size={22} />}
      >
        <dl
          className="
            grid grid-cols-1 gap-3
            sm:grid-cols-2 lg:grid-cols-3
          "
        >
          <InformacaoOriginal
            titulo="Fornecedor"
            valor={
              importacao.origem.fornecedorId
            }
          />

          <InformacaoOriginal
            titulo="SKU externo"
            valor={
              dados.identificacao.skuExterno
            }
          />

          <InformacaoOriginal
            titulo="Referência externa"
            valor={
              dados.identificacao.referencia
            }
          />

          <InformacaoOriginal
            titulo="Categoria externa"
            valor={
              dados.classificacao.categoria
            }
          />

          <InformacaoOriginal
            titulo="Preço anunciado"
            valor={formatarPreco(
              dados.precificacao
                .precoAnunciadoCentavos,

              dados.precificacao.moeda,
            )}
          />

          <InformacaoOriginal
            titulo="Disponibilidade externa"
            valor={
              dados.disponibilidade.status
                .replace(/_/g, " ")
            }
          />

          <InformacaoOriginal
            titulo="Versão da importação"
            valor={String(
              importacao.versao,
            )}
          />

          <InformacaoOriginal
            titulo="Referências de mídia"
            valor={String(
              dados.midias.length,
            )}
          />

          <InformacaoOriginal
            titulo="Variações identificadas"
            valor={String(
              dados.variacoes.length,
            )}
          />
        </dl>

        <div
          className="
            mt-4 rounded-lg border
            border-blue-200 bg-blue-50
            p-4 text-sm leading-relaxed
            text-blue-900
          "
        >
          Os dados do fornecedor são referências.
          A classificação interna, os preços e o
          estoque da Inniger deverão ser definidos
          independentemente.
        </div>
      </Secao>

      {/* IDENTIFICAÇÃO */}

      <Secao
        titulo="Identificação do produto"
        descricao="
          Revise a identificação e defina
          o código interno da Inniger.
        "
        icone={<Tag size={22} />}
      >
        <div
          className="
            grid grid-cols-1 gap-5
            md:grid-cols-2
          "
        >
          <div className="md:col-span-2">
            {renderizarCampo(
              "nome",
              "Nome do produto",
              {
                obrigatorio: true,

                maxLength: 250,
              },
            )}
          </div>

          {renderizarCampo(
            "skuInterno",
            "SKU interno",
            {
              obrigatorio: true,

              maxLength: 100,

              placeholder: "INN-000001",

              ajuda:
                "A unicidade será verificada pelo backend.",
            },
          )}

          <div>
            {renderizarCampo(
              "slug",
              "Slug",
              {
                obrigatorio: true,

                maxLength: 180,

                ajuda:
                  "Identificador utilizado na URL do produto.",
              },
            )}

            <button
              type="button"
              onClick={() =>
                atualizarCampo(
                  "slug",
                  gerarSlug(
                    formulario.nome,
                  ),
                )
              }
              className="
                mt-2 inline-flex items-center
                gap-2 rounded-md px-2 py-2
                text-xs font-semibold
                text-[#B91F52]
                hover:bg-[#FCE7F3]
                focus-visible:ring-2
                focus-visible:ring-[#B91F52]
              "
            >
              <RefreshCw size={14} />

              Gerar slug pelo nome
            </button>
          </div>

          {renderizarCampo(
            "gtin",
            "GTIN / Código de barras",
            {
              maxLength: 14,
            },
          )}

          {renderizarCampo(
            "marca",
            "Marca",
            {
              maxLength: 150,
            },
          )}

          {renderizarCampo(
            "fabricante",
            "Fabricante",
            {
              maxLength: 150,
            },
          )}

          {renderizarCampo(
            "modelo",
            "Modelo",
            {
              maxLength: 150,
            },
          )}

          <label
            className="
              flex cursor-pointer items-start
              gap-3 rounded-lg border
              border-[#E2E8F0] bg-[#F8FAFC]
              p-4 md:col-span-2
            "
          >
            <input
              type="checkbox"
              checked={formulario.adulto}
              onChange={(evento) => {
                setFormulario(
                  (anterior) => ({
                    ...anterior,

                    adulto:
                      evento.target.checked,
                  }),
                );

                setRevisaoValidada(false);

                setConferiuInformacoes(false);
              }}
              className="
                mt-1 h-4 w-4
                accent-[#B91F52]
              "
            />

            <div>
              <span
                className="
                  text-sm font-semibold
                  text-[#1A1719]
                "
              >
                Produto de classificação adulta
              </span>

              <p
                className="
                  mt-1 text-xs leading-relaxed
                  text-[#514950]
                "
              >
                Confirme a classificação antes
                do cadastro definitivo.
              </p>
            </div>
          </label>
        </div>
      </Secao>

      {/* DESCRIÇÕES */}

      <Secao
        titulo="Descrição e características"
        descricao="
          Revise os textos e confirme
          as informações fornecidas.
        "
        icone={<FileText size={22} />}
      >
        <div className="space-y-5">
          {renderizarCampo(
            "descricaoCurta",
            "Descrição curta",
            {
              obrigatorio: true,

              multiline: true,

              linhas: 3,

              maxLength: 500,
            },
          )}

          {renderizarCampo(
            "descricaoCompleta",
            "Descrição completa",
            {
              obrigatorio: true,

              multiline: true,

              linhas: 8,

              maxLength: 30000,
            },
          )}

          <div
            className="
              grid grid-cols-1 gap-5
              md:grid-cols-2
            "
          >
            {renderizarCampo(
              "beneficios",
              "Benefícios",
              {
                multiline: true,

                linhas: 5,

                ajuda:
                  "Informe um benefício por linha.",
              },
            )}

            {renderizarCampo(
              "caracteristicas",
              "Características",
              {
                multiline: true,

                linhas: 5,

                ajuda:
                  "Informe uma característica por linha.",
              },
            )}

            {renderizarCampo(
              "modoDeUso",
              "Modo de uso",
              {
                multiline: true,

                linhas: 5,

                maxLength: 30000,
              },
            )}

            {renderizarCampo(
              "composicao",
              "Composição",
              {
                multiline: true,

                linhas: 5,

                maxLength: 30000,
              },
            )}
          </div>

          {renderizarCampo(
            "precaucoes",
            "Precauções",
            {
              multiline: true,

              linhas: 5,

              ajuda:
                "Informe uma precaução por linha.",
            },
          )}
        </div>
      </Secao>

      {/* FICHA TÉCNICA */}

      <Secao
        titulo="Ficha técnica"
        descricao="
          Confira as informações técnicas
          identificadas na importação.
        "
        icone={<ClipboardCheck size={22} />}
      >
        <div
          className="
            grid grid-cols-1 gap-5
            md:grid-cols-2
          "
        >
          {renderizarCampo(
            "material",
            "Material",
            {
              maxLength: 1000,
            },
          )}

          {renderizarCampo(
            "paisOrigem",
            "País de origem",
            {
              maxLength: 100,
            },
          )}

          <div className="md:col-span-2">
            {renderizarCampo(
              "conteudoEmbalagem",
              "Conteúdo da embalagem",
              {
                multiline: true,

                maxLength: 1000,
              },
            )}
          </div>
        </div>

        {dados.fichaTecnica.atributos.length >
          0 && (
          <div className="mt-6">
            <h3
              className="
                mb-3 text-sm font-semibold
                text-[#1A1719]
              "
            >
              Atributos técnicos extraídos
            </h3>

            <div
              className="
                overflow-x-auto rounded-lg
                border border-[#E2E8F0]
              "
            >
              <table
                className="
                  w-full text-left text-sm
                "
              >
                <thead
                  className="
                    bg-[#F8FAFC]
                    text-[#30282C]
                  "
                >
                  <tr>
                    <th
                      scope="col"
                      className="p-3"
                    >
                      Atributo
                    </th>

                    <th
                      scope="col"
                      className="p-3"
                    >
                      Valor original
                    </th>
                  </tr>
                </thead>

                <tbody
                  className="
                    divide-y divide-[#E2E8F0]
                    text-[#1A1719]
                  "
                >
                  {dados.fichaTecnica
                    .atributos.map(
                      (atributo, indice) => (
                        <tr
                          key={
                            `${atributo.chave}-${indice}`
                          }
                        >
                          <td className="p-3">
                            {atributo.nome}
                          </td>

                          <td
                            className="
                              break-words p-3
                            "
                          >
                            {atributo.valor}

                            {atributo.unidade
                              ? ` ${atributo.unidade}`
                              : ""}
                          </td>
                        </tr>
                      ),
                    )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p
          className="
            mt-4 text-xs leading-relaxed
            text-[#514950]
          "
        >
          Atributos personalizados, peso e
          dimensões serão tratados na integração
          com o contrato definitivo de cadastro.
        </p>
      </Secao>

      {/* PRECIFICAÇÃO */}

      <Secao
        titulo="Precificação interna"
        descricao="
          Defina os valores comerciais
          independentemente do fornecedor.
        "
        icone={<DollarSign size={22} />}
      >
        <div
          className="
            mb-5 rounded-lg border
            border-amber-200 bg-amber-50
            p-4 text-sm leading-relaxed
            text-amber-900
          "
        >
          O preço anunciado pelo fornecedor
          não representa necessariamente o
          custo de aquisição da Inniger.
          Nenhum valor será preenchido
          automaticamente.
        </div>

        <div
          className="
            grid grid-cols-1 gap-5
            lg:grid-cols-3
          "
        >
          {renderizarCampo(
            "custoAquisicao",
            "Custo de aquisição (R$)",
            {
              monetario: true,

              maxLength: 16,

              placeholder: "0,00",
            },
          )}

          {renderizarCampo(
            "precoVenda",
            "Preço de venda (R$)",
            {
              monetario: true,

              maxLength: 16,

              placeholder: "0,00",
            },
          )}

          {renderizarCampo(
            "precoPromocional",
            "Preço promocional (R$)",
            {
              monetario: true,

              maxLength: 16,

              placeholder: "0,00",
            },
          )}
        </div>

        <p
          className="
            mt-4 text-xs leading-relaxed
            text-[#514950]
          "
        >
          Valores podem permanecer vazios
          durante a preparação do rascunho.
          A publicação exigirá as validações
          comerciais correspondentes.
        </p>
      </Secao>

      {/* SEO */}

      <Secao
        titulo="Otimização para buscadores"
        descricao="
          Revise as informações de SEO
          utilizadas pela Inniger.
        "
        icone={<Search size={22} />}
      >
        <div className="space-y-5">
          {renderizarCampo(
            "tituloSeo",
            "Título SEO",
            {
              maxLength: 60,
            },
          )}

          {renderizarCampo(
            "descricaoSeo",
            "Descrição SEO",
            {
              multiline: true,

              linhas: 3,

              maxLength: 160,
            },
          )}

          {renderizarCampo(
            "palavrasChave",
            "Palavras-chave",
            {
              multiline: true,

              linhas: 3,

              maxLength: 5000,

              ajuda:
                "Separe as palavras-chave por vírgulas.",
            },
          )}
        </div>
      </Secao>

      {/* MÍDIAS E VARIAÇÕES */}

      <Secao
        titulo="Mídias e variações"
        descricao="
          Informações que exigem
          tratamento complementar.
        "
        icone={<Package size={22} />}
      >
        <div className="space-y-4">
          <div
            className="
              flex items-start gap-3
              rounded-lg border
              border-[#E2E8F0]
              bg-[#F8FAFC] p-4
            "
          >
            <Info
              size={20}
              className="
                shrink-0 text-[#B91F52]
              "
            />

            <div>
              <h3
                className="
                  text-sm font-semibold
                  text-[#1A1719]
                "
              >
                Referências de mídia
              </h3>

              <p
                className="
                  mt-2 text-sm leading-relaxed
                  text-[#514950]
                "
              >
                Foram identificadas{" "}
                {dados.midias.length}{" "}
                referências de mídia.
                Nenhuma imagem externa será
                carregada ou armazenada
                automaticamente nesta página.
              </p>
            </div>
          </div>

          {possuiVariacoes && (
            <div
              role="alert"
              className="
                rounded-lg border
                border-amber-200 bg-amber-50
                p-4 text-sm text-amber-900
              "
            >
              Este produto possui variações
              identificadas. A confirmação
              permanecerá bloqueada até a
              implementação do tratamento
              específico de variações.
            </div>
          )}

          <div
            className="
              rounded-lg border
              border-[#E2E8F0]
              bg-[#F8FAFC] p-4
              text-sm leading-relaxed
              text-[#514950]
            "
          >
            O estoque próprio não será
            preenchido a partir da
            disponibilidade anunciada
            pelo fornecedor.
          </div>
        </div>
      </Secao>

      {/* DUPLICIDADES */}

      <Secao
        titulo="Possíveis duplicidades"
        descricao="
          Verificação preliminar de
          correspondências no catálogo.
        "
        icone={<Search size={22} />}
      >
        {importacao.duplicidades.length ===
          0 ? (
          <p
            className="
              text-sm leading-relaxed
              text-[#514950]
            "
          >
            Nenhuma possível duplicidade foi
            retornada nesta importação.
            Isso não garante que o produto
            seja único. O backend deverá
            verificar novamente o catálogo.
          </p>
        ) : (
          <div className="space-y-3">
            {importacao.duplicidades.map(
              (item, indice) => (
                <div
                  key={
                    `${item.produtoId}-${indice}`
                  }
                  className="
                    rounded-lg border
                    border-amber-200
                    bg-amber-50 p-4
                    text-amber-900
                  "
                >
                  <p
                    className="
                      text-sm font-semibold
                    "
                  >
                    {item.nome}
                  </p>

                  <p className="mt-2 text-xs">
                    SKU: {item.skuInterno}
                  </p>

                  <p className="mt-1 text-xs">
                    Confiança: {item.confianca}
                  </p>

                  <p
                    className="
                      mt-1 break-all text-xs
                    "
                  >
                    Produto: {item.produtoId}
                  </p>
                </div>
              ),
            )}
          </div>
        )}
      </Secao>

      {/* AVISOS */}

      <Secao
        titulo="Avisos e pendências"
        descricao="
          Analise as informações ausentes,
          divergentes ou restritas.
        "
        icone={<AlertCircle size={22} />}
      >
        {importacao.avisos.length === 0 ? (
          <p className="text-sm text-[#514950]">
            Nenhum aviso retornado.
          </p>
        ) : (
          <div
            className="
              max-h-96 space-y-3
              overflow-y-auto
            "
          >
            {importacao.avisos.map(
              (aviso, indice) => (
                <article
                  key={
                    `${aviso.codigo}-${indice}`
                  }
                  className="
                    rounded-lg border
                    border-[#E2E8F0]
                    bg-[#F8FAFC] p-4
                  "
                >
                  <p
                    className="
                      break-all text-xs
                      font-semibold
                      text-[#30282C]
                    "
                  >
                    {aviso.codigo}
                  </p>

                  <p
                    className="
                      mt-2 break-words
                      text-sm leading-relaxed
                      text-[#514950]
                    "
                  >
                    {aviso.mensagem}
                  </p>

                  {aviso.campo && (
                    <p
                      className="
                        mt-2 break-all
                        text-xs text-[#514950]
                      "
                    >
                      Campo: {aviso.campo}
                    </p>
                  )}
                </article>
              ),
            )}
          </div>
        )}

        {importacao.qualidade &&
          importacao.qualidade
            .camposObrigatoriosPendentes
            .length > 0 && (
          <div
            className="
              mt-5 rounded-lg border
              border-amber-200 bg-amber-50
              p-4 text-amber-900
            "
          >
            <h3
              className="
                text-sm font-semibold
              "
            >
              Campos originalmente pendentes
            </h3>

            <ul
              className="
                mt-3 list-disc space-y-2
                pl-5 text-sm
              "
            >
              {importacao.qualidade
                .camposObrigatoriosPendentes
                .map((campo, indice) => (
                  <li
                    key={`${campo}-${indice}`}
                    className="break-words"
                  >
                    {campo}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </Secao>

      {/* RASTREABILIDADE */}

      <Secao
        titulo="Rastreabilidade dos dados"
        descricao="
          Origem e confiabilidade das
          informações extraídas.
        "
        icone={<ShieldCheck size={22} />}
      >
        {importacao.rastreabilidade.length ===
          0 ? (
          <p className="text-sm text-[#514950]">
            Nenhum registro de rastreabilidade
            disponível.
          </p>
        ) : (
          <div
            className="
              max-h-96 space-y-3
              overflow-y-auto
            "
          >
            {importacao.rastreabilidade.map(
              (registro, indice) => (
                <details
                  key={
                    `${registro.campo}-${indice}`
                  }
                  className="
                    rounded-lg border
                    border-[#E2E8F0]
                    bg-[#F8FAFC] p-4
                  "
                >
                  <summary
                    className="
                      cursor-pointer break-all
                      text-sm font-semibold
                      text-[#1A1719]
                    "
                  >
                    {registro.campo}

                    <span
                      className="
                        ml-2 text-xs
                        font-normal
                        text-[#514950]
                      "
                    >
                      ({registro.status})
                    </span>
                  </summary>

                  {registro.observacao && (
                    <p
                      className="
                        mt-3 text-sm
                        text-[#514950]
                      "
                    >
                      {registro.observacao}
                    </p>
                  )}

                  <div className="mt-3 space-y-3">
                    {registro.evidencias.map(
                      (evidencia, posicao) => (
                        <div
                          key={posicao}
                          className="
                            rounded-md border
                            border-[#E2E8F0]
                            bg-white p-3
                            text-xs
                            text-[#30282C]
                          "
                        >
                          <p>
                            Método:{" "}
                            {evidencia.metodo}
                          </p>

                          <p className="mt-1">
                            Confiança:{" "}
                            {evidencia.confianca}
                          </p>

                          <p
                            className="
                              mt-1 break-all
                            "
                          >
                            Referência:{" "}
                            {
                              evidencia.referencia ??
                              "Não informada"
                            }
                          </p>
                        </div>
                      ),
                    )}
                  </div>
                </details>
              ),
            )}
          </div>
        )}
      </Secao>

      {/* CONFERÊNCIA ADMINISTRATIVA */}

      <Secao
        titulo="Conferência administrativa"
        descricao="
          Valide os campos editáveis
          antes da futura confirmação.
        "
        icone={<ShieldCheck size={22} />}
      >
        <div className="space-y-5">
          {renderizarCampo(
            "observacao",
            "Observações da revisão",
            {
              multiline: true,

              linhas: 4,

              maxLength: 2000,

              placeholder:
                "Registre observações relevantes sobre as correções realizadas.",
            },
          )}

          <label
            className="
              flex cursor-pointer items-start
              gap-3 rounded-lg border
              border-[#E2E8F0] p-4
            "
          >
            <input
              id="revisao-conferencia"
              type="checkbox"
              checked={conferiuInformacoes}
              onChange={(evento) => {
                setConferiuInformacoes(
                  evento.target.checked,
                );

                setRevisaoValidada(false);
              }}
              className="
                mt-1 h-4 w-4 shrink-0
                accent-[#B91F52]
              "
            />

            <span
              className="
                text-sm leading-relaxed
                text-[#30282C]
              "
            >
              Conferi as informações editáveis
              do produto e os valores comerciais
              internos.
            </span>
          </label>

          <label
            className="
              flex cursor-pointer items-start
              gap-3 rounded-lg border
              border-[#E2E8F0] p-4
            "
          >
            <input
              id="revisao-avisos"
              type="checkbox"
              checked={conferiuAvisos}
              onChange={(evento) => {
                setConferiuAvisos(
                  evento.target.checked,
                );

                setRevisaoValidada(false);
              }}
              className="
                mt-1 h-4 w-4 shrink-0
                accent-[#B91F52]
              "
            />

            <span
              className="
                text-sm leading-relaxed
                text-[#30282C]
              "
            >
              Analisei os avisos, as pendências
              e as restrições da importação.
            </span>
          </label>

          {erros.length > 0 && (
            <div
              role="alert"
              className="
                rounded-lg border
                border-red-200 bg-red-50
                p-4 text-red-900
              "
            >
              <h3
                className="
                  font-semibold
                "
              >
                Corrija as pendências
                da revisão
              </h3>

              <ul
                className="
                  mt-3 list-disc space-y-2
                  pl-5 text-sm
                "
              >
                {erros.map(
                  (erro, indice) => (
                    <li
                      key={
                        `${erro.campo}-${indice}`
                      }
                    >
                      {erro.mensagem}
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}

          {revisaoValidada && (
            <div
              role="status"
              className="
                flex items-start gap-3
                rounded-lg border
                border-emerald-200
                bg-emerald-50 p-4
                text-emerald-900
              "
            >
              <CheckCircle2
                size={22}
                className="shrink-0"
              />

              <div>
                <h3
                  className="
                    text-sm font-semibold
                  "
                >
                  Validação local concluída
                </h3>

                <p
                  className="
                    mt-2 text-sm
                    leading-relaxed
                  "
                >
                  Os campos editáveis passaram
                  pela validação preliminar.
                  Nenhuma alteração foi salva.
                  A confirmação definitiva
                  depende do backend.
                </p>
              </div>
            </div>
          )}

          <div
            className="
              flex flex-col gap-3
              border-t border-[#E2E8F0]
              pt-5 sm:flex-row
            "
          >
            <button
              type="submit"
              className={
                ESTILO_BOTAO_PRINCIPAL
              }
            >
              <ClipboardCheck size={18} />

              Validar revisão
            </button>

            <button
              type="button"
              disabled={!revisaoValidada || confirmando || resultadoCadastro !== null}
              onClick={() => void handleConfirmarCadastro()}
              className={
                ESTILO_BOTAO_SECUNDARIO
              }
            >
              <Package size={18} />

              {confirmando ? "Confirmando..." : "Confirmar cadastro"}
            </button>
          </div>

          <p
            className="
              text-xs leading-relaxed
              text-[#514950]
            "
          >
            O cadastro será confirmado pelo backend como rascunho, sem estoque ou mídias vinculadas.
          </p>
        </div>
      </Secao>
      </fieldset>
    </form>
  );
}

/* =========================================================
   COMPONENTE PRINCIPAL

   Consulta os dados diretamente pelo ID.

   Não depende de informações transferidas
   pelo estado de navegação.
========================================================= */

export default function RevisarImportacaoProduto() {
  const { importacaoId } =
    useParams<{
      importacaoId: string;
    }>();

  const [
    importacao,
    setImportacao,
  ] =
    useState<ResultadoImportacaoProdutoApi | null>(
      null,
    );

  const [
    carregando,
    setCarregando,
  ] = useState(true);

  const [
    erro,
    setErro,
  ] = useState<string | null>(null);

  const [
    cicloConsulta,
    setCicloConsulta,
  ] = useState(0);

  /* =======================================================
     CONSULTAR IMPORTAÇÃO

     Descarta respostas após desmontagem
     ou mudança do identificador.
  ======================================================= */

  useEffect(() => {
    let ativo = true;

    async function carregar(): Promise<void> {
      setCarregando(true);

      setErro(null);

      setImportacao(null);

      try {
        if (
          !importacaoId ||
          !/^[a-zA-Z0-9_-]{1,128}$/.test(
            importacaoId,
          )
        ) {
          throw new Error(
            "Identificador de importação inválido.",
          );
        }

        const resposta =
          await consultarImportacaoProduto(
            importacaoId,
          );

        if (!ativo) {
          return;
        }

        if (
          !importacaoPossuiDadosParaRevisao(
            resposta,
          )
        ) {
          throw new Error(
            "Esta importação não está disponível para revisão.",
          );
        }

        setImportacao(resposta);

      } catch (falha) {
        if (!ativo) {
          return;
        }

        setErro(
          falha instanceof Error
            ? falha.message
                .replace(
                  // eslint-disable-next-line no-control-regex -- Remove caracteres de controle das mensagens de erro.
                  /[\u0000-\u001F\u007F]/g,
                  " ",
                )
                .slice(0, 500)
            : "Não foi possível consultar a importação.",
        );

      } finally {
        if (ativo) {
          setCarregando(false);
        }
      }
    }

    void carregar();

    return () => {
      ativo = false;
    };
  }, [
    importacaoId,
    cicloConsulta,
  ]);

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <main
      className="
        min-h-screen bg-[#F1F5F9]
        px-4 py-6 text-[#1A1719]
        sm:px-6 lg:px-8 lg:py-8
      "
    >
      <div
        className="
          mx-auto max-w-7xl space-y-6
        "
      >
        <Link
          to="/admin/produtos/importar"
          className="
            inline-flex items-center gap-2
            rounded-md px-2 py-2
            text-sm font-semibold
            text-[#B91F52]
            hover:bg-[#FCE7F3]
            focus-visible:ring-2
            focus-visible:ring-[#B91F52]
          "
        >
          <ArrowLeft size={18} />

          Voltar para importação
        </Link>

        <header
          className="
            flex items-start gap-4
          "
        >
          <div
            className="
              flex h-14 w-14 shrink-0
              items-center justify-center
              rounded-xl border
              border-[#FBCFE8]
              bg-[#FCE7F3]
              text-[#B91F52]
            "
          >
            <ClipboardCheck size={28} />
          </div>

          <div>
            <p
              className="
                mb-1 text-xs font-semibold
                uppercase tracking-widest
                text-[#B91F52]
              "
            >
              Gestão de produtos
            </p>

            <h1
              className="
                text-2xl font-bold
                tracking-tight
                text-[#1A1719]
                sm:text-3xl
              "
            >
              Revisar produto importado
            </h1>

            <p
              className="
                mt-2 text-sm leading-relaxed
                text-[#514950]
              "
            >
              Confira e corrija as informações
              antes da confirmação do cadastro.
            </p>
          </div>
        </header>

        {carregando && (
          <section
            role="status"
            aria-live="polite"
            className="
              flex items-center gap-4
              rounded-xl border
              border-[#E2E8F0]
              bg-white p-6 shadow-sm
            "
          >
            <LoaderCircle
              size={28}
              className="
                shrink-0 animate-spin
                text-[#B91F52]
              "
            />

            <div>
              <h2
                className="
                  font-semibold
                  text-[#1A1719]
                "
              >
                Carregando importação
              </h2>

              <p
                className="
                  mt-1 text-sm
                  text-[#514950]
                "
              >
                Consultando as informações
                disponíveis no servidor.
              </p>
            </div>
          </section>
        )}

        {!carregando && erro && (
          <section
            role="alert"
            className="
              rounded-xl border
              border-red-200
              bg-red-50 p-5
              text-red-900
            "
          >
            <div
              className="
                flex items-start gap-3
              "
            >
              <AlertCircle
                size={22}
                className="shrink-0"
              />

              <div>
                <h2 className="font-semibold">
                  Revisão indisponível
                </h2>

                <p
                  className="
                    mt-2 break-words
                    text-sm
                  "
                >
                  {erro}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setCicloConsulta(
                  (anterior) => anterior + 1,
                )
              }
              className={
                `${ESTILO_BOTAO_SECUNDARIO}
                 mt-4`
              }
            >
              <RefreshCw size={17} />

              Tentar novamente
            </button>
          </section>
        )}

        {!carregando &&
          !erro &&
          importacao?.dados &&
          importacao.id === importacaoId && (
            <EditorRevisao
              key={
                `${importacao.id}-${importacao.versao}-${cicloConsulta}`
              }
              importacao={importacao}
              dados={importacao.dados}
              atualizar={() =>
                setCicloConsulta(
                  (anterior) => anterior + 1,
                )
              }
            />
          )}

        <footer
          className="
            border-t border-[#CBD5E1]
            py-4 text-center
            text-xs text-[#514950]
          "
        >
          Inniger — Revisão administrativa
          de produtos importados.
        </footer>
      </div>
    </main>
  );
}