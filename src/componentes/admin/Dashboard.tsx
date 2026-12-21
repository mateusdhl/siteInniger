import { useState } from "react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  LayoutDashboard,
  Package,
  PackagePlus,
  Link2,
  Tags,
  Truck,
  ShoppingCart,
  Users,
  UserRoundCog,
  UserPlus,
  Warehouse,
  CreditCard,
  ChartNoAxesCombined,
  ClipboardList,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Clock3,
  Store,
  AlertCircle,
  type LucideIcon,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";

import {
  PERMISSOES,
  type Permissao,
  type CargoAdministrativo,
} from "../../types/autenticacao";

/* =========================================================
   INNIGER - DASHBOARD ADMINISTRATIVO
========================================================= */

/* =========================================================
   TIPAGENS
========================================================= */

interface ItemMenu {
  id: string;
  titulo: string;
  icone: LucideIcon;
  permissao: Permissao;
  permissoesAdicionais?: readonly Permissao[];
  caminho?: string;
  exclusivoProprietario?: boolean;
}

interface GrupoMenu {
  titulo: string;
  itens: readonly ItemMenu[];
}

interface IndicadorDashboard {
  id: string;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  permissao: Permissao;
  cor: string;
}

/* =========================================================
   IDENTIFICAÇÃO DOS CARGOS
========================================================= */

const NOMES_CARGOS: Record<CargoAdministrativo, string> = {
  super_admin: "Proprietário",
  gerente: "Gerente",
  operador: "Operador",
  financeiro: "Financeiro",
  auditor: "Auditor",
  suporte: "Suporte",
};

/* =========================================================
   CONFIGURAÇÃO DO MENU ADMINISTRATIVO

   Somente rotas existentes possuem caminho.

   Os demais módulos serão habilitados conforme
   a implementação dos respectivos serviços.
========================================================= */

const GRUPOS_MENU: readonly GrupoMenu[] = [
  {
    titulo: "Principal",

    itens: [
      {
        id: "dashboard",
        titulo: "Dashboard",
        icone: LayoutDashboard,
        permissao: PERMISSOES.DASHBOARD_VISUALIZAR,
        caminho: "/admin",
      },
    ],
  },

  {
    titulo: "Catálogo",

    itens: [
      {
        id: "produtos",
        titulo: "Produtos",
        icone: Package,
        permissao: PERMISSOES.PRODUTOS_VISUALIZAR,
      },
      {
        id: "cadastrar-produto",
        titulo: "Cadastrar produto",
        icone: PackagePlus,
        permissao: PERMISSOES.PRODUTOS_CRIAR,
        caminho: "/admin/produtos/cadastrar",
      },
      {
        id: "importar-produto",
        titulo: "Importar produto por link",
        icone: Link2,
        permissao: PERMISSOES.PRODUTOS_CRIAR,
        permissoesAdicionais: [PERMISSOES.PRODUTOS_IMPORTAR],
        caminho: "/admin/produtos/importar",
      },
      {
        id: "categorias",
        titulo: "Categorias",
        icone: Tags,
        permissao: PERMISSOES.CATEGORIAS_VISUALIZAR,
      },
      {
        id: "fornecedores",
        titulo: "Fornecedores",
        icone: Truck,
        permissao: PERMISSOES.FORNECEDORES_VISUALIZAR,
      },
      {
        id: "estoque",
        titulo: "Estoque",
        icone: Warehouse,
        permissao: PERMISSOES.ESTOQUE_VISUALIZAR,
      },
    ],
  },

  {
    titulo: "Comercial",

    itens: [
      {
        id: "pedidos",
        titulo: "Pedidos",
        icone: ShoppingCart,
        permissao: PERMISSOES.PEDIDOS_VISUALIZAR,
      },
      {
        id: "clientes",
        titulo: "Clientes",
        icone: Users,
        permissao: PERMISSOES.CLIENTES_VISUALIZAR,
      },
      {
        id: "pagamentos",
        titulo: "Pagamentos",
        icone: CreditCard,
        permissao: PERMISSOES.PAGAMENTOS_VISUALIZAR,
      },
      {
        id: "indicadores",
        titulo: "Indicadores",
        icone: ChartNoAxesCombined,
        permissao: PERMISSOES.INDICADORES_VISUALIZAR,
      },
    ],
  },

  {
    titulo: "Administração",

    itens: [
      {
        id: "funcionarios",
        titulo: "Funcionários",
        icone: UserRoundCog,
        permissao: PERMISSOES.ADMINISTRADORES_VISUALIZAR,
        caminho: "/admin/funcionarios",
      },
      {
        id: "cadastrar-funcionario",
        titulo: "Cadastrar funcionário",
        icone: UserPlus,
        permissao: PERMISSOES.ADMINISTRADORES_CRIAR,
        caminho: "/admin/funcionarios/cadastrar",
        exclusivoProprietario: true,
      },
      {
        id: "auditoria",
        titulo: "Auditoria",
        icone: ClipboardList,
        permissao: PERMISSOES.AUDITORIA_VISUALIZAR,
      },
      {
        id: "seguranca",
        titulo: "Segurança",
        icone: ShieldCheck,
        permissao: PERMISSOES.SEGURANCA_VISUALIZAR,
      },
      {
        id: "configuracoes",
        titulo: "Configurações",
        icone: Settings,
        permissao: PERMISSOES.CONFIGURACOES_VISUALIZAR,
      },
    ],
  },
];

/* =========================================================
   CONFIGURAÇÃO DOS INDICADORES

   Nenhum indicador apresenta dados fictícios.

   Os valores serão disponibilizados posteriormente
   pelos endpoints autorizados do backend.
========================================================= */

const INDICADORES: readonly IndicadorDashboard[] = [
  {
    id: "produtos",
    titulo: "Total de produtos",
    descricao: "Produtos cadastrados no catálogo",
    icone: Package,
    permissao: PERMISSOES.PRODUTOS_VISUALIZAR,
    cor: "bg-pink-50 text-[#b91f52]",
  },
  {
    id: "pedidos",
    titulo: "Total de pedidos",
    descricao: "Pedidos registrados na loja",
    icone: ShoppingCart,
    permissao: PERMISSOES.PEDIDOS_VISUALIZAR,
    cor: "bg-blue-50 text-blue-700",
  },
  {
    id: "clientes",
    titulo: "Total de clientes",
    descricao: "Clientes cadastrados",
    icone: Users,
    permissao: PERMISSOES.CLIENTES_VISUALIZAR,
    cor: "bg-violet-50 text-violet-700",
  },
  {
    id: "faturamento",
    titulo: "Faturamento",
    descricao: "Receita registrada pela loja",
    icone: CreditCard,
    permissao: PERMISSOES.PAGAMENTOS_VISUALIZAR,
    cor: "bg-emerald-50 text-emerald-700",
  },
];

/* =========================================================
   COMPONENTE DE INDICADOR
========================================================= */

function CardIndicador({
  indicador,
}: {
  indicador: IndicadorDashboard;
}) {
  const Icone = indicador.icone;

  return (
    <article
      className="
        rounded-2xl border border-[#eadfe4]
        bg-white p-5 shadow-sm
        transition-shadow hover:shadow-md
      "
    >
      <div className="flex items-start justify-between gap-3">

        <div
          className={`
            flex h-12 w-12 items-center justify-center
            rounded-xl ${indicador.cor}
          `}
        >
          <Icone size={23} aria-hidden="true" />
        </div>

        <span
          className="
            rounded-full bg-[#f5f1f3]
            px-3 py-1 text-[10px] font-medium
            text-[#80747a]
          "
        >
          Pendente
        </span>

      </div>

      <h3 className="mt-5 text-sm font-medium text-[#756970]">
        {indicador.titulo}
      </h3>

      <p
        className="
          mt-2 text-3xl font-bold
          tracking-tight text-[#251d21]
        "
        aria-label="Dados ainda indisponíveis"
      >
        —
      </p>

      <p className="mt-2 text-xs leading-5 text-[#8a7d84]">
        {indicador.descricao}
      </p>

    </article>
  );
}

/* =========================================================
   COMPONENTE PRINCIPAL
========================================================= */

export default function Dashboard() {
  const navigate = useNavigate();

  const {
    administrador,
    autenticado,
    possuiPermissao,
    logout,
    operacaoEmAndamento,
  } = useAuth();

  const [menuAberto, setMenuAberto] = useState(false);

  const [saindo, setSaindo] = useState(false);

  const [erro, setErro] = useState("");

  /* =======================================================
     CONTROLE DA INTERFACE

     A autorização definitiva permanece no backend.
  ======================================================= */

  const proprietario =
    administrador?.cargo === "super_admin";

  const podeVisualizarDashboard =
    autenticado &&
    administrador !== null &&
    possuiPermissao(PERMISSOES.DASHBOARD_VISUALIZAR);

  const podeCadastrarProduto =
    possuiPermissao(PERMISSOES.PRODUTOS_CRIAR);

  const podeImportarProduto =
    podeCadastrarProduto &&
    possuiPermissao(PERMISSOES.PRODUTOS_IMPORTAR);

  const podeVisualizarFuncionarios =
    possuiPermissao(
      PERMISSOES.ADMINISTRADORES_VISUALIZAR,
    );

  const podeCadastrarFuncionario =
    proprietario &&
    possuiPermissao(PERMISSOES.ADMINISTRADORES_CRIAR);

  const podeVisualizarProdutos =
    possuiPermissao(PERMISSOES.PRODUTOS_VISUALIZAR);

  /* =======================================================
     FILTRAGEM DO MENU
  ======================================================= */

  const gruposVisiveis = GRUPOS_MENU.map((grupo) => ({
    ...grupo,

    itens: grupo.itens.filter((item) => {
      if (!possuiPermissao(item.permissao)) {
        return false;
      }

      if (item.permissoesAdicionais?.some((permissao) => !possuiPermissao(permissao))) {
        return false;
      }

      if (item.exclusivoProprietario && !proprietario) {
        return false;
      }

      return true;
    }),
  })).filter((grupo) => grupo.itens.length > 0);

  /* =======================================================
     FILTRAGEM DOS INDICADORES
  ======================================================= */

  const indicadoresVisiveis = INDICADORES.filter(
    (indicador) => possuiPermissao(indicador.permissao),
  );

  /* =======================================================
     IDENTIFICAÇÃO DO ADMINISTRADOR
  ======================================================= */

  const nomeAdministrador =
    administrador?.nome?.trim() || "Administrador";

  const cargoAdministrador = administrador
    ? NOMES_CARGOS[administrador.cargo]
    : "Administrador";

  const inicialAdministrador =
    nomeAdministrador.charAt(0).toUpperCase();

  /* =======================================================
     ENCERRAMENTO CENTRALIZADO DA SESSÃO
  ======================================================= */

  async function encerrarSessao(): Promise<void> {
    if (saindo || operacaoEmAndamento !== null) {
      return;
    }

    setSaindo(true);
    setErro("");

    try {
      const resultado = await logout();

      if (!resultado.sucesso) {
        setErro(resultado.erro.mensagem);
        return;
      }

      navigate("/admin/login", {
        replace: true,
      });
    } catch {
      setErro(
        "Não foi possível encerrar a sessão. Tente novamente.",
      );
    } finally {
      setSaindo(false);
    }
  }

  /* =======================================================
     PROTEÇÃO ADICIONAL DA INTERFACE

     Não substitui o RotaAdmin nem a autorização
     realizada pelos endpoints do backend.
  ======================================================= */

  if (!podeVisualizarDashboard) {
    return (
      <main
        className="
          flex min-h-dvh items-center justify-center
          bg-[#141012] px-6 text-white
        "
      >
        <section
          className="
            w-full max-w-md rounded-2xl
            border border-white/10 bg-[#201a1d]
            p-8 text-center
          "
        >
          <ShieldCheck
            size={42}
            className="mx-auto text-[#ff2a6f]"
            aria-hidden="true"
          />

          <h1 className="mt-5 text-xl font-semibold">
            Acesso indisponível
          </h1>

          <p className="mt-3 text-sm leading-6 text-white/60">
            Não foi possível disponibilizar o painel
            administrativo para esta sessão.
          </p>

          <Link
            to="/admin/login"
            className="
              mt-6 inline-flex rounded-xl
              bg-[#b91f52] px-5 py-3
              text-sm font-semibold text-white
              transition hover:bg-[#a31a48]
            "
          >
            Voltar ao login
          </Link>
        </section>
      </main>
    );
  }

  /* =======================================================
     INTERFACE PRINCIPAL
  ======================================================= */

  return (
    <div className="min-h-dvh bg-[#faf7f5] text-[#251d21]">

      {/* ===================================================
          SOBREPOSIÇÃO MOBILE
      =================================================== */}

      {menuAberto && (
        <button
          type="button"
          aria-label="Fechar menu administrativo"
          onClick={() => setMenuAberto(false)}
          className="
            fixed inset-0 z-40
            bg-black/60 lg:hidden
          "
        />
      )}

      {/* ===================================================
          MENU LATERAL
      =================================================== */}

      <aside
        id="menu-administrativo"
        className={`
          fixed inset-y-0 left-0 z-50
          flex w-72 flex-col
          border-r border-white/5
          bg-[#1a1719] text-white
          transition-transform duration-300
          lg:visible lg:translate-x-0

          ${
            menuAberto
              ? "visible translate-x-0"
              : "invisible -translate-x-full"
          }
        `}
      >

        {/* LOGOTIPO */}

        <div className="border-b border-white/10 px-6 py-7">

          <div className="flex items-center justify-between">

            <Link
              to="/admin"
              onClick={() => setMenuAberto(false)}
              aria-label="Inniger — Dashboard"
            >
              <img
                src="/inniger-logo.png"
                alt="Inniger"
                className="h-auto w-36 object-contain"
              />
            </Link>

            <button
              type="button"
              onClick={() => setMenuAberto(false)}
              aria-label="Fechar menu"
              className="
                rounded-lg p-2 text-white/60
                transition hover:bg-white/10
                hover:text-white lg:hidden
              "
            >
              <X size={22} />
            </button>

          </div>

          <p
            className="
              mt-4 text-[10px] font-medium uppercase
              tracking-[0.24em] text-[#a39a9e]
            "
          >
            Painel administrativo
          </p>

        </div>

        {/* NAVEGAÇÃO ADMINISTRATIVA */}

        <nav
          aria-label="Navegação administrativa"
          className="flex-1 overflow-y-auto px-4 py-5"
        >

          {gruposVisiveis.map((grupo) => (
            <section
              key={grupo.titulo}
              className="mb-6"
            >

              <h2
                className="
                  mb-2 px-3 text-[10px]
                  font-semibold uppercase
                  tracking-widest text-[#a39a9e]
                "
              >
                {grupo.titulo}
              </h2>

              <div className="space-y-1">

                {grupo.itens.map((item) => {
                  const Icone = item.icone;

                  const ativo = item.id === "dashboard";

                  if (!item.caminho) {
                    return (
                      <div
                        key={item.id}
                        aria-disabled="true"
                        className="
                          flex cursor-not-allowed
                          items-center gap-3 rounded-xl
                          px-3 py-3 text-sm
                          text-[#a39a9e]
                        "
                      >
                        <Icone
                          size={19}
                          className="shrink-0"
                          aria-hidden="true"
                        />

                        <span className="flex-1">
                          {item.titulo}
                        </span>

                        <Clock3
                          size={13}
                          aria-label="Em desenvolvimento"
                        />
                      </div>
                    );
                  }

                  return (
                    <Link
                      key={item.id}
                      to={item.caminho}
                      onClick={() => setMenuAberto(false)}
                      aria-current={ativo ? "page" : undefined}
                      className={`
                        flex items-center gap-3
                        rounded-xl px-3 py-3
                        text-sm font-medium
                        transition-colors

                        ${
                          ativo
                            ? "bg-[#b91f52] text-white"
                            : "text-[#e7dfe3] hover:bg-white/10 hover:text-white"
                        }
                      `}
                    >
                      <Icone
                        size={19}
                        className="shrink-0"
                        aria-hidden="true"
                      />

                      <span className="flex-1">
                        {item.titulo}
                      </span>

                      {ativo && (
                        <ChevronRight
                          size={15}
                          aria-hidden="true"
                        />
                      )}

                    </Link>
                  );
                })}

              </div>

            </section>
          ))}

        </nav>

        {/* RODAPÉ DO MENU */}

        <div className="border-t border-white/10 p-4">

          <button
            type="button"
            onClick={() => void encerrarSessao()}
            disabled={
              saindo || operacaoEmAndamento !== null
            }
            className="
              flex w-full items-center gap-3
              rounded-xl px-4 py-3
              text-sm font-medium text-[#f4a2bc]
              transition hover:bg-[#b91f52]/15
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
          >
            <LogOut size={19} aria-hidden="true" />

            {saindo ? "Encerrando sessão..." : "Sair do painel"}
          </button>

          <p className="mt-3 text-center text-[10px] text-white/40">
            Inniger • Administração
          </p>

        </div>

      </aside>

      {/* ===================================================
          CONTEÚDO PRINCIPAL
      =================================================== */}

      <div className="min-h-dvh lg:pl-72">

        {/* CABEÇALHO */}

        <header
          className="
            sticky top-0 z-30
            flex min-h-20 items-center justify-between
            gap-4 border-b border-[#eadfe4]
            bg-white px-4 py-4 sm:px-6 xl:px-8
          "
        >

          <div className="flex min-w-0 items-center gap-3">

            <button
              type="button"
              aria-label="Abrir menu administrativo"
              aria-controls="menu-administrativo"
              aria-expanded={menuAberto}
              onClick={() => setMenuAberto(true)}
              className="
                rounded-xl border border-[#eadfe4]
                p-2.5 text-[#251d21]
                transition hover:bg-[#faf7f5]
                lg:hidden
              "
            >
              <Menu size={22} />
            </button>

            <div className="min-w-0">

              <p
                className="
                  text-[10px] font-medium uppercase
                  tracking-widest text-[#9b8992]
                "
              >
                Administração
              </p>

              <h1 className="truncate text-lg font-bold sm:text-xl">
                Dashboard
              </h1>

            </div>

          </div>

          {/* IDENTIFICAÇÃO DA SESSÃO */}

          <div className="flex min-w-0 items-center gap-3">

            <div className="hidden min-w-0 text-right sm:block">

              <p className="max-w-48 truncate text-sm font-semibold">
                {nomeAdministrador}
              </p>

              <p className="text-xs text-[#9b8992]">
                {cargoAdministrador}
              </p>

            </div>

            <div
              className="
                flex h-11 w-11 shrink-0
                items-center justify-center
                rounded-full bg-[#b91f52]
                text-base font-semibold text-white
              "
              aria-label={cargoAdministrador}
            >
              {inicialAdministrador}
            </div>

          </div>

        </header>

        {/* =================================================
            ÁREA DE TRABALHO
        ================================================= */}

        <main className="mx-auto max-w-400 space-y-7 p-4 sm:p-6 xl:p-8">

          {/* MENSAGENS DE ERRO */}

          {erro && (
            <div
              role="alert"
              className="
                flex items-start gap-3 rounded-xl
                border border-red-200 bg-red-50
                p-4 text-sm text-red-700
              "
            >
              <AlertCircle
                size={20}
                className="shrink-0"
                aria-hidden="true"
              />

              <p className="flex-1">{erro}</p>

              <button
                type="button"
                onClick={() => setErro("")}
                aria-label="Dispensar mensagem"
              >
                <X size={18} />
              </button>
            </div>
          )}

          {/* =================================================
              APRESENTAÇÃO
          ================================================= */}

          <section
            className="
              overflow-hidden rounded-2xl
              bg-linear-to-br from-[#251b20]
              via-[#38212c] to-[#63213d]
              p-6 text-white sm:p-8
            "
          >

            <div
              className="
                flex flex-col gap-6
                sm:flex-row sm:items-center
                sm:justify-between
              "
            >

              <div>

                <span
                  className="
                    inline-flex items-center gap-2
                    rounded-full border border-white/15
                    bg-white/10 px-3 py-1.5
                    text-xs text-[#f4c3d3]
                  "
                >
                  <ShieldCheck
                    size={15}
                    aria-hidden="true"
                  />

                  Sessão administrativa validada
                </span>

                <h2
                  className="
                    mt-5 text-2xl font-bold
                    tracking-tight sm:text-3xl
                  "
                >
                  Olá, {nomeAdministrador}.
                </h2>

                <p
                  className="
                    mt-3 max-w-xl text-sm
                    leading-6 text-white/70
                  "
                >
                  Gerencie o catálogo, acompanhe as operações
                  e acesse os recursos administrativos da Inniger
                  conforme suas permissões.
                </p>

              </div>

              {podeCadastrarProduto && (
                <Link
                  to="/admin/produtos/cadastrar"
                  className="
                    inline-flex shrink-0 items-center
                    justify-center gap-2 rounded-xl
                    bg-[#e82b68] px-5 py-3.5
                    text-sm font-semibold text-white
                    transition hover:bg-[#cc225a]
                  "
                >
                  <PackagePlus
                    size={19}
                    aria-hidden="true"
                  />

                  Novo produto
                </Link>
              )}

            </div>

          </section>

          {/* =================================================
              INDICADORES OPERACIONAIS
          ================================================= */}

          {indicadoresVisiveis.length > 0 && (
            <section aria-labelledby="titulo-indicadores">

              <div className="mb-4">

                <h2
                  id="titulo-indicadores"
                  className="text-lg font-bold"
                >
                  Visão geral
                </h2>

                <p className="mt-1 text-sm text-[#8a7d84]">
                  Indicadores operacionais da loja.
                </p>

              </div>

              <div
                className="
                  grid grid-cols-1 gap-4
                  sm:grid-cols-2 xl:grid-cols-4
                "
              >

                {indicadoresVisiveis.map((indicador) => (
                  <CardIndicador
                    key={indicador.id}
                    indicador={indicador}
                  />
                ))}

              </div>

              <p
                className="
                  mt-3 flex items-center gap-2
                  text-xs text-[#8a7d84]
                "
              >
                <Clock3
                  size={14}
                  className="shrink-0"
                  aria-hidden="true"
                />

                Os indicadores serão disponibilizados após
                a integração com os serviços do backend.
              </p>

            </section>
          )}

          {/* =================================================
              ACESSOS RÁPIDOS
          ================================================= */}

          <section aria-labelledby="titulo-acessos">

            <h2
              id="titulo-acessos"
              className="mb-4 text-lg font-bold"
            >
              Acessos rápidos
            </h2>

            <div
              className="
                grid grid-cols-1 gap-4
                md:grid-cols-2 xl:grid-cols-3
              "
            >

              {podeCadastrarProduto && (
                <Link
                  to="/admin/produtos/cadastrar"
                  className="
                    group flex items-center gap-4
                    rounded-2xl border border-[#eadfe4]
                    bg-white p-5 shadow-sm
                    transition hover:border-[#b91f52]/40
                    hover:shadow-md
                  "
                >

                  <div
                    className="
                      flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-xl bg-pink-50
                      text-[#b91f52]
                    "
                  >
                    <PackagePlus size={23} />
                  </div>

                  <div className="flex-1">

                    <h3 className="text-sm font-semibold">
                      Cadastrar produto
                    </h3>

                    <p className="mt-1 text-xs text-[#8a7d84]">
                      Gerenciamento do catálogo
                    </p>

                  </div>

                  <ChevronRight
                    size={18}
                    className="
                      text-[#b9aab1]
                      group-hover:text-[#b91f52]
                    "
                  />

                </Link>
              )}

              {podeImportarProduto && (
                <Link
                  to="/admin/produtos/importar"
                  className="
                    group flex items-center gap-4
                    rounded-2xl border border-[#eadfe4]
                    bg-white p-5 shadow-sm
                    transition hover:border-[#b91f52]/40
                    hover:shadow-md
                  "
                >

                  <div
                    className="
                      flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-xl bg-pink-50
                      text-[#b91f52]
                    "
                  >
                    <Link2 size={23} />
                  </div>

                  <div className="flex-1">

                    <h3 className="text-sm font-semibold">
                      Importar produto por link
                    </h3>

                    <p className="mt-1 text-xs text-[#8a7d84]">
                      Importação de dados do fornecedor
                    </p>

                  </div>

                  <ChevronRight
                    size={18}
                    className="
                      text-[#b9aab1]
                      group-hover:text-[#b91f52]
                    "
                  />

                </Link>
              )}

              {podeVisualizarFuncionarios && (
                <Link
                  to="/admin/funcionarios"
                  className="
                    group flex items-center gap-4
                    rounded-2xl border border-[#eadfe4]
                    bg-white p-5 shadow-sm
                    transition hover:border-[#b91f52]/40
                    hover:shadow-md
                  "
                >

                  <div
                    className="
                      flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-xl bg-violet-50
                      text-violet-700
                    "
                  >
                    <UserRoundCog size={23} />
                  </div>

                  <div className="flex-1">

                    <h3 className="text-sm font-semibold">
                      Funcionários
                    </h3>

                    <p className="mt-1 text-xs text-[#8a7d84]">
                      Equipe administrativa
                    </p>

                  </div>

                  <ChevronRight
                    size={18}
                    className="
                      text-[#b9aab1]
                      group-hover:text-[#b91f52]
                    "
                  />

                </Link>
              )}

              {podeCadastrarFuncionario && (
                <Link
                  to="/admin/funcionarios/cadastrar"
                  className="
                    group flex items-center gap-4
                    rounded-2xl border border-[#eadfe4]
                    bg-white p-5 shadow-sm
                    transition hover:border-[#b91f52]/40
                    hover:shadow-md
                  "
                >

                  <div
                    className="
                      flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-xl bg-amber-50
                      text-amber-700
                    "
                  >
                    <UserPlus size={23} />
                  </div>

                  <div className="flex-1">

                    <h3 className="text-sm font-semibold">
                      Cadastrar funcionário
                    </h3>

                    <p className="mt-1 text-xs text-[#8a7d84]">
                      Exclusivo do proprietário
                    </p>

                  </div>

                  <ChevronRight
                    size={18}
                    className="
                      text-[#b9aab1]
                      group-hover:text-[#b91f52]
                    "
                  />

                </Link>
              )}

              <Link
                to="/"
                target="_blank"
                rel="noopener noreferrer"
                className="
                  group flex items-center gap-4
                  rounded-2xl border border-[#eadfe4]
                  bg-white p-5 shadow-sm
                  transition hover:border-[#b91f52]/40
                  hover:shadow-md
                "
              >

                <div
                  className="
                    flex h-12 w-12 shrink-0
                    items-center justify-center
                    rounded-xl bg-emerald-50
                    text-emerald-700
                  "
                >
                  <Store size={23} />
                </div>

                <div className="flex-1">

                  <h3 className="text-sm font-semibold">
                    Visualizar loja
                  </h3>

                  <p className="mt-1 text-xs text-[#8a7d84]">
                    Abrir site em uma nova aba
                  </p>

                </div>

                <ChevronRight
                  size={18}
                  className="
                    text-[#b9aab1]
                    group-hover:text-[#b91f52]
                  "
                />

              </Link>

            </div>

          </section>

          {/* =================================================
              PRODUTOS RECENTES
          ================================================= */}

          {podeVisualizarProdutos && (
            <section
              className="
                rounded-2xl border border-[#eadfe4]
                bg-white shadow-sm
              "
            >

              <div
                className="
                  flex flex-wrap items-center
                  justify-between gap-4
                  border-b border-[#eadfe4] p-5
                "
              >

                <div>

                  <h2 className="text-lg font-bold">
                    Produtos recentes
                  </h2>

                  <p className="mt-1 text-xs text-[#8a7d84]">
                    Acompanhamento do catálogo
                  </p>

                </div>

                {podeCadastrarProduto && (
                  <Link
                    to="/admin/produtos/cadastrar"
                    className="
                      inline-flex items-center gap-2
                      rounded-lg border border-[#eadfe4]
                      px-4 py-2.5 text-xs
                      font-semibold text-[#b91f52]
                      transition hover:bg-pink-50
                    "
                  >
                    <PackagePlus size={16} />

                    Novo produto
                  </Link>
                )}

              </div>

              <div
                className="
                  flex flex-col items-center
                  justify-center px-6 py-14 text-center
                "
              >

                <div
                  className="
                    flex h-16 w-16 items-center
                    justify-center rounded-2xl
                    bg-[#faf0f4] text-[#b91f52]
                  "
                >
                  <Package size={30} />
                </div>

                <h3 className="mt-5 text-sm font-semibold">
                  Integração do catálogo pendente
                </h3>

                <p
                  className="
                    mt-2 max-w-md text-sm
                    leading-6 text-[#8a7d84]
                  "
                >
                  Os produtos serão apresentados nesta área
                  após a implementação do serviço seguro de
                  gerenciamento de produtos.
                </p>

              </div>

            </section>
          )}

          {/* =================================================
              INFORMAÇÕES DA SESSÃO
          ================================================= */}

          <section
            className="
              rounded-2xl border border-[#eadfe4]
              bg-white p-5 shadow-sm sm:p-6
            "
          >

            <div className="flex items-center gap-3">

              <div
                className="
                  flex h-11 w-11 items-center
                  justify-center rounded-xl
                  bg-emerald-50 text-emerald-700
                "
              >
                <ShieldCheck size={23} />
              </div>

              <div>

                <h2 className="text-sm font-bold">
                  Informações da sessão
                </h2>

                <p className="mt-1 text-xs text-[#8a7d84]">
                  Identidade administrativa autenticada
                </p>

              </div>

            </div>

            <dl
              className="
                mt-6 grid grid-cols-1 gap-5
                border-t border-[#eadfe4] pt-5
                sm:grid-cols-2 xl:grid-cols-4
              "
            >

              <div>
                <dt className="text-xs text-[#8a7d84]">
                  Cargo administrativo
                </dt>

                <dd className="mt-2 text-sm font-semibold">
                  {cargoAdministrador}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[#8a7d84]">
                  Permissões concedidas
                </dt>

                <dd className="mt-2 text-sm font-semibold">
                  {administrador?.permissoes.length}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[#8a7d84]">
                  Versão das permissões
                </dt>

                <dd className="mt-2 text-sm font-semibold">
                  {administrador?.versaoPermissoes}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-[#8a7d84]">
                  Status da conta
                </dt>

                <dd
                  className="
                    mt-2 inline-flex items-center gap-2
                    text-sm font-semibold text-emerald-700
                  "
                >
                  <span
                    className="
                      h-2 w-2 rounded-full
                      bg-emerald-500
                    "
                  />

                  Ativo
                </dd>
              </div>

            </dl>

          </section>

          {/* =================================================
              RODAPÉ
          ================================================= */}

          <footer
            className="
              flex flex-col gap-2
              border-t border-[#eadfe4]
              py-5 text-xs text-[#9b8992]
              sm:flex-row sm:justify-between
            "
          >

            <p>
              © {new Date().getFullYear()} Inniger.
              Todos os direitos reservados.
            </p>

            <p>
              Sistema de gerenciamento administrativo
            </p>

          </footer>

        </main>

      </div>

    </div>
  );
}