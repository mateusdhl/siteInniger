import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useLoja } from "../contexto/contextos";
import { chamar, mensagemErro } from "../../lib/api";
import { abrirPreferenciasCookies } from "./BannerCookies";

export default function Rodape() {
  const { vitrine } = useLoja();
  const loja = vitrine?.loja;
  const [email, setEmail] = useState("");
  const [aceite, setAceite] = useState(false);
  const [estado, setEstado] = useState<{ ok: boolean; msg: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function inscrever(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    try {
      await chamar("lojaApi", "newsletter", { email, consentimento: aceite });
      setEstado({ ok: true, msg: "Inscrição confirmada. Você pode sair quando quiser." });
      setEmail("");
    } catch (erro) {
      setEstado({ ok: false, msg: mensagemErro(erro) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <footer className="rodape">
      <div className="container-site rodape-grade">
        <div>
          <Link to="/" className="rodape-logo" aria-label="Inniger"><img src="/inniger-logo.webp" alt="Inniger" width={107} height={34} loading="lazy" /></Link>
          <p style={{ fontSize: 14, maxWidth: 320 }}>Bem-estar íntimo com respeito, informação e discrição. Venda exclusiva para maiores de 18 anos.</p>
          <form onSubmit={inscrever} style={{ marginTop: 16 }}>
            <label htmlFor="newsletter" style={{ fontSize: 13, fontWeight: 600 }}>Receba novidades por e-mail</label>
            <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
              <input id="newsletter" className="entrada" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" style={{ minHeight: 40 }} />
              <button className="btn btn-primario btn-pequeno" disabled={enviando || !aceite}>Assinar</button>
            </div>
            <label className="caixa-marcacao" style={{ fontSize: 12, marginTop: 8 }}>
              <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
              <span>Aceito receber e-mails da Inniger conforme a <Link to="/privacidade" style={{ textDecoration: "underline" }}>Política de Privacidade</Link>.</span>
            </label>
            {estado && <p role="status" style={{ fontSize: 13, color: estado.ok ? "#9fe0b9" : "#ffb4ae" }}>{estado.msg}</p>}
          </form>
        </div>
        <div>
          <h3>Loja</h3>
          <ul>
            <li><Link to="/produtos">Todos os produtos</Link></li>
            <li><Link to="/novidades">Novidades</Link></li>
            <li><Link to="/ofertas">Ofertas</Link></li>
            <li><Link to="/sobre">Sobre a Inniger</Link></li>
          </ul>
        </div>
        <div>
          <h3>Ajuda</h3>
          <ul>
            <li><Link to="/acompanhar-pedido">Acompanhar pedido</Link></li>
            <li><Link to="/entrega">Entrega e embalagem discreta</Link></li>
            <li><Link to="/trocas-e-devolucoes">Trocas e devoluções</Link></li>
            <li><Link to="/atendimento">Atendimento</Link></li>
          </ul>
        </div>
        <div>
          <h3>Privacidade</h3>
          <ul>
            <li><Link to="/privacidade">Política de privacidade</Link></li>
            <li><Link to="/termos">Termos de uso</Link></li>
            <li><Link to="/cookies">Política de cookies</Link></li>
            <li><button type="button" className="btn-link" style={{ color: "#e9e3e1" }} onClick={abrirPreferenciasCookies}>Preferências de cookies</button></li>
          </ul>
        </div>
      </div>
      <div className="container-site rodape-base">
        <span>© {new Date().getFullYear()} {loja?.razaoSocial ?? "Inniger"}{loja?.cnpj ? ` · CNPJ ${loja.cnpj}` : ""}{loja?.endereco ? ` · ${loja.endereco}` : ""}</span>
        <span>Produtos para maiores de 18 anos. Imagens meramente ilustrativas.</span>
      </div>
    </footer>
  );
}
