import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signInAnonymously } from "firebase/auth";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { auth, db } from "../../firebase";
import { useAuth } from "../../hooks/useAuth";
import { useCarrinho, useLoja } from "../contexto/contextos";
import { useCotacao } from "../cotacao";
import { chamar, ErroApi, mensagemErro, novaChaveIdempotencia } from "../../lib/api";
import { cpfValido, mascaraCep, mascaraCpf, mascaraTelefone, reais, somenteDigitos } from "../../lib/formato";
import { useSeo } from "../../lib/seo";

interface Endereco { destinatario: string; cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; referencia: string }
interface EnderecoSalvo extends Endereco { id: string; apelido: string; principal: boolean }
interface ResultadoPedido { pedidoId: string; codigo: string; pagamento: { provedor: string; urlPagamento: string | null; pixCopiaECola: string | null; expiraEm: string | null; erro: string | null } }

const ENDERECO_VAZIO: Endereco = { destinatario: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", referencia: "" };
const ROTULO_METODO: Record<string, string> = { pix: "Pix", cartao: "Cartão de crédito", boleto: "Boleto", checkout: "Cartão, Pix ou boleto (Mercado Pago)" };

export default function Checkout() {
  const { itens, limpar } = useCarrinho();
  const { vitrine } = useLoja();
  const { cliente, autenticado, inicializando } = useAuth();
  const navegar = useNavigate();
  useSeo({ titulo: "Finalizar compra", semIndice: true });

  const [modoVisitante, setModoVisitante] = useState(false);
  const [dados, setDados] = useState({ nome: "", email: "", telefone: "", cpf: "" });
  const [endereco, setEndereco] = useState<Endereco>(ENDERECO_VAZIO);
  const [salvos, setSalvos] = useState<EnderecoSalvo[]>([]);
  const [freteId, setFreteId] = useState<string | null>(null);
  const [pagamento, setPagamento] = useState<{ provedor: string; metodo: string } | null>(null);
  const [cupom] = useState<string | null>(() => sessionStorage.getItem("inniger:cupom"));
  const [observacao, setObservacao] = useState("");
  const [declaracoes, setDeclaracoes] = useState({ maioridade: false, termos: false });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [errosCampos, setErrosCampos] = useState<Record<string, string>>({});
  const [buscandoCep, setBuscandoCep] = useState(false);
  // Uma chave por tentativa: reenvios do mesmo formulário não duplicam o pedido.
  const [chave, setChave] = useState(() => sessionStorage.getItem("inniger:chave-checkout") ?? novaChaveIdempotencia());
  useEffect(() => { sessionStorage.setItem("inniger:chave-checkout", chave); }, [chave]);

  const cepValido = somenteDigitos(endereco.cep).length === 8 ? somenteDigitos(endereco.cep) : null;
  const { cotacao, carregando, erro: erroCotacao } = useCotacao(itens, cepValido, cupom);

  // Preenche dados da conta logada.
  useEffect(() => {
    if (!cliente) return;
    const uid = cliente.uid;
    setDados((d) => ({ ...d, nome: d.nome || cliente.nome || "", email: cliente.email ?? d.email }));
    void getDoc(doc(db, "clientes", uid)).then((snap) => {
      const c = snap.data();
      if (c) setDados((d) => ({ nome: d.nome || c.nome || "", email: cliente.email ?? d.email, telefone: d.telefone || mascaraTelefone(c.telefone ?? ""), cpf: d.cpf || mascaraCpf(c.cpf ?? "") }));
    }).catch(() => undefined);
    void getDocs(collection(db, "clientes", uid, "enderecos")).then((snap) => {
      const lista = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EnderecoSalvo, "id">) }));
      setSalvos(lista);
      const principal = lista.find((e) => e.principal) ?? lista[0];
      if (principal) setEndereco((e) => (e.cep ? e : { ...ENDERECO_VAZIO, ...principal, complemento: principal.complemento ?? "", referencia: principal.referencia ?? "", cep: mascaraCep(principal.cep) }));
    }).catch(() => undefined);
  }, [cliente]);

  // Seleciona automaticamente a opção de frete e pagamento mais simples.
  useEffect(() => {
    const opcoes = cotacao?.opcoesFrete ?? [];
    if (opcoes.length && !opcoes.some((o) => o.id === freteId)) setFreteId(opcoes.slice().sort((a, b) => a.valorCentavos - b.valorCentavos)[0].id);
    if (!opcoes.length && freteId) setFreteId(null);
    const formas = cotacao?.formasPagamento ?? [];
    if (formas.length && !pagamento) setPagamento({ provedor: formas[0].provedor, metodo: formas[0].metodos[0] });
  }, [cotacao, freteId, pagamento]);

  const frete = cotacao?.opcoesFrete?.find((o) => o.id === freteId) ?? null;
  const total = useMemo(() => cotacao ? cotacao.subtotalCentavos - cotacao.descontoCentavos + (frete?.valorCentavos ?? 0) : 0, [cotacao, frete]);
  const identificado = autenticado || modoVisitante;

  async function buscarCep() {
    if (!cepValido) return;
    setBuscandoCep(true);
    try {
      const r = await chamar<{ uf: string | null; cidade: string; bairro: string; logradouro: string }>("lojaApi", "consultarCep", { cep: cepValido });
      setEndereco((e) => ({ ...e, uf: r.uf ?? e.uf, cidade: r.cidade || e.cidade, bairro: r.bairro || e.bairro, logradouro: r.logradouro || e.logradouro }));
    } catch { /* preenchimento manual */ } finally { setBuscandoCep(false); }
  }

  function validar(): boolean {
    const e: Record<string, string> = {};
    if (dados.nome.trim().length < 3) e.nome = "Informe o nome completo.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) e.email = "E-mail inválido.";
    if (somenteDigitos(dados.telefone).length < 10) e.telefone = "Telefone com DDD.";
    if (!cpfValido(dados.cpf)) e.cpf = "CPF inválido.";
    if (!cepValido) e.cep = "CEP inválido.";
    if (endereco.destinatario.trim().length < 3) e.destinatario = "Informe quem vai receber.";
    if (!endereco.logradouro.trim()) e.logradouro = "Informe a rua.";
    if (!endereco.numero.trim()) e.numero = "Informe o número (ou S/N).";
    if (!endereco.bairro.trim()) e.bairro = "Informe o bairro.";
    if (!endereco.cidade.trim()) e.cidade = "Informe a cidade.";
    if (!/^[A-Za-z]{2}$/.test(endereco.uf)) e.uf = "UF inválida.";
    setErrosCampos(e);
    return Object.keys(e).length === 0;
  }

  async function finalizar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    if (!validar()) { setErro("Revise os campos destacados."); return; }
    if (!frete) { setErro("Escolha uma opção de entrega."); return; }
    if (!pagamento) { setErro("Escolha a forma de pagamento."); return; }
    if (!declaracoes.maioridade || !declaracoes.termos) { setErro("Confirme as declarações para continuar."); return; }
    if (cotacao?.problemas.length) { setErro("Há itens indisponíveis no carrinho. Volte ao carrinho para ajustar."); return; }
    setEnviando(true);
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const r = await chamar<ResultadoPedido>("lojaApi", "criarPedido", {
        itens: itens.map((i) => ({ produtoId: i.produtoId, variacaoId: i.variacaoId, quantidade: i.quantidade })),
        cliente: { nome: dados.nome, email: dados.email, telefone: somenteDigitos(dados.telefone), cpf: somenteDigitos(dados.cpf) },
        endereco: { ...endereco, cep: somenteDigitos(endereco.cep), uf: endereco.uf.toUpperCase(), complemento: endereco.complemento || null, referencia: endereco.referencia || null },
        freteId: frete.id,
        cupom,
        pagamento,
        observacao: observacao.trim() || null,
        chaveIdempotencia: chave,
        declaracoes,
      });
      limpar();
      sessionStorage.removeItem("inniger:cupom");
      sessionStorage.removeItem("inniger:chave-checkout");
      setChave(novaChaveIdempotencia());
      if (r.pagamento.urlPagamento && !r.pagamento.pixCopiaECola) {
        window.location.assign(r.pagamento.urlPagamento);
        return;
      }
      navegar(`/pedido/${r.pedidoId}`, { state: { novo: true, pagamento: r.pagamento } });
    } catch (e) {
      if (e instanceof ErroApi && e.campos.length) setErrosCampos(Object.fromEntries(e.campos.map((c) => [c.campo.split(".").pop() ?? c.campo, c.mensagem])));
      setErro(mensagemErro(e));
    } finally {
      setEnviando(false);
    }
  }

  if (itens.length === 0) {
    return <div className="container-site vazio"><h1>Carrinho vazio</h1><Link className="btn btn-primario" to="/produtos">Ver produtos</Link></div>;
  }

  const campo = (nome: keyof typeof dados, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, mascara?: (v: string) => string) => (
    <label className="campo">
      <span>{rotulo}</span>
      <input value={dados[nome]} onChange={(e) => setDados((d) => ({ ...d, [nome]: mascara ? mascara(e.target.value) : e.target.value }))} aria-invalid={Boolean(errosCampos[nome])} {...props} />
      {errosCampos[nome] && <span className="erro-campo">{errosCampos[nome]}</span>}
    </label>
  );
  const campoEnd = (nome: keyof Endereco, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, classe = "") => (
    <label className={`campo ${classe}`}>
      <span>{rotulo}</span>
      <input value={endereco[nome]} onChange={(e) => setEndereco((d) => ({ ...d, [nome]: nome === "cep" ? mascaraCep(e.target.value) : e.target.value }))} aria-invalid={Boolean(errosCampos[nome])} {...props} />
      {errosCampos[nome] && <span className="erro-campo">{errosCampos[nome]}</span>}
    </label>
  );

  return (
    <div className="container-site pagina">
      <h1>Finalizar compra</h1>
      <ol className="etapas" aria-label="Etapas">
        <li className={identificado ? "feita" : undefined} aria-current={!identificado ? "step" : undefined}>1. Identificação</li>
        <li aria-current={identificado ? "step" : undefined}>2. Entrega e pagamento</li>
        <li>3. Confirmação</li>
      </ol>

      {!inicializando && !identificado ? (
        <div className="cartoes" style={{ maxWidth: 760 }}>
          <div className="cartao">
            <h2 style={{ fontSize: 18 }}>Já tenho conta</h2>
            <p className="texto-suave texto-pequeno">Acompanhe pedidos, salve endereços e favoritos.</p>
            <Link className="btn btn-primario btn-bloco" to="/login" state={{ voltar: "/checkout" }}>Entrar</Link>
            <Link className="btn-link" to="/cadastro" state={{ voltar: "/checkout" }} style={{ display: "inline-block", marginTop: 10 }}>Criar conta</Link>
          </div>
          {vitrine?.permitirCompraVisitante !== false && (
            <div className="cartao">
              <h2 style={{ fontSize: 18 }}>Comprar sem cadastro</h2>
              <p className="texto-suave texto-pequeno">Você acompanha o pedido pelo código e e-mail informados.</p>
              <button className="btn btn-secundario btn-bloco" onClick={() => setModoVisitante(true)}>Continuar como visitante</button>
            </div>
          )}
        </div>
      ) : (
        <form className="layout-compra" onSubmit={finalizar} noValidate>
          <div>
            {erro && <div className="alerta alerta-erro">{erro}</div>}
            {erroCotacao && <div className="alerta alerta-erro">{erroCotacao}</div>}
            {cotacao?.problemas.map((p) => <div key={`${p.produtoId}-${p.variacaoId}`} className="alerta alerta-aviso">{p.mensagem} <Link to="/carrinho" className="btn-link">Ajustar carrinho</Link></div>)}

            <section className="bloco" aria-labelledby="t-dados">
              <h2 id="t-dados">Seus dados</h2>
              <div className="grade-form">
                {campo("nome", "Nome completo", { autoComplete: "name", required: true })}
                {campo("email", "E-mail", { type: "email", autoComplete: "email", required: true, readOnly: Boolean(cliente?.email) })}
                {campo("telefone", "Celular com DDD", { inputMode: "tel", autoComplete: "tel", required: true }, mascaraTelefone)}
                {campo("cpf", "CPF", { inputMode: "numeric", required: true }, mascaraCpf)}
              </div>
              <p className="texto-pequeno texto-suave">O CPF é exigido para a nota fiscal e o envio. Usamos seus dados apenas para processar o pedido (veja a <Link to="/privacidade" className="btn-link">Política de Privacidade</Link>).</p>
            </section>

            <section className="bloco" aria-labelledby="t-endereco">
              <h2 id="t-endereco">Endereço de entrega</h2>
              {salvos.length > 0 && (
                <label className="campo">
                  <span>Endereços salvos</span>
                  <select onChange={(e) => { const s = salvos.find((x) => x.id === e.target.value); if (s) setEndereco({ ...ENDERECO_VAZIO, ...s, complemento: s.complemento ?? "", referencia: s.referencia ?? "", cep: mascaraCep(s.cep) }); }} defaultValue="">
                    <option value="" disabled>Escolher…</option>
                    {salvos.map((s) => <option key={s.id} value={s.id}>{s.apelido} — {s.logradouro}, {s.numero}</option>)}
                  </select>
                </label>
              )}
              <div className="grade-form">
                {campoEnd("cep", buscandoCep ? "CEP (buscando…)" : "CEP", { inputMode: "numeric", autoComplete: "postal-code", onBlur: () => void buscarCep(), required: true })}
                {campoEnd("destinatario", "Destinatário", { autoComplete: "name", required: true })}
                {campoEnd("logradouro", "Rua / avenida", { autoComplete: "address-line1", required: true }, "inteiro")}
                {campoEnd("numero", "Número", { required: true })}
                {campoEnd("complemento", "Complemento (opcional)", { autoComplete: "address-line2" })}
                {campoEnd("bairro", "Bairro", { required: true })}
                {campoEnd("cidade", "Cidade", { autoComplete: "address-level2", required: true })}
                {campoEnd("uf", "UF", { maxLength: 2, autoComplete: "address-level1", required: true })}
                {campoEnd("referencia", "Ponto de referência (opcional)")}
              </div>
            </section>

            <section className="bloco" aria-labelledby="t-frete">
              <h2 id="t-frete">Entrega</h2>
              {!cepValido && <p className="texto-suave">Informe o CEP para ver as opções.</p>}
              {cotacao?.erroFrete && <div className="alerta alerta-aviso">{cotacao.erroFrete}</div>}
              <div className="escolhas">
                {(cotacao?.opcoesFrete ?? []).map((o) => (
                  <label key={o.id} className="escolha">
                    <input type="radio" name="frete" checked={freteId === o.id} onChange={() => setFreteId(o.id)} />
                    <span><strong>{o.nome}</strong><br /><span className="texto-pequeno texto-suave">{o.provedor === "retirada" ? "Retirada combinada com a loja" : `${o.prazoMinDias === o.prazoMaxDias ? o.prazoMaxDias : `${o.prazoMinDias} a ${o.prazoMaxDias}`} dias úteis após a postagem`}</span></span>
                    <span className="valor">{o.valorCentavos === 0 ? "Grátis" : reais(o.valorCentavos)}</span>
                  </label>
                ))}
              </div>
              <p className="texto-pequeno texto-suave">Enviamos em embalagem neutra, sem marca da loja nem descrição do conteúdo.</p>
            </section>

            <section className="bloco" aria-labelledby="t-pagamento">
              <h2 id="t-pagamento">Pagamento</h2>
              <div className="escolhas">
                {(cotacao?.formasPagamento ?? []).flatMap((f) => f.metodos.map((m) => (
                  <label key={`${f.provedor}-${m}`} className="escolha">
                    <input type="radio" name="pagamento" checked={pagamento?.provedor === f.provedor && pagamento.metodo === m} onChange={() => setPagamento({ provedor: f.provedor, metodo: m })} />
                    <span><strong>{f.provedor === "simulado" ? `${ROTULO_METODO[m] ?? m} (teste local)` : f.provedor === "mercadopago" ? ROTULO_METODO.checkout : ROTULO_METODO[m] ?? m}</strong><br />
                      <span className="texto-pequeno texto-suave">{f.provedor === "pix_manual" ? "QR Code e código copia-e-cola; a confirmação é feita pela loja após o recebimento." : f.provedor === "mercadopago" ? "Você será direcionado ao ambiente seguro do Mercado Pago." : f.confirmacaoAutomatica ? "Confirmação automática." : ""}</span>
                    </span>
                  </label>
                )))}
              </div>
              <p className="texto-pequeno texto-suave">A Inniger não armazena dados de cartão.</p>
            </section>

            <section className="bloco">
              <label className="campo"><span>Observações para a loja (opcional)</span><textarea maxLength={500} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
              <label className="caixa-marcacao"><input type="checkbox" checked={declaracoes.maioridade} onChange={(e) => setDeclaracoes((d) => ({ ...d, maioridade: e.target.checked }))} /><span>Declaro que tenho 18 anos ou mais.</span></label>
              <label className="caixa-marcacao"><input type="checkbox" checked={declaracoes.termos} onChange={(e) => setDeclaracoes((d) => ({ ...d, termos: e.target.checked }))} /><span>Li e aceito os <Link to="/termos" target="_blank" className="btn-link">Termos de uso</Link>, a <Link to="/privacidade" target="_blank" className="btn-link">Política de Privacidade</Link> e a <Link to="/trocas-e-devolucoes" target="_blank" className="btn-link">Política de trocas</Link>.</span></label>
            </section>
          </div>

          <aside className="resumo" aria-label="Resumo do pedido">
            <h2 style={{ fontSize: 18, fontFamily: "Inter, sans-serif" }}>Resumo</h2>
            {(cotacao?.linhas ?? []).map((l) => (
              <div key={`${l.produtoId}-${l.variacaoId}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, marginBottom: 8 }}>
                <span>{l.quantidade}× {l.nome}{l.variacaoNome ? ` (${l.variacaoNome})` : ""}</span><span>{reais(l.totalCentavos)}</span>
              </div>
            ))}
            <dl style={{ marginTop: 12 }}>
              <dt>Subtotal</dt><dd>{reais(cotacao?.subtotalCentavos ?? 0)}</dd>
              {(cotacao?.descontoCentavos ?? 0) > 0 && <><dt>Desconto ({cotacao?.cupom?.codigo})</dt><dd className="texto-ok">− {reais(cotacao!.descontoCentavos)}</dd></>}
              <dt>Frete</dt><dd>{frete ? (frete.valorCentavos === 0 ? "Grátis" : reais(frete.valorCentavos)) : "—"}</dd>
              <dt className="total">Total</dt><dd className="total">{reais(total)}</dd>
            </dl>
            {cotacao?.cupom && !cotacao.cupom.valido && <p className="erro-campo texto-pequeno">{cotacao.cupom.mensagem}</p>}
            {erro && <p className="erro-campo texto-pequeno" role="alert">{erro}</p>}
            <button className="btn btn-primario btn-bloco" disabled={enviando || carregando || !cotacao || !frete || !pagamento}>
              {enviando ? "Criando pedido…" : "Confirmar pedido"}
            </button>
            <p className="texto-pequeno texto-suave" style={{ marginTop: 10 }}>Preços, estoque e frete são confirmados pelo servidor no momento do pedido.</p>
          </aside>
        </form>
      )}
    </div>
  );
}
