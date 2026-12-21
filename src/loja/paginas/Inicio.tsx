import { Link } from "react-router-dom";
import { Lock, Package, ShieldCheck, Truck } from "lucide-react";
import { useLoja } from "../contexto/contextos";
import CartaoProduto from "../componentes/CartaoProduto";
import { reais } from "../../lib/formato";
import { useSeo } from "../../lib/seo";
import { ambiente } from "../../config/ambiente";

export default function Inicio() {
  const { vitrine, indice, carregando, erro, recarregar } = useLoja();
  useSeo({
    titulo: "Inniger | Sex shop e bem-estar íntimo com discrição",
    descricao: "Produtos de bem-estar íntimo, brinquedos, lingerie e cosméticos com embalagem discreta e compra segura. Exclusivo para maiores de 18 anos.",
    caminho: "/",
    jsonLd: { "@context": "https://schema.org", "@type": "OnlineStore", name: "Inniger", url: ambiente.urlSite, logo: `${ambiente.urlSite}/inniger-logo.png` },
  });

  const banner = vitrine?.banners.find((b) => b.posicao === "hero");
  const faixas = vitrine?.banners.filter((b) => b.posicao !== "hero") ?? [];
  const disponiveis = indice.filter((p) => p.d);
  const destaques = disponiveis.filter((p) => p.dq).slice(0, 8);
  const novidades = disponiveis.filter((p) => p.nv).sort((a, b) => b.cr - a.cr).slice(0, 8);
  const ofertas = disponiveis.filter((p) => p.po).slice(0, 8);
  const maisVendidos = disponiveis.slice().sort((a, b) => b.v - a.v).slice(0, 8);
  const categorias = (vitrine?.categorias ?? []).filter((c) => !c.paiId);
  const freteGratis = vitrine?.frete.freteGratisAcimaCentavos;

  const vitrineProdutos = (titulo: string, sobre: string, lista: typeof indice, link: string) => lista.length > 0 && (
    <section className="secao container-site" aria-labelledby={`t-${link}`}>
      <div className="secao-titulo">
        <div><span className="sobretitulo">{sobre}</span><h2 id={`t-${link}`}>{titulo}</h2></div>
        <Link to={link}>Ver todos</Link>
      </div>
      <div className="grade-produtos">{lista.map((p, i) => <CartaoProduto key={p.id} produto={p} prioridade={i < 2} />)}</div>
    </section>
  );

  return (
    <>
      <section className="banner-hero">
        <div className="banner-hero-texto">
          <span className="sobretitulo">Seu espaço de descoberta</span>
          <h1>{banner?.titulo || "O cuidado com você também faz parte do prazer."}</h1>
          <p>{banner?.subtitulo || "Bem-estar, autoconhecimento e liberdade para viver sua intimidade do seu jeito — com discrição do pedido à entrega."}</p>
          <div><Link className="btn btn-primario" to={banner?.link || "/produtos"}>{banner?.textoBotao || "Conheça a loja"}</Link></div>
        </div>
        <div className="banner-hero-imagem">
          <picture>
            {banner?.imagemMobileUrl && <source media="(max-width: 720px)" srcSet={banner.imagemMobileUrl} />}
            {!banner?.imagemUrl && <source type="image/avif" srcSet="/img-hero.avif" />}
            <img src={banner?.imagemUrl || "/img-hero.jpg"} alt="" fetchPriority="high" width={1400} height={1400} />
          </picture>
        </div>
      </section>

      <div className="container-site beneficios">
        <div className="beneficio"><Package size={26} /><div><strong>Embalagem discreta</strong>Sem marca nem descrição do conteúdo</div></div>
        <div className="beneficio"><Lock size={26} /><div><strong>Compra segura</strong>Dados protegidos e pagamento confirmado</div></div>
        <div className="beneficio"><Truck size={26} /><div><strong>Entrega para todo o Brasil</strong>{freteGratis ? `Frete grátis acima de ${reais(freteGratis)}*` : "Rastreamento do pedido"}</div></div>
        <div className="beneficio"><ShieldCheck size={26} /><div><strong>Privacidade (LGPD)</strong>Seus dados nunca são vendidos</div></div>
      </div>

      {erro && <div className="container-site" style={{ marginTop: 24 }}><div className="alerta alerta-erro">{erro} <button className="btn-link" onClick={() => void recarregar()}>Tentar novamente</button></div></div>}
      {carregando && <div className="container-site secao"><div className="grade-produtos">{Array.from({ length: 4 }, (_, i) => <div key={i} className="esqueleto" style={{ aspectRatio: "4/5" }} />)}</div></div>}

      {categorias.length > 0 && (
        <section className="secao container-site" aria-labelledby="t-categorias">
          <div className="secao-titulo"><div><span className="sobretitulo">Explore</span><h2 id="t-categorias">Categorias</h2></div></div>
          <div className="grade-categorias">
            {categorias.map((c) => <Link key={c.id} to={`/categoria/${c.slug}`} className="cartao-categoria"><strong>{c.nome}</strong>{c.descricao && <span>{c.descricao}</span>}</Link>)}
          </div>
        </section>
      )}

      {vitrineProdutos("Destaques", "Selecionados para você", destaques, "/produtos")}
      {faixas.map((b) => (
        <section key={b.id} className="container-site secao">
          <Link to={b.link || "/produtos"} className="cartao-categoria" style={{ minHeight: 160, backgroundImage: b.imagemUrl ? `url(${b.imagemUrl})` : undefined, backgroundSize: "cover" }}>
            <strong style={{ fontSize: 24 }}>{b.titulo}</strong><span>{b.subtitulo}</span>
          </Link>
        </section>
      ))}
      {vitrineProdutos("Ofertas", "Por tempo limitado", ofertas, "/ofertas")}
      {vitrineProdutos("Novidades", "Acabou de chegar", novidades, "/novidades")}
      {destaques.length === 0 && vitrineProdutos("Mais vendidos", "Preferidos", maisVendidos, "/produtos?ordem=mais_vendidos")}

      {!carregando && indice.length === 0 && !erro && (
        <div className="container-site vazio"><h2>Catálogo em preparação</h2><p>Novos produtos serão publicados em breve.</p></div>
      )}

      <section className="secao" style={{ background: "var(--ink)", color: "#fff" }}>
        <div className="container-site" style={{ maxWidth: 760, textAlign: "center" }}>
          <span className="sobretitulo" style={{ color: "#ff8eae" }}>Nosso compromisso</span>
          <h2 style={{ color: "#fff", fontFamily: "'Cormorant Garamond', serif", fontWeight: 500, fontSize: "clamp(28px,4vw,42px)" }}>Prazer com respeito, informação e liberdade.</h2>
          <p style={{ color: "#d9d1ce" }}>Seu pedido chega em embalagem neutra e, sempre que o meio de pagamento permite, a cobrança aparece com nome discreto. Tratamos seus dados conforme a LGPD e você pode pedir a exclusão a qualquer momento.</p>
        </div>
      </section>
    </>
  );
}
