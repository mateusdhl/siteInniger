import { useEffect, useState } from "react";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import { PERMISSOES } from "../types/autenticacao";
import Carregando from "../loja/componentes/Carregando";
import { Titulo, deCentavos, paraCentavos } from "./comum";

interface Faixa { id: string; nome: string; transportadora: string; ufs: string[]; cepInicio: string | null; cepFim: string | null; valorCentavos: number; pesoBaseGramas: number; valorKgAdicionalCentavos: number; prazoMinDias: number; prazoMaxDias: number; ativo: boolean }
interface Config {
  frete: { freteGratisAcimaCentavos: number | null; freteGratisUfs: string[]; diasManuseio: number; faixas: Faixa[]; retirada: { ativo: boolean; descricao: string; prazoDias: number } };
  mostrarItensNosEmails: boolean; estoqueBaixoPadrao: number; pedidoMinimoCentavos: number; permitirCompraVisitante: boolean;
  loja: { nome: string; emailAtendimento: string; whatsapp: string | null; cnpj: string | null; razaoSocial: string | null; endereco: string | null; instagram: string | null; textoAvisoTopo: string | null };
}
interface Integracoes { pagamento: { id: string; disponivel: boolean }[]; frete: string[]; melhorEnvioConfigurado: boolean; email: { provedor: string; configurado: boolean }; urlLoja: string }

const NOMES_PAGAMENTO: Record<string, string> = { mercado_pago: "Mercado Pago (Pix, cartão, boleto)", pix_manual: "Pix direto (chave da loja)", simulado: "Simulado (somente emulador)" };
const nuloSeVazio = (s: string | null) => (s && s.trim() ? s.trim() : null);
const soDigitos = (s: string | null) => nuloSeVazio((s ?? "").replace(/\D/g, ""));
const listaUfs = (s: string) => s.toUpperCase().split(/[^A-Z]+/).filter((u) => u.length === 2);

export default function Configuracoes() {
  const { avisar } = useAvisos();
  const { possuiPermissao } = useAuth();
  const podeEditar = possuiPermissao(PERMISSOES.CONFIGURACOES_EDITAR);
  const [c, setC] = useState<Config | null>(null);
  const [integ, setInteg] = useState<Integracoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [textos, setTextos] = useState({ freteGratis: "", pedidoMinimo: "" });

  useEffect(() => {
    chamar<{ configuracao: Config; integracoes: Integracoes }>("adminApi", "configuracaoCarregar", {})
      .then((r) => { setC(r.configuracao); setInteg(r.integracoes); setTextos({ freteGratis: deCentavos(r.configuracao.frete.freteGratisAcimaCentavos), pedidoMinimo: deCentavos(r.configuracao.pedidoMinimoCentavos) }); })
      .catch((e) => setErro(mensagemErro(e)));
  }, []);

  if (erro) return <div className="alerta alerta-erro">{erro}</div>;
  if (!c || !integ) return <Carregando />;

  const loja = (campo: keyof Config["loja"], valor: string) => setC({ ...c, loja: { ...c.loja, [campo]: valor } });
  const frete = (parcial: Partial<Config["frete"]>) => setC({ ...c, frete: { ...c.frete, ...parcial } });
  const faixa = (i: number, parcial: Partial<Faixa>) => frete({ faixas: c.frete.faixas.map((f, j) => (j === i ? { ...f, ...parcial } : f)) });

  async function salvar() {
    if (!c) return;
    setSalvando(true);
    try {
      await chamar("adminApi", "configuracaoSalvar", {
        frete: { ...c.frete, freteGratisAcimaCentavos: paraCentavos(textos.freteGratis) },
        mostrarItensNosEmails: c.mostrarItensNosEmails,
        estoqueBaixoPadrao: c.estoqueBaixoPadrao,
        pedidoMinimoCentavos: paraCentavos(textos.pedidoMinimo) ?? 0,
        permitirCompraVisitante: c.permitirCompraVisitante,
        loja: {
          nome: c.loja.nome, emailAtendimento: c.loja.emailAtendimento,
          whatsapp: soDigitos(c.loja.whatsapp), cnpj: soDigitos(c.loja.cnpj),
          razaoSocial: nuloSeVazio(c.loja.razaoSocial), endereco: nuloSeVazio(c.loja.endereco),
          instagram: nuloSeVazio(c.loja.instagram), textoAvisoTopo: nuloSeVazio(c.loja.textoAvisoTopo),
        },
      });
      avisar("Configurações salvas. A vitrine foi atualizada.", "sucesso");
    } catch (e) { avisar(mensagemErro(e), "erro"); } finally { setSalvando(false); }
  }

  const novaFaixa = (): Faixa => ({ id: `faixa-${Date.now().toString(36)}`, nome: "Entrega padrão", transportadora: "Correios", ufs: [], cepInicio: null, cepFim: null, valorCentavos: 2000, pesoBaseGramas: 1000, valorKgAdicionalCentavos: 500, prazoMinDias: 3, prazoMaxDias: 10, ativo: true });

  return (
    <>
      <Titulo titulo="Configurações">{podeEditar && <button className="btn btn-primario btn-pequeno" disabled={salvando} onClick={() => void salvar()}>{salvando ? "Salvando…" : "Salvar alterações"}</button>}</Titulo>
      <fieldset disabled={!podeEditar} style={{ border: 0, padding: 0, margin: 0 }}>
        <section className="bloco">
          <h2>Integrações</h2>
          <p className="texto-pequeno texto-suave">As credenciais ficam somente no servidor (Secret Manager / variáveis das Functions). Aqui você vê apenas se estão ativas.</p>
          <table className="tabela"><tbody>
            {integ.pagamento.map((p) => <tr key={p.id}><td>{NOMES_PAGAMENTO[p.id] ?? p.id}</td><td>{p.disponivel ? <span className="etiqueta etiqueta-sucesso">Ativo</span> : <span className="etiqueta etiqueta-aviso">Sem credencial</span>}</td></tr>)}
            <tr><td>Frete: {integ.frete.join(", ")}</td><td>{integ.frete.includes("melhor_envio") ? (integ.melhorEnvioConfigurado ? <span className="etiqueta etiqueta-sucesso">Melhor Envio ativo</span> : <span className="etiqueta etiqueta-aviso">Melhor Envio sem token/CEP</span>) : <span className="etiqueta">Tabela própria</span>}</td></tr>
            <tr><td>E-mail ({integ.email.provedor})</td><td>{integ.email.configurado ? <span className="etiqueta etiqueta-sucesso">{integ.email.provedor === "console" ? "Somente log (desenvolvimento)" : "Ativo"}</span> : <span className="etiqueta etiqueta-aviso">Sem chave</span>}</td></tr>
            <tr><td>Endereço da loja</td><td>{integ.urlLoja}</td></tr>
          </tbody></table>
        </section>

        <section className="bloco">
          <h2>Dados da loja</h2>
          <div className="grade-campos">
            <label className="campo"><span>Nome</span><input value={c.loja.nome} onChange={(e) => loja("nome", e.target.value)} /></label>
            <label className="campo"><span>E-mail de atendimento</span><input type="email" value={c.loja.emailAtendimento} onChange={(e) => loja("emailAtendimento", e.target.value)} /></label>
            <label className="campo"><span>WhatsApp (DDD + número)</span><input inputMode="numeric" value={c.loja.whatsapp ?? ""} onChange={(e) => loja("whatsapp", e.target.value)} placeholder="5511999999999" /></label>
            <label className="campo"><span>CNPJ</span><input inputMode="numeric" value={c.loja.cnpj ?? ""} onChange={(e) => loja("cnpj", e.target.value)} /></label>
            <label className="campo"><span>Razão social</span><input value={c.loja.razaoSocial ?? ""} onChange={(e) => loja("razaoSocial", e.target.value)} /></label>
            <label className="campo"><span>Instagram (@)</span><input value={c.loja.instagram ?? ""} onChange={(e) => loja("instagram", e.target.value)} /></label>
          </div>
          <label className="campo"><span>Endereço (exibido no rodapé e nas políticas)</span><input value={c.loja.endereco ?? ""} onChange={(e) => loja("endereco", e.target.value)} /></label>
          <label className="campo"><span>Aviso no topo do site (opcional)</span><input maxLength={120} value={c.loja.textoAvisoTopo ?? ""} onChange={(e) => loja("textoAvisoTopo", e.target.value)} placeholder="Envio discreto para todo o Brasil" /></label>
        </section>

        <section className="bloco">
          <h2>Compra</h2>
          <div className="grade-campos">
            <label className="campo"><span>Pedido mínimo (R$)</span><input inputMode="decimal" value={textos.pedidoMinimo} onChange={(e) => setTextos({ ...textos, pedidoMinimo: e.target.value })} /></label>
            <label className="campo"><span>Alerta de estoque baixo (padrão)</span><input type="number" min={0} value={c.estoqueBaixoPadrao} onChange={(e) => setC({ ...c, estoqueBaixoPadrao: Number(e.target.value) })} /></label>
          </div>
          <label className="caixa"><input type="checkbox" checked={c.permitirCompraVisitante} onChange={(e) => setC({ ...c, permitirCompraVisitante: e.target.checked })} /> Permitir compra sem cadastro (visitante)</label>
          <label className="caixa"><input type="checkbox" checked={c.mostrarItensNosEmails} onChange={(e) => setC({ ...c, mostrarItensNosEmails: e.target.checked })} /> Mostrar nomes dos produtos nos e-mails (desligado = mais discrição)</label>
        </section>

        <section className="bloco">
          <h2>Frete</h2>
          <div className="grade-campos">
            <label className="campo"><span>Frete grátis acima de (R$, vazio = nunca)</span><input inputMode="decimal" value={textos.freteGratis} onChange={(e) => setTextos({ ...textos, freteGratis: e.target.value })} /></label>
            <label className="campo"><span>UFs com frete grátis (vazio = todas)</span><input value={c.frete.freteGratisUfs.join(", ")} onChange={(e) => frete({ freteGratisUfs: listaUfs(e.target.value) })} placeholder="SP, RJ" /></label>
            <label className="campo"><span>Dias de manuseio</span><input type="number" min={0} max={30} value={c.frete.diasManuseio} onChange={(e) => frete({ diasManuseio: Number(e.target.value) })} /></label>
          </div>
          <label className="caixa"><input type="checkbox" checked={c.frete.retirada.ativo} onChange={(e) => frete({ retirada: { ...c.frete.retirada, ativo: e.target.checked } })} /> Oferecer retirada no local</label>
          {c.frete.retirada.ativo && (
            <div className="grade-campos">
              <label className="campo"><span>Instruções de retirada</span><input value={c.frete.retirada.descricao} onChange={(e) => frete({ retirada: { ...c.frete.retirada, descricao: e.target.value } })} /></label>
              <label className="campo"><span>Prazo (dias)</span><input type="number" min={0} value={c.frete.retirada.prazoDias} onChange={(e) => frete({ retirada: { ...c.frete.retirada, prazoDias: Number(e.target.value) } })} /></label>
            </div>
          )}
          <h3 style={{ marginTop: 16 }}>Tabela de frete própria</h3>
          <p className="texto-pequeno texto-suave">Usada quando o Melhor Envio não está ativo ou não responde. Faixas filtram por UF e/ou intervalo de CEP; a mais barata que atender ao CEP é oferecida.</p>
          {c.frete.faixas.map((f, i) => (
            <div key={f.id} className="bloco" style={{ background: "var(--paper)" }}>
              <div className="grade-campos">
                <label className="campo"><span>Nome exibido</span><input value={f.nome} onChange={(e) => faixa(i, { nome: e.target.value })} /></label>
                <label className="campo"><span>Transportadora</span><input value={f.transportadora} onChange={(e) => faixa(i, { transportadora: e.target.value })} /></label>
                <label className="campo"><span>UFs (vazio = todas)</span><input value={f.ufs.join(", ")} onChange={(e) => faixa(i, { ufs: listaUfs(e.target.value) })} /></label>
                <label className="campo"><span>CEP inicial</span><input inputMode="numeric" value={f.cepInicio ?? ""} onChange={(e) => faixa(i, { cepInicio: soDigitos(e.target.value) })} /></label>
                <label className="campo"><span>CEP final</span><input inputMode="numeric" value={f.cepFim ?? ""} onChange={(e) => faixa(i, { cepFim: soDigitos(e.target.value) })} /></label>
                <label className="campo"><span>Valor base (R$)</span><input inputMode="decimal" defaultValue={deCentavos(f.valorCentavos)} onBlur={(e) => faixa(i, { valorCentavos: paraCentavos(e.target.value) ?? 0 })} /></label>
                <label className="campo"><span>Peso incluído (g)</span><input type="number" min={0} value={f.pesoBaseGramas} onChange={(e) => faixa(i, { pesoBaseGramas: Number(e.target.value) })} /></label>
                <label className="campo"><span>Por kg adicional (R$)</span><input inputMode="decimal" defaultValue={deCentavos(f.valorKgAdicionalCentavos)} onBlur={(e) => faixa(i, { valorKgAdicionalCentavos: paraCentavos(e.target.value) ?? 0 })} /></label>
                <label className="campo"><span>Prazo mín. (dias úteis)</span><input type="number" min={0} value={f.prazoMinDias} onChange={(e) => faixa(i, { prazoMinDias: Number(e.target.value) })} /></label>
                <label className="campo"><span>Prazo máx.</span><input type="number" min={0} value={f.prazoMaxDias} onChange={(e) => faixa(i, { prazoMaxDias: Number(e.target.value) })} /></label>
              </div>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <label className="caixa"><input type="checkbox" checked={f.ativo} onChange={(e) => faixa(i, { ativo: e.target.checked })} /> Ativa</label>
                <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => frete({ faixas: c.frete.faixas.filter((_, j) => j !== i) })}>Remover faixa</button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => frete({ faixas: [...c.frete.faixas, novaFaixa()] })}>Adicionar faixa</button>
        </section>
      </fieldset>
    </>
  );
}
