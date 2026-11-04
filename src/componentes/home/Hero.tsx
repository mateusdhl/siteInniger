export default function Hero() {
  return <section className="hero-section" id="inicio">
    <div className="hero-copy">
      <span className="eyebrow">SEU ESPAÇO DE DESCOBERTA</span>
      <h1>O cuidado com você também faz parte do prazer.</h1>
      <p>Bem-estar, autoconhecimento e liberdade para viver sua intimidade do seu jeito.</p>
      <a className="button button-primary" href="#categorias">Conheça a loja</a>
    </div>
    <div className="hero-art" role="img" aria-label="Composição abstrata em tons de rosa e nude">
      <img src="/img-hero.jpg" alt="" className="hero-art-image" />
      <span className="hero-art-caption">CUIDAR DE SI É UM ATO DE LIBERDADE</span>
    </div>
  </section>;
}
