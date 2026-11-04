const items = [
  ["Ritual de autocuidado", "AUTOCUIDADO", "Destaque", "product-a"],
  ["Bem-estar para descobrir", "BEM-ESTAR ÍNTIMO", "Novidade", "product-b"],
  ["Pequenos momentos", "ACESSÓRIOS", "", "product-c"],
  ["Conexão e cuidado", "RELACIONAMENTOS", "", "product-d"],
];
export default function FeaturedProducts() {
  return <section className="section-block products-section" id="produtos"><div className="container-site">
    <div className="section-heading"><div><span className="eyebrow">ESCOLHAS COM INTENÇÃO</span><h2>Descubra seus favoritos</h2></div><a className="text-link" href="#categorias">Ver todas as categorias ↗</a></div>
    <div className="product-grid">{items.map(([name, category, tag, shape]) => <article className="product-card" key={name}><div className={`product-art ${shape}`}>{tag && <span className="product-tag">{tag}</span>}<span className="product-art-mark">i.</span></div><p className="product-category">{category}</p><h3>{name}</h3><p className="product-price">Consulte a coleção</p></article>)}</div>
    <p className="catalog-note">Os produtos e valores serão conectados ao catálogo da loja na próxima etapa.</p>
  </div></section>;
}
