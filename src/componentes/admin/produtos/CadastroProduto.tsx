import {
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import {
  Package,
  Tag,
  FileText,
  ClipboardList,
  DollarSign,
  Truck,
  Boxes,
  Search,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";

import {
  cadastrarProduto,
} from "../../../services/produtoService";

import type {
  NovoProduto,
  ProdutoCadastrado,
} from "../../../types/produto";

/* =========================================================
   INNIGER — CADASTRO ADMINISTRATIVO DE PRODUTOS
========================================================= */

/* =========================================================
   PADRÃO VISUAL
========================================================= */

const inputStyle = `
  block w-full min-w-0
  rounded-lg border border-[#CBD5E1]
  bg-white px-4 py-3
  text-sm font-medium text-[#1A1719]
  shadow-sm outline-none transition
  placeholder:font-normal
  placeholder:text-[#64748B]
  focus:border-[#B91F52]
  focus:ring-2 focus:ring-[#B91F52]/15
  disabled:cursor-not-allowed
  disabled:bg-[#F1F5F9]
  disabled:text-[#475569]
`;

const buttonPrimary = `
  inline-flex items-center justify-center gap-2
  rounded-lg bg-[#B91F52]
  px-6 py-3
  text-sm font-semibold text-white
  shadow-sm transition
  hover:bg-[#92153E]
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-[#B91F52]
  disabled:cursor-not-allowed
  disabled:bg-[#64748B]
`;

const buttonSecondary = `
  inline-flex items-center justify-center gap-2
  rounded-lg border border-[#CBD5E1]
  bg-white px-5 py-3
  text-sm font-semibold text-[#30282C]
  shadow-sm transition
  hover:border-[#B91F52]
  hover:text-[#B91F52]
  focus-visible:outline-2
  focus-visible:outline-offset-2
  focus-visible:outline-[#B91F52]
  disabled:cursor-not-allowed
  disabled:bg-[#F1F5F9]
  disabled:text-[#64748B]
`;

/* =========================================================
   ESTADO DO FORMULÁRIO
========================================================= */

const formularioInicial = {
  nome: "",
  slug: "",
  sku: "",
  gtin: "",
  marca: "",
  fabricante: "",
  modelo: "",

  descricaoCurta: "",
  descricaoCompleta: "",
  beneficios: "",
  caracteristicas: "",
  modoDeUso: "",
  composicao: "",
  precaucoes: "",

  conteudo: "",
  embalagem: "",
  material: "",
  paisOrigem: "",

  custoAquisicao: "",
  precoVenda: "",
  precoPromocional: "",

  pesoProduto: "",
  alturaProduto: "",
  larguraProduto: "",
  comprimentoProduto: "",

  pesoEmbalagem: "",
  alturaEmbalagem: "",
  larguraEmbalagem: "",
  comprimentoEmbalagem: "",

  seoTitulo: "",
  seoDescricao: "",
  palavrasChave: "",
  tags: "",

  adulto: true,
};

type FormularioProduto = typeof formularioInicial;

type CampoTexto = Exclude<
  keyof FormularioProduto,
  "adulto"
>;

/* =========================================================
   FUNÇÕES AUXILIARES
========================================================= */

function gerarSlug(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180)
    .replace(/-+$/g, "");
}

function textoOuNulo(
  valor: string,
): string | null {
  const texto = valor.trim();

  return texto || null;
}

function converterLista(
  valor: string,
): string[] {
  return [
    ...new Set(
      valor
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

function converterTags(
  valor: string,
): string[] {
  return [
    ...new Set(
      valor
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

/* =========================================================
   CONVERSÃO MONETÁRIA
========================================================= */

function converterCentavos(
  valor: string,
): number | null {
  const texto = valor.trim();

  if (!texto) {
    return null;
  }

  if (!/^\d+(?:[.,]\d{1,2})?$/.test(texto)) {
    throw new Error(
      "Informe valores monetários válidos, com até duas casas decimais.",
    );
  }

  const [inteiro, decimal = ""] = texto
    .replace(",", ".")
    .split(".");

  const centavos =
    Number(inteiro) * 100 +
    Number(decimal.padEnd(2, "0"));

  if (
    !Number.isSafeInteger(centavos) ||
    centavos < 0
  ) {
    throw new Error(
      "Valor monetário fora do limite permitido.",
    );
  }

  return centavos;
}

/* =========================================================
   CONVERSÃO DE MEDIDAS
========================================================= */

function converterMedida(
  valor: string,
): number | null {
  const texto = valor.trim();

  if (!texto) {
    return null;
  }

  if (!/^\d+$/.test(texto)) {
    throw new Error(
      "Peso e dimensões devem ser números inteiros positivos.",
    );
  }

  const numero = Number(texto);

  if (
    !Number.isSafeInteger(numero) ||
    numero <= 0
  ) {
    throw new Error(
      "Peso ou dimensão inválida.",
    );
  }

  return numero;
}

/* =========================================================
   COMPONENTE DE SEÇÃO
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
        border border-[#D9DEE5]
        bg-white text-[#1A1719]
        shadow-sm
      "
    >
      <header
        className="
          flex items-start gap-4
          border-b border-[#E2E8F0]
          bg-[#F8FAFC]
          px-5 py-5 sm:px-7
        "
      >
        <div
          className="
            flex h-11 w-11 shrink-0
            items-center justify-center
            rounded-lg bg-[#FCE7EF]
            text-[#B91F52]
          "
        >
          {icone}
        </div>

        <div>
          <h2
            className="
              text-base font-bold
              text-[#1A1719]
            "
          >
            {titulo}
          </h2>

          {descricao && (
            <p
              className="
                mt-1 text-sm leading-relaxed
                text-[#514950]
              "
            >
              {descricao}
            </p>
          )}
        </div>
      </header>

      <div className="p-5 sm:p-7">
        {children}
      </div>
    </section>
  );
}

/* =========================================================
   COMPONENTE DE CAMPO
========================================================= */

interface CampoProps {
  titulo: string;
  valor: string;
  onChange: (valor: string) => void;

  obrigatorio?: boolean;
  placeholder?: string;
  maxLength?: number;
  linhas?: number;

  tipo?: "text" | "number";

  inputMode?:
    | "text"
    | "numeric"
    | "decimal";

  onBlur?: () => void;
}

function Campo({
  titulo,
  valor,
  onChange,
  obrigatorio = false,
  placeholder,
  maxLength,
  linhas,
  tipo = "text",
  inputMode,
  onBlur,
}: CampoProps) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span
        className="
          text-sm font-semibold
          text-[#30282C]
        "
      >
        {titulo}

        {obrigatorio && (
          <span className="ml-1 text-[#B91F52]">
            *
          </span>
        )}
      </span>

      {linhas ? (
        <textarea
          rows={linhas}
          required={obrigatorio}
          maxLength={maxLength}
          placeholder={placeholder}
          value={valor}
          onChange={(evento) =>
            onChange(evento.target.value)
          }
          className={`${inputStyle} resize-y`}
        />
      ) : (
        <input
          type={tipo}
          inputMode={inputMode}
          required={obrigatorio}
          maxLength={maxLength}
          placeholder={placeholder}
          min={tipo === "number" ? 1 : undefined}
          step={tipo === "number" ? 1 : undefined}
          value={valor}
          onBlur={onBlur}
          onChange={(evento) =>
            onChange(evento.target.value)
          }
          className={inputStyle}
        />
      )}
    </label>
  );
}

/* =========================================================
   COMPONENTE PRINCIPAL
========================================================= */

export default function CadastroProduto() {
  const [formulario, setFormulario] =
    useState<FormularioProduto>({
      ...formularioInicial,
    });

  const [salvando, setSalvando] =
    useState(false);

  const [erro, setErro] =
    useState("");

  const [resultado, setResultado] =
    useState<ProdutoCadastrado | null>(null);

  const [slugEditado, setSlugEditado] =
    useState(false);

  const envioEmAndamento = useRef(false);

  /* =======================================================
     ATUALIZAR CAMPOS
  ======================================================= */

  function atualizarCampo<
    K extends keyof FormularioProduto,
  >(
    campo: K,
    valor: FormularioProduto[K],
  ) {
    setFormulario((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));
  }

  function atualizarNome(nome: string) {
    setFormulario((anterior) => ({
      ...anterior,

      nome,

      slug: slugEditado
        ? anterior.slug
        : gerarSlug(nome),
    }));
  }

  /* =======================================================
     RENDERIZAR CAMPO DE TEXTO
  ======================================================= */

  function renderizarCampo(
    campo: CampoTexto,
    titulo: string,
    opcoes: Partial<
      Omit<
        CampoProps,
        "titulo" | "valor" | "onChange"
      >
    > = {},
  ) {
    return (
      <Campo
        key={campo}
        titulo={titulo}
        valor={formulario[campo]}
        onChange={(valor) =>
          atualizarCampo(campo, valor)
        }
        {...opcoes}
      />
    );
  }

  /* =======================================================
     LIMPAR FORMULÁRIO
  ======================================================= */

  function limparFormulario() {
    if (envioEmAndamento.current) {
      return;
    }

    setFormulario({
      ...formularioInicial,
    });

    setSlugEditado(false);
    setErro("");
    setResultado(null);
  }

  /* =======================================================
     MONTAR OBJETO PARA O BACKEND
  ======================================================= */

  function montarProduto(): NovoProduto {
    const nome = formulario.nome.trim();

    const sku = formulario.sku
      .trim()
      .toUpperCase();

    const slug = gerarSlug(formulario.slug);

    if (!nome || !sku || !slug) {
      throw new Error(
        "Preencha o nome, o SKU e o slug do produto.",
      );
    }

    const custoAquisicao =
      converterCentavos(
        formulario.custoAquisicao,
      );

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
      throw new Error(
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
      throw new Error(
        "O preço promocional deve ser positivo e menor que o preço de venda.",
      );
    }

    return {
      tipo: "simples",

      identificacao: {
        nome,
        sku,
        slug,

        gtin: textoOuNulo(formulario.gtin),

        marca: textoOuNulo(formulario.marca),

        fabricante: textoOuNulo(
          formulario.fabricante,
        ),

        modelo: textoOuNulo(formulario.modelo),
      },

      classificacao: {
        departamentoId: null,
        categoriaId: null,
        subcategoriaId: null,

        tags: converterTags(formulario.tags),

        adulto: formulario.adulto,
      },

      descricao: {
        curta:
          formulario.descricaoCurta.trim(),

        completa:
          formulario.descricaoCompleta.trim(),

        beneficios: converterLista(
          formulario.beneficios,
        ),

        caracteristicas: converterLista(
          formulario.caracteristicas,
        ),

        modoDeUso: textoOuNulo(
          formulario.modoDeUso,
        ),

        composicao: textoOuNulo(
          formulario.composicao,
        ),

        precaucoes: converterLista(
          formulario.precaucoes,
        ),
      },

      fichaTecnica: {
        conteudo: textoOuNulo(
          formulario.conteudo,
        ),

        embalagem: textoOuNulo(
          formulario.embalagem,
        ),

        material: textoOuNulo(
          formulario.material,
        ),

        paisOrigem: textoOuNulo(
          formulario.paisOrigem,
        ),

        atributos: [],
      },

      logistica: {
        produto: {
          pesoGramas: converterMedida(
            formulario.pesoProduto,
          ),

          alturaMilimetros: converterMedida(
            formulario.alturaProduto,
          ),

          larguraMilimetros: converterMedida(
            formulario.larguraProduto,
          ),

          comprimentoMilimetros:
            converterMedida(
              formulario.comprimentoProduto,
            ),
        },

        embalagem: {
          pesoGramas: converterMedida(
            formulario.pesoEmbalagem,
          ),

          alturaMilimetros: converterMedida(
            formulario.alturaEmbalagem,
          ),

          larguraMilimetros: converterMedida(
            formulario.larguraEmbalagem,
          ),

          comprimentoMilimetros:
            converterMedida(
              formulario.comprimentoEmbalagem,
            ),
        },

        exigeTransporteEspecial: false,
      },

      precificacao: {
        moeda: "BRL",

        custoAquisicaoCentavos:
          custoAquisicao,

        precoVendaCentavos:
          precoVenda,

        precoPromocionalCentavos:
          precoPromocional,

        custoEmbalagemCentavos: null,

        custoFreteAbsorvidoCentavos: null,

        taxaPagamentoPontosBase: null,

        impostoEstimadoPontosBase: null,
      },

      estoque: {
        modalidade: "proprio",

        controlarEstoque: true,

        quantidadeFisica: 0,

        quantidadeMinima: 0,

        permitirVendaSemEstoque: false,
      },

      midiaIds: [],

      opcoesVariacao: [],

      seo: {
        titulo: textoOuNulo(
          formulario.seoTitulo,
        ),

        descricao: textoOuNulo(
          formulario.seoDescricao,
        ),

        palavrasChave: converterTags(
          formulario.palavrasChave,
        ),
      },

      origem: {
        tipo: "manual",

        importacaoId: null,
      },
    };
  }

  /* =======================================================
     CADASTRAR PRODUTO
  ======================================================= */

  async function salvarProduto(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      envioEmAndamento.current ||
      resultado !== null
    ) {
      return;
    }

    envioEmAndamento.current = true;

    setSalvando(true);
    setErro("");

    try {
      const produto = montarProduto();

      const resposta =
        await cadastrarProduto(produto);

      setResultado(resposta);
    } catch (falha: unknown) {
      setErro(
        falha instanceof Error
          ? falha.message
          : "Não foi possível cadastrar o produto.",
      );
    } finally {
      envioEmAndamento.current = false;

      setSalvando(false);
    }
  }

  /* =======================================================
     INTERFACE ADMINISTRATIVA
  ======================================================= */

  return (
    <main
      className="
        min-h-screen bg-[#F1F5F9]
        px-4 py-6 text-[#1A1719]
        sm:px-6 lg:px-8 lg:py-8
      "
    >
      <div className="mx-auto max-w-7xl">

        {/* CABEÇALHO */}

        <header
          className="
            mb-8 rounded-xl
            border border-[#D9DEE5]
            bg-white p-6 shadow-sm
            sm:p-8
          "
        >
          <p
            className="
              text-xs font-bold uppercase
              tracking-widest text-[#B91F52]
            "
          >
            Inniger / Administração / Produtos
          </p>

          <div
            className="
              mt-4 flex flex-col gap-4
              sm:flex-row sm:items-center
              sm:justify-between
            "
          >
            <div>
              <h1
                className="
                  text-2xl font-bold
                  tracking-tight text-[#1A1719]
                  sm:text-3xl
                "
              >
                Cadastrar produto
              </h1>

              <p
                className="
                  mt-2 text-sm
                  leading-relaxed text-[#514950]
                "
              >
                Gerencie as informações comerciais,
                técnicas e logísticas do produto.
              </p>
            </div>

            <span
              className="
                inline-flex w-fit items-center gap-2
                rounded-lg border border-amber-300
                bg-amber-50 px-4 py-2
                text-xs font-semibold
                text-amber-900
              "
            >
              <span
                className="
                  h-2 w-2 rounded-full
                  bg-amber-600
                "
              />

              Cadastro como rascunho
            </span>
          </div>
        </header>

        {/* MENSAGEM DE SUCESSO */}

        {resultado && (
          <section
            role="status"
            className="
              mb-6 rounded-xl
              border border-emerald-300
              bg-emerald-50 p-6
              text-emerald-950
            "
          >
            <div className="flex items-center gap-3">
              <CheckCircle2
                size={24}
                className="text-emerald-700"
              />

              <h2
                className="
                  text-lg font-bold
                  text-emerald-950
                "
              >
                Produto cadastrado com sucesso
              </h2>
            </div>

            <div
              className="
                mt-4 grid gap-4
                break-all text-sm
                sm:grid-cols-2
              "
            >
              <p>
                <strong>ID:</strong> {resultado.id}
              </p>

              <p>
                <strong>SKU:</strong> {resultado.sku}
              </p>

              <p>
                <strong>Slug:</strong> {resultado.slug}
              </p>

              <p>
                <strong>Status:</strong> {resultado.status}
              </p>

              <p>
                <strong>Versão:</strong> {resultado.versao}
              </p>
            </div>

            <button
              type="button"
              onClick={limparFormulario}
              className={`${buttonPrimary} mt-6`}
            >
              <Package size={17} />

              Cadastrar outro produto
            </button>
          </section>
        )}

        {/* MENSAGEM DE ERRO */}

        {erro && (
          <div
            role="alert"
            className="
              mb-6 flex items-start gap-3
              rounded-xl border border-red-300
              bg-red-50 p-5
              text-sm font-medium text-red-950
            "
          >
            <AlertCircle
              size={20}
              className="shrink-0 text-red-700"
            />

            {erro}
          </div>
        )}

        {/* FORMULÁRIO */}

        <form onSubmit={salvarProduto}>
          <fieldset
            disabled={
              salvando || resultado !== null
            }
            className="min-w-0 space-y-6"
          >

            {/* IDENTIFICAÇÃO */}

            <Secao
              titulo="Identificação do produto"
              descricao="Informações essenciais para identificação e controle comercial."
              icone={<Package size={22} />}
            >
              <div
                className="
                  grid grid-cols-1 gap-5
                  md:grid-cols-2
                "
              >
                <Campo
                  titulo="Nome do produto"
                  obrigatorio
                  maxLength={180}
                  valor={formulario.nome}
                  onChange={atualizarNome}
                  placeholder="Informe o nome do produto"
                />

                <Campo
                  titulo="SKU"
                  obrigatorio
                  maxLength={100}
                  valor={formulario.sku}
                  onChange={(valor) =>
                    atualizarCampo(
                      "sku",
                      valor.toUpperCase(),
                    )
                  }
                  placeholder="INN-0001"
                />

                <Campo
                  titulo="Slug"
                  obrigatorio
                  maxLength={180}
                  valor={formulario.slug}
                  onChange={(valor) => {
                    setSlugEditado(true);

                    atualizarCampo(
                      "slug",
                      valor,
                    );
                  }}
                  onBlur={() =>
                    atualizarCampo(
                      "slug",
                      gerarSlug(formulario.slug),
                    )
                  }
                  placeholder="nome-do-produto"
                />

                <Campo
                  titulo="GTIN / EAN"
                  inputMode="numeric"
                  maxLength={14}
                  valor={formulario.gtin}
                  onChange={(valor) =>
                    atualizarCampo(
                      "gtin",
                      valor.replace(/\D/g, ""),
                    )
                  }
                  placeholder="Código de barras"
                />

                {renderizarCampo(
                  "marca",
                  "Marca",
                  { maxLength: 120 },
                )}

                {renderizarCampo(
                  "fabricante",
                  "Fabricante",
                  { maxLength: 120 },
                )}

                {renderizarCampo(
                  "modelo",
                  "Modelo",
                  { maxLength: 120 },
                )}
              </div>
            </Secao>

            {/* CLASSIFICAÇÃO */}

            <Secao
              titulo="Classificação comercial"
              descricao="Organização e identificação do produto no catálogo."
              icone={<Tag size={22} />}
            >
              <div className="space-y-5">
                {renderizarCampo(
                  "tags",
                  "Tags do produto",
                  {
                    placeholder:
                      "Separe as tags por vírgulas",
                  },
                )}

                <label
                  className="
                    flex items-center gap-3
                    rounded-lg border
                    border-[#CBD5E1]
                    bg-[#F8FAFC] p-4
                    text-sm font-medium
                    text-[#30282C]
                  "
                >
                  <input
                    type="checkbox"
                    checked={formulario.adulto}
                    onChange={(evento) =>
                      atualizarCampo(
                        "adulto",
                        evento.target.checked,
                      )
                    }
                    className="
                      h-5 w-5 shrink-0
                      accent-[#B91F52]
                    "
                  />

                  Produto destinado ao público adulto
                </label>

                <p
                  className="
                    text-sm leading-relaxed
                    text-[#514950]
                  "
                >
                  Departamentos, categorias e
                  subcategorias serão vinculados
                  posteriormente.
                </p>
              </div>
            </Secao>

            {/* DESCRIÇÃO */}

            <Secao
              titulo="Descrição do produto"
              descricao="Conteúdo comercial e orientações destinadas ao catálogo."
              icone={<FileText size={22} />}
            >
              <div className="space-y-5">

                {renderizarCampo(
                  "descricaoCurta",
                  "Descrição curta",
                  {
                    linhas: 3,
                    maxLength: 1000,
                    placeholder:
                      "Apresentação resumida do produto",
                  },
                )}

                {renderizarCampo(
                  "descricaoCompleta",
                  "Descrição completa",
                  {
                    linhas: 7,
                    maxLength: 30000,
                    placeholder:
                      "Descrição detalhada do produto",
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
                      linhas: 4,
                      placeholder:
                        "Um benefício por linha",
                    },
                  )}

                  {renderizarCampo(
                    "caracteristicas",
                    "Características",
                    {
                      linhas: 4,
                      placeholder:
                        "Uma característica por linha",
                    },
                  )}

                  {renderizarCampo(
                    "modoDeUso",
                    "Modo de uso",
                    { linhas: 4 },
                  )}

                  {renderizarCampo(
                    "composicao",
                    "Composição",
                    { linhas: 4 },
                  )}

                  {renderizarCampo(
                    "precaucoes",
                    "Precauções",
                    {
                      linhas: 4,
                      placeholder:
                        "Uma precaução por linha",
                    },
                  )}
                </div>
              </div>
            </Secao>

            {/* FICHA TÉCNICA */}

            <Secao
              titulo="Ficha técnica"
              descricao="Especificações físicas e informações de fabricação."
              icone={<ClipboardList size={22} />}
            >
              <div
                className="
                  grid grid-cols-1 gap-5
                  md:grid-cols-2
                "
              >
                {renderizarCampo(
                  "conteudo",
                  "Conteúdo",
                )}

                {renderizarCampo(
                  "embalagem",
                  "Embalagem",
                )}

                {renderizarCampo(
                  "material",
                  "Material",
                )}

                {renderizarCampo(
                  "paisOrigem",
                  "País de origem",
                )}
              </div>
            </Secao>

            {/* PRECIFICAÇÃO */}

            <Secao
              titulo="Precificação"
              descricao="Controle dos custos e valores comerciais em reais."
              icone={<DollarSign size={22} />}
            >
              <div
                className="
                  grid grid-cols-1 gap-5
                  md:grid-cols-3
                "
              >
                {renderizarCampo(
                  "custoAquisicao",
                  "Custo de aquisição (R$)",
                  {
                    inputMode: "decimal",
                    placeholder: "0,00",
                  },
                )}

                {renderizarCampo(
                  "precoVenda",
                  "Preço de venda (R$)",
                  {
                    inputMode: "decimal",
                    placeholder: "0,00",
                  },
                )}

                {renderizarCampo(
                  "precoPromocional",
                  "Preço promocional (R$)",
                  {
                    inputMode: "decimal",
                    placeholder: "0,00",
                  },
                )}
              </div>

              <div
                className="
                  mt-5 rounded-lg
                  border border-[#CBD5E1]
                  bg-[#F8FAFC] p-4
                  text-sm text-[#334155]
                "
              >
                Os valores são convertidos em centavos
                inteiros antes do envio. Campos vazios
                são enviados como valores nulos.
              </div>
            </Secao>

            {/* LOGÍSTICA */}

            <Secao
              titulo="Logística e dimensões"
              descricao="Informe o peso em gramas e as dimensões em milímetros."
              icone={<Truck size={22} />}
            >
              <h3
                className="
                  mb-4 text-sm font-bold
                  text-[#1A1719]
                "
              >
                Dimensões do produto
              </h3>

              <div
                className="
                  grid grid-cols-1 gap-4
                  sm:grid-cols-2 lg:grid-cols-4
                "
              >
                {renderizarCampo(
                  "pesoProduto",
                  "Peso (g)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "alturaProduto",
                  "Altura (mm)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "larguraProduto",
                  "Largura (mm)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "comprimentoProduto",
                  "Comprimento (mm)",
                  { tipo: "number" },
                )}
              </div>

              <div
                className="
                  my-7 border-t
                  border-[#D9DEE5]
                "
              />

              <h3
                className="
                  mb-4 text-sm font-bold
                  text-[#1A1719]
                "
              >
                Dimensões da embalagem
              </h3>

              <div
                className="
                  grid grid-cols-1 gap-4
                  sm:grid-cols-2 lg:grid-cols-4
                "
              >
                {renderizarCampo(
                  "pesoEmbalagem",
                  "Peso (g)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "alturaEmbalagem",
                  "Altura (mm)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "larguraEmbalagem",
                  "Largura (mm)",
                  { tipo: "number" },
                )}

                {renderizarCampo(
                  "comprimentoEmbalagem",
                  "Comprimento (mm)",
                  { tipo: "number" },
                )}
              </div>
            </Secao>

            {/* ESTOQUE */}

            <Secao
              titulo="Controle de estoque"
              descricao="Configurações iniciais de disponibilidade."
              icone={<Boxes size={22} />}
            >
              <div
                className="
                  grid grid-cols-1 gap-4
                  sm:grid-cols-3
                "
              >
                <div
                  className="
                    rounded-lg border
                    border-[#CBD5E1]
                    bg-[#F8FAFC] p-5
                  "
                >
                  <p
                    className="
                      text-xs font-semibold
                      uppercase tracking-wide
                      text-[#475569]
                    "
                  >
                    Estoque inicial
                  </p>

                  <p
                    className="
                      mt-2 text-3xl font-bold
                      text-[#1A1719]
                    "
                  >
                    0
                  </p>
                </div>

                <div
                  className="
                    rounded-lg border
                    border-[#CBD5E1]
                    bg-[#F8FAFC] p-5
                  "
                >
                  <p
                    className="
                      text-xs font-semibold
                      uppercase tracking-wide
                      text-[#475569]
                    "
                  >
                    Modalidade
                  </p>

                  <p
                    className="
                      mt-2 text-lg font-bold
                      text-[#1A1719]
                    "
                  >
                    Próprio
                  </p>
                </div>

                <div
                  className="
                    rounded-lg border
                    border-[#CBD5E1]
                    bg-[#F8FAFC] p-5
                  "
                >
                  <p
                    className="
                      text-xs font-semibold
                      uppercase tracking-wide
                      text-[#475569]
                    "
                  >
                    Venda sem estoque
                  </p>

                  <p
                    className="
                      mt-2 text-lg font-bold
                      text-[#B91C1C]
                    "
                  >
                    Bloqueada
                  </p>
                </div>
              </div>

              <p
                className="
                  mt-5 text-sm leading-relaxed
                  text-[#514950]
                "
              >
                A entrada de estoque deverá ser
                registrada posteriormente por uma
                movimentação auditada.
              </p>
            </Secao>

            {/* SEO */}

            <Secao
              titulo="Otimização para buscas — SEO"
              descricao="Informações destinadas aos mecanismos de pesquisa."
              icone={<Search size={22} />}
            >
              <div className="space-y-5">

                {renderizarCampo(
                  "seoTitulo",
                  "Título SEO",
                  {
                    maxLength: 60,
                    placeholder:
                      "Título para mecanismos de busca",
                  },
                )}

                <p
                  className="
                    text-right text-xs
                    font-medium text-[#475569]
                  "
                >
                  {formulario.seoTitulo.length}/60
                  caracteres
                </p>

                {renderizarCampo(
                  "seoDescricao",
                  "Descrição SEO",
                  {
                    linhas: 3,
                    maxLength: 160,
                    placeholder:
                      "Descrição para resultados de pesquisa",
                  },
                )}

                <p
                  className="
                    text-right text-xs
                    font-medium text-[#475569]
                  "
                >
                  {formulario.seoDescricao.length}/160
                  caracteres
                </p>

                {renderizarCampo(
                  "palavrasChave",
                  "Palavras-chave",
                  {
                    placeholder:
                      "Separe as palavras por vírgulas",
                  },
                )}
              </div>
            </Secao>

            {/* SEGURANÇA E AUDITORIA */}

            <section
              className="
                rounded-xl border
                border-[#CBD5E1]
                bg-white p-6
                text-[#1A1719] shadow-sm
              "
            >
              <div className="flex items-center gap-3">
                <ShieldCheck
                  size={24}
                  className="text-[#B91F52]"
                />

                <h2
                  className="
                    text-base font-bold
                    text-[#1A1719]
                  "
                >
                  Segurança e controle administrativo
                </h2>
              </div>

              <ul
                className="
                  mt-4 list-disc space-y-2
                  pl-5 text-sm leading-relaxed
                  text-[#334155]
                "
              >
                <li>
                  O produto será cadastrado como rascunho.
                </li>

                <li>
                  Não ficará disponível imediatamente
                  na loja pública.
                </li>

                <li>
                  Imagens e fornecedores serão
                  vinculados posteriormente.
                </li>

                <li>
                  O cadastro será processado pela
                  API administrativa.
                </li>

                <li>
                  A operação será registrada pelo
                  sistema de auditoria do backend.
                </li>
              </ul>
            </section>

            {/* ERRO PRÓXIMO ÀS AÇÕES */}

            {erro && (
              <div
                className="
                  flex items-start gap-3
                  rounded-lg border border-red-300
                  bg-red-50 p-4
                  text-sm font-medium text-red-950
                "
              >
                <AlertCircle
                  size={20}
                  className="shrink-0 text-red-700"
                />

                {erro}
              </div>
            )}

            {/* AÇÕES ADMINISTRATIVAS */}

            <footer
              className="
                flex flex-col gap-4
                rounded-xl border
                border-[#D9DEE5]
                bg-white p-5 shadow-sm
                lg:flex-row lg:items-center
                lg:justify-between
              "
            >
              <p
                className="
                  text-sm font-medium
                  text-[#514950]
                "
              >
                Campos marcados com
                <span
                  className="
                    mx-1 font-bold text-[#B91F52]
                  "
                >
                  *
                </span>
                são obrigatórios.
              </p>

              <div
                className="
                  flex flex-col-reverse gap-3
                  sm:flex-row
                "
              >
                <button
                  type="button"
                  onClick={limparFormulario}
                  className={buttonSecondary}
                >
                  <RotateCcw size={17} />

                  Limpar formulário
                </button>

                <button
                  type="submit"
                  disabled={
                    salvando || resultado !== null
                  }
                  className={buttonPrimary}
                >
                  {salvando ? (
                    <LoaderCircle
                      size={18}
                      className="animate-spin"
                    />
                  ) : (
                    <Save size={18} />
                  )}

                  {salvando
                    ? "Cadastrando produto..."
                    : resultado
                      ? "Produto cadastrado"
                      : "Salvar como rascunho"}
                </button>
              </div>
            </footer>

          </fieldset>
        </form>
      </div>
    </main>
  );
}