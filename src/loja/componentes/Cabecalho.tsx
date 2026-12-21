import { useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { useCarrinho, useLoja } from "../contexto/contextos";
import { useAuth } from "../../hooks/useAuth";

export default function Cabecalho() {
  const { vitrine } = useLoja();
  const { quantidadeTotal, setAberto } = useCarrinho();
  const { autenticado, isAdministrador } = useAuth();
  const [menuAberto, setMenuAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const navegar = useNavigate();
  const principais = (vitrine?.categorias ?? []).filter((c) => !c.paiId).slice(0, 8);

  function buscar(e: FormEvent) {
    e.preventDefault();
    const termo = busca.trim();
    if (!termo) return;
    setMenuAberto(false);
    navegar(`/busca?q=${encodeURIComponent(termo)}`);
  }

  const formularioBusca = (classe: string) => (
    <form className={`busca ${classe}`} role="search" onSubmit={buscar}>
      <label className="sr-only" htmlFor={`busca-${classe}`}>Buscar produtos</label>
      <input id={`busca-${classe}`} type="search" placeholder="O que você procura?" value={busca} onChange={(e) => setBusca(e.target.value)} maxLength={80} />
      <button type="submit" aria-label="Buscar"><Search size={18} /></button>
    </form>
  );

  return (
    <>
      {vitrine?.loja.textoAvisoTopo && <div className="barra-aviso">{vitrine.loja.textoAvisoTopo}</div>}
      <header className="cabecalho">
        <div className="container-site cabecalho-linha">
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button className="btn-icone botao-menu" aria-label="Abrir menu" onClick={() => setMenuAberto(true)}><Menu size={22} /></button>
            <Link to="/" className="logo-link" aria-label="Inniger — página inicial">
              <img src="/inniger-logo.webp" alt="Inniger" width={125} height={40} />
            </Link>
          </div>
          {formularioBusca("desktop")}
          <div className="acoes-cabecalho">
            {isAdministrador && <Link to="/admin" className="btn btn-secundario btn-pequeno">Painel</Link>}
            <Link to={autenticado ? "/minha-conta" : "/login"} className="btn-icone" aria-label={autenticado ? "Minha conta" : "Entrar"}><User size={21} /></Link>
            <button className="btn-icone" aria-label={`Carrinho com ${quantidadeTotal} itens`} onClick={() => setAberto(true)}>
              <ShoppingBag size={21} />
              {quantidadeTotal > 0 && <span className="contador">{quantidadeTotal}</span>}
            </button>
          </div>
        </div>
        <div className="container-site">{formularioBusca("movel")}</div>
        <nav className="menu-categorias" aria-label="Categorias">
          <ul className="container-site">
            <li><NavLink to="/produtos" end>Todos os produtos</NavLink></li>
            {principais.map((c) => <li key={c.id}><NavLink to={`/categoria/${c.slug}`}>{c.nome}</NavLink></li>)}
            <li><NavLink to="/ofertas">Ofertas</NavLink></li>
          </ul>
        </nav>
      </header>

      {menuAberto && (
        <>
          <div className="gaveta-fundo" onClick={() => setMenuAberto(false)} />
          <aside className="gaveta gaveta-esquerda" aria-label="Menu">
            <div className="gaveta-topo">
              <img src="/inniger-logo.webp" alt="Inniger" style={{ height: 30, width: "auto" }} />
              <button className="btn-icone" aria-label="Fechar menu" onClick={() => setMenuAberto(false)}><X size={22} /></button>
            </div>
            <nav className="gaveta-corpo" onClick={() => setMenuAberto(false)}>
              <Link to="/produtos">Todos os produtos</Link>
              {(vitrine?.categorias ?? []).map((c) => <Link key={c.id} to={`/categoria/${c.slug}`} style={c.paiId ? { paddingLeft: 16, fontWeight: 400 } : undefined}>{c.nome}</Link>)}
              <Link to="/ofertas">Ofertas</Link>
              <Link to="/novidades">Novidades</Link>
              <Link to={autenticado ? "/minha-conta" : "/login"}>{autenticado ? "Minha conta" : "Entrar ou criar conta"}</Link>
              <Link to="/acompanhar-pedido">Acompanhar pedido</Link>
              <Link to="/atendimento">Atendimento</Link>
            </nav>
          </aside>
        </>
      )}
    </>
  );
}
