import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, Link, Navigate } from "react-router-dom";

import LayoutLoja from "../loja/LayoutLoja";
import Inicio from "../loja/paginas/Inicio";
import Carregando from "../loja/componentes/Carregando";
import RotaCliente from "../componentes/auth/cliente/RotaCliente";
import RotaAdmin from "../componentes/auth/admin/RotaAdmin";
import { PERMISSOES, type Permissao } from "../types/autenticacao";

/* Rotas carregadas sob demanda: a página inicial vai no pacote principal; o restante vira chunks. */
const Catalogo = lazy(() => import("../loja/paginas/Catalogo"));
const Produto = lazy(() => import("../loja/paginas/Produto"));
const Carrinho = lazy(() => import("../loja/paginas/Carrinho"));
const Checkout = lazy(() => import("../loja/paginas/Checkout"));
const Pedido = lazy(() => import("../loja/paginas/Pedido"));
const AcompanharPedido = lazy(() => import("../loja/paginas/AcompanharPedido"));
const Atendimento = lazy(() => import("../loja/paginas/Atendimento"));
const Institucional = lazy(() => import("../loja/paginas/Institucional"));

const LoginCliente = lazy(() => import("../componentes/auth/cliente/LoginCliente"));
const CadastroCliente = lazy(() => import("../componentes/auth/cliente/CadastroCliente"));
const RecuperarSenha = lazy(() => import("../componentes/auth/cliente/RecuperarSenha"));
const VerificarEmail = lazy(() => import("../componentes/auth/cliente/VerificarEmail"));

const LayoutConta = lazy(() => import("../conta/LayoutConta"));
const ResumoConta = lazy(() => import("../conta/Resumo"));
const PedidosConta = lazy(() => import("../conta/Pedidos").then((m) => ({ default: m.ListaPedidos })));
const PedidoDaConta = lazy(() => import("../conta/Pedidos").then((m) => ({ default: m.PedidoDaConta })));
const DadosConta = lazy(() => import("../conta/Dados"));
const EnderecosConta = lazy(() => import("../conta/Enderecos"));
const FavoritosConta = lazy(() => import("../conta/Favoritos"));
const ChamadosConta = lazy(() => import("../conta/Chamados"));
const PrivacidadeConta = lazy(() => import("../conta/Privacidade"));

const LoginAdmin = lazy(() => import("../componentes/auth/admin/LoginAdmin"));
const RecuperarSenhaAdmin = lazy(() => import("../componentes/auth/admin/RecuperarSenhaAdmin"));
const LayoutPainel = lazy(() => import("../painel/LayoutPainel"));
const Visao = lazy(() => import("../painel/Visao"));
const ProdutosAdmin = lazy(() => import("../painel/Produtos"));
const EditorProduto = lazy(() => import("../painel/EditorProduto"));
const ImportarProduto = lazy(() => import("../componentes/admin/produtos/ImportarProduto"));
const RevisarImportacaoProduto = lazy(() => import("../componentes/admin/produtos/RevisarImportacaoProduto"));
const ListaPedidosAdmin = lazy(() => import("../painel/Pedidos").then((m) => ({ default: m.ListaPedidosAdmin })));
const DetalhePedidoAdmin = lazy(() => import("../painel/Pedidos").then((m) => ({ default: m.DetalhePedidoAdmin })));
const ListaClientes = lazy(() => import("../painel/Clientes").then((m) => ({ default: m.ListaClientes })));
const DetalheCliente = lazy(() => import("../painel/Clientes").then((m) => ({ default: m.DetalheCliente })));
const ListaChamados = lazy(() => import("../painel/Atendimento").then((m) => ({ default: m.ListaChamados })));
const DetalheChamado = lazy(() => import("../painel/Atendimento").then((m) => ({ default: m.DetalheChamado })));
const Categorias = lazy(() => import("../painel/Categorias"));
const Estoque = lazy(() => import("../painel/Estoque"));
const Avaliacoes = lazy(() => import("../painel/Avaliacoes"));
const Marketing = lazy(() => import("../painel/Marketing"));
const Financeiro = lazy(() => import("../painel/Financeiro"));
const Configuracoes = lazy(() => import("../painel/Configuracoes"));
const Equipe = lazy(() => import("../painel/Equipe"));

/** Páginas fora dos layouts (login, painel) também precisam de fallback de carregamento. */
function Sob({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Carregando />}>{children}</Suspense>;
}

/** Grupo de rotas do painel protegido por permissão (a verificação real acontece no backend e nas regras). */
function protegido(permissoes: Permissao[], children: { path?: string; index?: boolean; element: ReactNode }[]) {
  return { element: <RotaAdmin permissoes={permissoes} modo="todas" />, children };
}

function NaoEncontrada() {
  return (
    <div className="container-site pagina" style={{ textAlign: "center", padding: "80px 0" }}>
      <h1>Página não encontrada</h1>
      <p className="texto-suave">O endereço pode ter mudado ou o produto não está mais disponível.</p>
      <p style={{ display: "flex", gap: 12, justifyContent: "center" }}>
        <Link className="btn btn-primario" to="/produtos">Ver produtos</Link>
        <Link className="btn btn-secundario" to="/">Página inicial</Link>
      </p>
    </div>
  );
}

export const router = createBrowserRouter([
  {
    element: <LayoutLoja />,
    children: [
      { path: "/", element: <Inicio /> },
      { path: "/produtos", element: <Catalogo modo="todos" /> },
      { path: "/categoria/:slug", element: <Catalogo modo="categoria" /> },
      { path: "/busca", element: <Catalogo modo="busca" /> },
      { path: "/ofertas", element: <Catalogo modo="ofertas" /> },
      { path: "/novidades", element: <Catalogo modo="novidades" /> },
      { path: "/produto/:slug", element: <Produto /> },
      { path: "/carrinho", element: <Carrinho /> },
      { path: "/checkout", element: <Checkout /> },
      { path: "/pedido/:id", element: <Pedido /> },
      { path: "/acompanhar-pedido", element: <AcompanharPedido /> },
      { path: "/atendimento", element: <Atendimento /> },
      { path: "/privacidade", element: <Institucional pagina="privacidade" /> },
      { path: "/termos", element: <Institucional pagina="termos" /> },
      { path: "/cookies", element: <Institucional pagina="cookies" /> },
      { path: "/trocas-e-devolucoes", element: <Institucional pagina="trocas" /> },
      { path: "/entrega", element: <Institucional pagina="entrega" /> },
      { path: "/sobre", element: <Institucional pagina="sobre" /> },

      {
        element: <RotaCliente />,
        children: [
          {
            path: "/minha-conta",
            element: <LayoutConta />,
            children: [
              { index: true, element: <ResumoConta /> },
              { path: "pedidos", element: <PedidosConta /> },
              { path: "pedidos/:id", element: <PedidoDaConta /> },
              { path: "dados", element: <DadosConta /> },
              { path: "enderecos", element: <EnderecosConta /> },
              { path: "favoritos", element: <FavoritosConta /> },
              { path: "atendimento", element: <ChamadosConta /> },
              { path: "privacidade", element: <PrivacidadeConta /> },
            ],
          },
        ],
      },
      { path: "*", element: <NaoEncontrada /> },
    ],
  },

  /* Telas de autenticação têm layout próprio (tela dividida com a identidade da marca). */
  { path: "/login", element: <Sob><LoginCliente /></Sob> },
  { path: "/cadastro", element: <Sob><CadastroCliente /></Sob> },
  { path: "/registro", element: <Navigate to="/cadastro" replace /> },
  { path: "/recuperar-senha", element: <Sob><RecuperarSenha /></Sob> },
  { path: "/verificar-email", element: <Sob><VerificarEmail /></Sob> },

  { path: "/admin/login", element: <Sob><LoginAdmin /></Sob> },
  { path: "/admin/recuperar-senha", element: <Sob><RecuperarSenhaAdmin /></Sob> },
  {
    path: "/admin",
    element: <RotaAdmin />,
    children: [
      {
        element: <Sob><LayoutPainel /></Sob>,
        children: [
          protegido([PERMISSOES.DASHBOARD_VISUALIZAR], [{ index: true, element: <Visao /> }]),
          protegido([PERMISSOES.PRODUTOS_VISUALIZAR], [
            { path: "produtos", element: <ProdutosAdmin /> },
            { path: "produtos/:id", element: <EditorProduto /> },
          ]),
          protegido([PERMISSOES.PRODUTOS_CRIAR], [{ path: "produtos/novo", element: <EditorProduto /> }]),
          protegido([PERMISSOES.PRODUTOS_IMPORTAR, PERMISSOES.PRODUTOS_CRIAR], [
            { path: "produtos/importar", element: <ImportarProduto /> },
            { path: "produtos/importar/:importacaoId/revisar", element: <RevisarImportacaoProduto /> },
          ]),
          protegido([PERMISSOES.PEDIDOS_VISUALIZAR], [
            { path: "pedidos", element: <ListaPedidosAdmin /> },
            { path: "pedidos/:id", element: <DetalhePedidoAdmin /> },
          ]),
          protegido([PERMISSOES.CLIENTES_VISUALIZAR], [
            { path: "clientes", element: <ListaClientes /> },
            { path: "clientes/:uid", element: <DetalheCliente /> },
          ]),
          protegido([PERMISSOES.ATENDIMENTO_VISUALIZAR], [
            { path: "atendimento", element: <ListaChamados /> },
            { path: "atendimento/:id", element: <DetalheChamado /> },
          ]),
          protegido([PERMISSOES.CATEGORIAS_VISUALIZAR], [{ path: "categorias", element: <Categorias /> }]),
          protegido([PERMISSOES.ESTOQUE_VISUALIZAR], [{ path: "estoque", element: <Estoque /> }]),
          protegido([PERMISSOES.AVALIACOES_MODERAR], [{ path: "avaliacoes", element: <Avaliacoes /> }]),
          protegido([PERMISSOES.MARKETING_VISUALIZAR], [{ path: "marketing", element: <Marketing /> }]),
          protegido([PERMISSOES.FINANCEIRO_VISUALIZAR], [{ path: "financeiro", element: <Financeiro /> }]),
          protegido([PERMISSOES.CONFIGURACOES_VISUALIZAR], [{ path: "configuracoes", element: <Configuracoes /> }]),
          protegido([PERMISSOES.ADMINISTRADORES_VISUALIZAR], [{ path: "equipe", element: <Equipe /> }]),
          { path: "*", element: <Navigate to="/admin" replace /> },
        ],
      },
    ],
  },
]);
