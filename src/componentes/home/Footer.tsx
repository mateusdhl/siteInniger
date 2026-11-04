import { FiInstagram, FiMail } from "react-icons/fi";
export default function Footer() {
  return <footer className="site-footer"><div className="footer-main container-site">
    <div className="footer-brand"><a className="brand brand-footer" href="#inicio"><span className="brand-symbol">✳</span><span>inniger</span></a><p>Bem-estar, liberdade e acolhimento para viver sua intimidade do seu jeito.</p></div>
    <div className="footer-column"><h2>Institucional</h2><a href="#manifesto">Sobre a INNIGER</a><a href="#conteudos">Conteúdos</a><a href="#newsletter">Novidades</a></div>
    <div className="footer-column"><h2>Atendimento</h2><a href="mailto:oi@inniger.com.br"><FiMail /> Fale conosco</a><a href="#entrega">Entrega e privacidade</a><a href="#trocas">Trocas e devoluções</a></div>
    <div className="footer-column"><h2>Acompanhe</h2><a href="#instagram"><FiInstagram /> Instagram</a></div>
  </div><div className="footer-bottom container-site"><span>© {new Date().getFullYear()} INNIGER. Todos os direitos reservados.</span><span>Respeito, cuidado e discrição em cada detalhe.</span></div></footer>;
}
