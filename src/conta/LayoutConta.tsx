import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useSeo } from "../lib/seo";

const LINKS = [
  ["/minha-conta", "Resumo"],
  ["/minha-conta/pedidos", "Meus pedidos"],
  ["/minha-conta/dados", "Meus dados"],
  ["/minha-conta/enderecos", "Endereços"],
  ["/minha-conta/favoritos", "Favoritos"],
  ["/minha-conta/atendimento", "Atendimento"],
  ["/minha-conta/privacidade", "Privacidade"],
] as const;

export default function LayoutConta() {
  const { cliente, logout } = useAuth();
  useSeo({ titulo: "Minha conta", semIndice: true });
  return (
    <div className="container-site pagina">
      <h1>Olá{cliente?.nome ? `, ${cliente.nome.split(" ")[0]}` : ""}</h1>
      <div className="conta" style={{ marginTop: 20 }}>
        <nav className="menu-conta" aria-label="Minha conta">
          {LINKS.map(([to, rotulo]) => <NavLink key={to} to={to} end={to === "/minha-conta"}>{rotulo}</NavLink>)}
          <button className="btn-link" style={{ textAlign: "left", padding: "10px 12px" }} onClick={() => void logout()}>Sair</button>
        </nav>
        <section><Outlet /></section>
      </div>
    </div>
  );
}
