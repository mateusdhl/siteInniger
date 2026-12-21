import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { chamar, mensagemErro } from "../../lib/api";
import { formatarData, formatarDataHora, reais, ROTULOS_STATUS_PEDIDO } from "../../lib/formato";
import { useSeo } from "../../lib/seo";

interface Acompanhamento {
  codigo: string; status: string; statusPagamento: string; criadoEm: string;
  itens: { nome: string; variacaoNome: string | null; quantidade: number; totalCentavos: number }[];
  valores: { totalCentavos: number }; frete: { nome: string; prazoMinDias: number; prazoMaxDias: number };
  envio: { codigoRastreio: string | null; transportadora: string | null; urlRastreio: string | null; enviadoEm: string | null; entregueEm: string | null };
  historico: { status: string; em: string }[];
}

export default function AcompanharPedido() {
  const [params] = useSearchParams();
  const [codigo, setCodigo] = useState(params.get("codigo") ?? "");
  const [email, setEmail] = useState("");
  const [resultado, setResultado] = useState<Acompanhamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  useSeo({ titulo: "Acompanhar pedido", semIndice: true });

  async function consultar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      setResultado(await chamar<Acompanhamento>("lojaApi", "acompanharPedido", { codigo: codigo.trim().toUpperCase(), email }));
    } catch (er) {
      setResultado(null);
      setErro(mensagemErro(er));
    } finally { setCarregando(false); }
  }

  return (
    <div className="pagina-estreita">
      <h1>Acompanhar pedido</h1>
      <p className="texto-suave">Informe o código do pedido (ex.: INN-AB12CD34) e o e-mail usado na compra.</p>
      <form onSubmit={consultar} className="bloco">
        <div className="grade-form">
          <label className="campo"><span>Código do pedido</span><input required value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="INN-…" /></label>
          <label className="campo"><span>E-mail</span><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>
        </div>
        {erro && <div className="alerta alerta-erro">{erro}</div>}
        <button className="btn btn-primario" disabled={carregando}>{carregando ? "Consultando…" : "Consultar"}</button>
      </form>
      {resultado && (
        <section className="bloco" aria-live="polite">
          <h2>Pedido {resultado.codigo}</h2>
          <p><span className="etiqueta">{ROTULOS_STATUS_PEDIDO[resultado.status] ?? resultado.status}</span> · feito em {formatarData(resultado.criadoEm)} · total {reais(resultado.valores.totalCentavos)}</p>
          {resultado.envio.codigoRastreio && <p>Rastreio: <strong>{resultado.envio.codigoRastreio}</strong> {resultado.envio.urlRastreio && <a className="btn-link" href={resultado.envio.urlRastreio} target="_blank" rel="noopener noreferrer">acompanhar</a>}</p>}
          <ul>{resultado.itens.map((i, n) => <li key={n}>{i.quantidade}× {i.nome}{i.variacaoNome ? ` (${i.variacaoNome})` : ""}</li>)}</ul>
          <ol className="linha-tempo">{resultado.historico.slice().reverse().map((h, n) => <li key={n}>{ROTULOS_STATUS_PEDIDO[h.status] ?? h.status} · <span className="texto-suave">{formatarDataHora(h.em)}</span></li>)}</ol>
        </section>
      )}
    </div>
  );
}
