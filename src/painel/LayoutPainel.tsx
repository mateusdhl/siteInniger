import { Suspense, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { LogOut, Boxes, ClipboardList, FolderTree, Headphones, LayoutDashboard, Menu, Megaphone, Package, Settings, Star, Store, Users, UserCog, Wallet, Download } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES, type Permissao } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { ProvedorAvisos } from "../loja/contexto/Provedores";
import "../loja/loja.css";
import "./painel.css";

const ITENS: { grupo?: string; to: string; rotulo: string; icone: typeof Store; permissao?: Permissao; proprietario?: boolean }[] = [
  { to: "/admin", rotulo: "Visão geral", icone: LayoutDashboard, permissao: PERMISSOES.DASHBOARD_VISUALIZAR },
  { grupo: "Vendas", to: "/admin/pedidos", rotulo: "Pedidos", icone: ClipboardList, permissao: PERMISSOES.PEDIDOS_VISUALIZAR },
  { to: "/admin/clientes", rotulo: "Clientes", icone: Users, permissao: PERMISSOES.CLIENTES_VISUALIZAR },
  { to: "/admin/atendimento", rotulo: "Atendimento", icone: Headphones, permissao: PERMISSOES.ATENDIMENTO_VISUALIZAR },
  { grupo: "Catálogo", to: "/admin/produtos", rotulo: "Produtos", icone: Package, permissao: PERMISSOES.PRODUTOS_VISUALIZAR },
  { to: "/admin/produtos/importar", rotulo: "Importar (Miess)", icone: Download, permissao: PERMISSOES.PRODUTOS_IMPORTAR },
  { to: "/admin/categorias", rotulo: "Categorias", icone: FolderTree, permissao: PERMISSOES.CATEGORIAS_VISUALIZAR },
  { to: "/admin/estoque", rotulo: "Estoque", icone: Boxes, permissao: PERMISSOES.ESTOQUE_VISUALIZAR },
  { to: "/admin/avaliacoes", rotulo: "Avaliações", icone: Star, permissao: PERMISSOES.AVALIACOES_MODERAR },
  { grupo: "Gestão", to: "/admin/marketing", rotulo: "Marketing", icone: Megaphone, permissao: PERMISSOES.MARKETING_VISUALIZAR },
  { to: "/admin/financeiro", rotulo: "Financeiro", icone: Wallet, permissao: PERMISSOES.FINANCEIRO_VISUALIZAR },
  { to: "/admin/configuracoes", rotulo: "Configurações", icone: Settings, permissao: PERMISSOES.CONFIGURACOES_VISUALIZAR },
  { to: "/admin/equipe", rotulo: "Equipe", icone: UserCog, permissao: PERMISSOES.ADMINISTRADORES_VISUALIZAR },
];

const NOMES_CARGOS: Record<string, string> = { super_admin: "Proprietário", administrador: "Administrador", gerente: "Gerente", operador: "Operador", financeiro: "Financeiro", auditor: "Auditor", suporte: "Atendimento" };

export default function LayoutPainel() {
  const { administrador, possuiPermissao, logout } = useAuth();
  const [aberto, setAberto] = useState(false);
  const local = useLocation();
  useEffect(() => { setAberto(false); }, [local.pathname]);
  useEffect(() => {
    document.body.classList.add("corpo-loja");
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => { document.body.classList.remove("corpo-loja"); robots.remove(); };
  }, []);

  return (
    <ProvedorAvisos>
      <div className="inniger-home">
        <div className="painel">
          <aside className={`painel-lateral${aberto ? " aberta" : ""}`}>
            <img src="/inniger-logo.webp" alt="Inniger" />
            <nav aria-label="Painel">
              {ITENS.filter((i) => !i.permissao || possuiPermissao(i.permissao)).map((i) => (
                <div key={i.to}>
                  {i.grupo && <div className="grupo">{i.grupo}</div>}
                  <NavLink to={i.to} end={i.to === "/admin" || i.to === "/admin/produtos"}><i.icone size={17} />{i.rotulo}</NavLink>
                </div>
              ))}
              <div className="grupo">Loja</div>
              <NavLink to="/" target="_blank"><Store size={17} />Ver loja</NavLink>
              <a href="#sair" onClick={(e) => { e.preventDefault(); void logout(); }}><LogOut size={17} />Sair</a>
            </nav>
          </aside>
          <div className="painel-conteudo">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <button className="btn-icone botao-menu-painel" aria-label="Menu do painel" onClick={() => setAberto((v) => !v)}><Menu size={22} /></button>
              <span className="texto-pequeno texto-suave" style={{ marginLeft: "auto" }}>{administrador?.nome ?? administrador?.email} · {NOMES_CARGOS[administrador?.cargo ?? ""] ?? administrador?.cargo}</span>
            </div>
            <Suspense fallback={<Carregando />}><Outlet /></Suspense>
          </div>
        </div>
      </div>
    </ProvedorAvisos>
  );
}
