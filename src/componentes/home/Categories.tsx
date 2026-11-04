const items = [
  ["Bem-estar íntimo", "Conheça possibilidades para seu conforto.", "category-pink", "01"],
  ["Autocuidado", "Pequenos rituais para se reconectar.", "category-sand", "02"],
  ["Acessórios", "Detalhes que acompanham suas descobertas.", "category-lilac", "03"],
  ["Relacionamentos", "Conexão, diálogo e experiências.", "category-peach", "04"],
];
export default function Categories() {
  return <section className="section-block container-site" id="categorias">
    <div className="section-heading"><div><span className="eyebrow">EXPLORE COM LIBERDADE</span><h2>Um universo de possibilidades</h2></div><p>Escolhas que respeitam seu tempo, seu corpo e sua individualidade.</p></div>
    <div className="category-grid">{items.map(([title, desc, tone, number]) => <a href="#produtos" className={`category-card ${tone}`} key={title}><span className="category-number">{number}</span><span className="category-orbit" /><div><h3>{title}</h3><p>{desc}</p><span className="text-link">Explorar categoria ↗</span></div></a>)}</div>
  </section>;
}
