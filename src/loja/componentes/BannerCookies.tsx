import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

/* Hoje a loja usa somente armazenamento essencial (sessão, carrinho,
   segurança/App Check). Não há cookies de publicidade ou análise.
   Se forem adicionados, devem respeitar `consentimentoCookies().analise`. */

const CHAVE = "inniger:cookies";
const VERSAO = 1;
const EVENTO = "inniger:abrir-cookies";

interface Consentimento { versao: number; analise: boolean; em: string }

export function consentimentoCookies(): Consentimento | null {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Consentimento | null;
    return c?.versao === VERSAO ? c : null;
  } catch { return null; }
}

export function abrirPreferenciasCookies() {
  window.dispatchEvent(new Event(EVENTO));
}

export default function BannerCookies() {
  const [visivel, setVisivel] = useState(() => consentimentoCookies() === null);
  const [detalhes, setDetalhes] = useState(false);
  const [analise, setAnalise] = useState(() => consentimentoCookies()?.analise ?? false);

  useEffect(() => {
    const abrir = () => { setVisivel(true); setDetalhes(true); };
    window.addEventListener(EVENTO, abrir);
    return () => window.removeEventListener(EVENTO, abrir);
  }, []);

  function salvar(valorAnalise: boolean) {
    localStorage.setItem(CHAVE, JSON.stringify({ versao: VERSAO, analise: valorAnalise, em: new Date().toISOString() }));
    setVisivel(false);
  }

  if (!visivel) return null;
  return (
    <div className="banner-cookies" role="dialog" aria-label="Preferências de cookies">
      <p>
        Usamos apenas cookies e armazenamento <strong>essenciais</strong> para manter sua sessão, seu carrinho e a segurança da loja.
        Não usamos cookies de publicidade. <Link to="/cookies" style={{ textDecoration: "underline" }}>Saiba mais</Link>.
      </p>
      {detalhes && (
        <div style={{ flexBasis: "100%", fontSize: 13 }}>
          <label className="caixa-marcacao"><input type="checkbox" checked disabled /> <span><strong>Essenciais</strong> — login, carrinho, prevenção de fraude (sempre ativos).</span></label>
          <label className="caixa-marcacao"><input type="checkbox" checked={analise} onChange={(e) => setAnalise(e.target.checked)} /> <span><strong>Medição de audiência</strong> — estatísticas anônimas de uso, se vierem a ser ativadas.</span></label>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {detalhes
          ? <button className="btn btn-primario btn-pequeno" onClick={() => salvar(analise)}>Salvar preferências</button>
          : <button className="btn btn-secundario btn-pequeno" onClick={() => setDetalhes(true)}>Personalizar</button>}
        <button className="btn btn-primario btn-pequeno" onClick={() => salvar(detalhes ? analise : false)}>Entendi</button>
      </div>
    </div>
  );
}
