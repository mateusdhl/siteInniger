import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { Lock, Minus, Package, Plus, RotateCcw, Truck } from "lucide-react";
import { db } from "../../firebase";
import { useAvisos, useCarrinho, useLoja } from "../contexto/contextos";
import { carregarProduto, relacionados, type ProdutoPublico, type VariacaoPublica } from "../../lib/catalogo";
import { chamar, mensagemErro } from "../../lib/api";
import { formatarData, mascaraCep, reais, somenteDigitos } from "../../lib/formato";
import { useSeo } from "../../lib/seo";
import { ambiente } from "../../config/ambiente";
import Preco from "../componentes/Preco";
import CartaoProduto from "../componentes/CartaoProduto";
import Carregando from "../componentes/Carregando";
import BotaoFavorito from "../componentes/BotaoFavorito";

interface OpcaoFreteCotada { id: string; nome: string; valorCentavos: number; prazoMinDias: number; prazoMaxDias: number }
interface Avaliacao { id: string; nota: number; titulo: string; comentario: string; nomeExibicao: string; criadoEm: unknown }

export default function Produto() {
  const { slug } = useParams();
  const { indice, vitrine, carregando: carregandoLoja } = useLoja();
  const { adicionar, setAberto } = useCarrinho();
  const { avisar } = useAvisos();
  const navegar = useNavigate();
  const entrada = indice.find((e) => e.s === slug);
  const [produto, setProduto] = useState<ProdutoPublico | null>(null);
  const [estado, setEstado] = useState<"carregando" | "ok" | "ausente">("carregando");
  const [imagem, setImagem] = useState(0);
  const [selecao, setSelecao] = useState<Record<string, string>>({});
  const [quantidade, setQuantidade] = useState(1);
  const [cep, setCep] = useState("");
  const [frete, setFrete] = useState<{ opcoes: OpcaoFreteCotada[] | null; erro: string | null; carregando: boolean }>({ opcoes: null, erro: null, carregando: false });
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);

  useEffect(() => {
    if (carregandoLoja) return;
    if (!entrada) { setEstado("ausente"); return; }
    let ativo = true;
    setEstado("carregando");
    carregarProduto(entrada.id).then((p) => {
      if (!ativo) return;
      setProduto(p);
      setEstado(p ? "ok" : "ausente");
      setImagem(0);
      setSelecao({});
      setQuantidade(1);
    }).catch(() => ativo && setEstado("ausente"));
    getDocs(query(collection(db, "avaliacoes"), where("produtoId", "==", entrada.id), where("status", "==", "aprovada"), orderBy("criadoEm", "desc"), limit(20)))
      .then((snap) => ativo && setAvaliacoes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Avaliacao, "id">) }))))
      .catch(() => undefined);
    return () => { ativo = false; };
  }, [entrada, carregandoLoja]);

  const variacao: VariacaoPublica | null = useMemo(() => {
    if (!produto || produto.variacoes.length === 0) return null;
    return produto.variacoes.find((v) => produto.opcoes.every((o) => v.atributos[o] === selecao[o])) ?? null;
  }, [produto, selecao]);

  const categoria = produto ? vitrine?.categorias.find((c) => produto.categoriaIds.includes(c.id) && !c.paiId) : null;
  useSeo({
    titulo: produto?.seoTitulo || produto?.nome || "Produto",
    descricao: produto?.seoDescricao || produto?.descricaoCurta,
    caminho: `/produto/${slug}`,
    imagem: produto?.imagens[0]?.url,
    tipo: "product",
    jsonLd: produto ? {
      "@context": "https://schema.org", "@type": "Product", name: produto.nome, sku: produto.sku,
      image: produto.imagens.map((i) => i.url), description: produto.descricaoCurta,
      ...(produto.marca ? { brand: { "@type": "Brand", name: produto.marca } } : {}),
      ...(produto.totalAvaliacoes > 0 && produto.avaliacaoMedia ? { aggregateRating: { "@type": "AggregateRating", ratingValue: produto.avaliacaoMedia, reviewCount: produto.totalAvaliacoes } } : {}),
      offers: { "@type": "Offer", priceCurrency: "BRL", price: (produto.precoCentavos / 100).toFixed(2), availability: produto.disponivel ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${ambiente.urlSite}/produto/${produto.slug}` },
    } : null,
  });

  if (carregandoLoja || estado === "carregando") return <Carregando />;
  if (estado === "ausente" || !produto) {
    return <div className="container-site vazio"><h1>Produto indisponível</h1><p>Este produto não está mais à venda ou o endereço mudou.</p><Link className="btn btn-primario" to="/produtos">Ver produtos</Link></div>;
  }

  const temVariacoes = produto.variacoes.length > 0;
  const preco = variacao ? variacao.precoCentavos : produto.precoCentavos;
  const precoOriginal = variacao ? variacao.precoOriginalCentavos : produto.precoOriginalCentavos;
  const disponivel = temVariacoes ? (variacao ? variacao.disponivel : produto.disponivel) : produto.disponivel;
  const ultimas = variacao ? variacao.ultimasUnidades : produto.ultimasUnidades;
  const podeComprar = disponivel && (!temVariacoes || variacao !== null);

  function valoresDisponiveis(opcao: string, valor: string) {
    return produto!.variacoes.some((v) => v.atributos[opcao] === valor && v.disponivel && produto!.opcoes.every((o) => o === opcao || !selecao[o] || v.atributos[o] === selecao[o]));
  }

  function noCarrinho(irParaCheckout: boolean) {
    if (!podeComprar) return;
    adicionar({
      produtoId: produto!.id, variacaoId: variacao?.id ?? null, quantidade,
      nome: produto!.nome, variacaoNome: variacao?.nome ?? null, imagem: produto!.imagens[0]?.url ?? null,
      slug: produto!.slug, precoCentavos: preco,
    });
    if (irParaCheckout) navegar("/checkout");
    else { setAberto(true); avisar("Produto adicionado ao carrinho.", "sucesso"); }
  }

  async function cotarFrete() {
    const digitos = somenteDigitos(cep);
    if (digitos.length !== 8) { setFrete({ opcoes: null, erro: "Informe um CEP com 8 dígitos.", carregando: false }); return; }
    setFrete({ opcoes: null, erro: null, carregando: true });
    try {
      const r = await chamar<{ opcoesFrete: OpcaoFreteCotada[] | null; erroFrete: string | null }>("lojaApi", "cotar", {
        itens: [{ produtoId: produto!.id, variacaoId: variacao?.id ?? (temVariacoes ? produto!.variacoes.find((v) => v.disponivel)?.id ?? null : null), quantidade }], cep: digitos,
      });
      setFrete({ opcoes: r.opcoesFrete, erro: r.erroFrete, carregando: false });
    } catch (erro) {
      setFrete({ opcoes: null, erro: mensagemErro(erro), carregando: false });
    }
  }

  const imagens = produto.imagens.length ? produto.imagens : [{ url: "", alt: "" }];
  // Só monta o endereço do YouTube com identificador de 11 caracteres válidos.
  const videosValidos = produto.videos.filter((v) => v.tipo === "arquivo" || /^[A-Za-z0-9_-]{11}$/.test(v.youtubeId));
  const lista = relacionados(indice, produto);

  return (
    <div className="container-site pagina">
      <nav className="migalhas" aria-label="Você está em">
        <Link to="/">Início</Link> /{categoria && <><Link to={`/categoria/${categoria.slug}`}>{categoria.nome}</Link> /</>} <span>{produto.nome}</span>
      </nav>
      <div className="produto">
        <div>
          <div className="galeria-principal">
            {imagens[imagem]?.url ? <img src={imagens[imagem].url} alt={imagens[imagem].alt || produto.nome} width={800} height={1000} fetchPriority="high" /> : <div className="esqueleto" style={{ width: "100%", height: "100%" }} />}
          </div>
          {imagens.length > 1 && (
            <div className="galeria-miniaturas" role="group" aria-label="Imagens do produto">
              {imagens.map((img, i) => <button key={img.url} aria-pressed={i === imagem} aria-label={`Imagem ${i + 1}`} onClick={() => setImagem(i)}><img src={img.url} alt="" loading="lazy" /></button>)}
            </div>
          )}
          {videosValidos.length > 0 && (
            <div className="produto-videos" aria-label="Vídeos do produto">
              {videosValidos.map((v, i) => v.tipo === "youtube" ? (
                <div key={`yt-${v.youtubeId}`} className="video-proporcao">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}`}
                    title={`Vídeo ${i + 1}: ${produto.nome}`}
                    loading="lazy"
                    allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              ) : (
                <video key={v.url} src={v.url} controls preload="metadata" playsInline aria-label={`Vídeo ${i + 1}: ${produto.nome}`} />
              ))}
            </div>
          )}
        </div>
        <div className="produto-info">
          {produto.marca && <span className="sobretitulo">{produto.marca}</span>}
          <h1 style={{ fontSize: "clamp(24px,3vw,34px)" }}>{produto.nome}</h1>
          {produto.totalAvaliacoes > 0 && produto.avaliacaoMedia && (
            <a href="#avaliacoes" className="texto-pequeno"><span className="estrelas" aria-hidden>{"★".repeat(Math.round(produto.avaliacaoMedia))}</span> {produto.avaliacaoMedia.toFixed(1)} ({produto.totalAvaliacoes} avaliações)</a>
          )}
          <Preco centavos={preco} originalCentavos={precoOriginal} grande />
          {temVariacoes && !variacao && <p className="texto-pequeno texto-suave">A partir de {reais(produto.precoCentavos)}</p>}
          <p className="texto-suave">{produto.descricaoCurta}</p>

          {produto.opcoes.map((opcao) => {
            const valores = [...new Set(produto.variacoes.map((v) => v.atributos[opcao]).filter(Boolean))];
            return (
              <div key={opcao}>
                <strong className="texto-pequeno">{opcao}{selecao[opcao] ? `: ${selecao[opcao]}` : ""}</strong>
                <div className="opcoes-variacao" role="group" aria-label={opcao}>
                  {valores.map((valor) => (
                    <button key={valor} type="button" className="opcao" aria-pressed={selecao[opcao] === valor} disabled={!valoresDisponiveis(opcao, valor)}
                      onClick={() => setSelecao((s) => ({ ...s, [opcao]: s[opcao] === valor ? "" : valor }))}>{valor}</button>
                  ))}
                </div>
              </div>
            );
          })}

          {!disponivel && <div className="alerta alerta-aviso">{temVariacoes && variacao ? "Esta opção está esgotada." : "Produto esgotado no momento."}</div>}
          {ultimas && <p className="texto-pequeno" style={{ color: "var(--warn)" }}>Últimas {ultimas} unidades.</p>}

          <div className="compra-linha">
            <div className="quantidade">
              <button aria-label="Diminuir quantidade" onClick={() => setQuantidade((q) => Math.max(1, q - 1))}><Minus size={16} /></button>
              <input aria-label="Quantidade" type="number" min={1} max={20} value={quantidade} onChange={(e) => setQuantidade(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
              <button aria-label="Aumentar quantidade" onClick={() => setQuantidade((q) => Math.min(20, q + 1))}><Plus size={16} /></button>
            </div>
            <button className="btn btn-primario" style={{ flex: 1 }} disabled={!podeComprar} onClick={() => noCarrinho(false)}>
              {temVariacoes && !variacao ? "Escolha uma opção" : disponivel ? "Adicionar ao carrinho" : "Indisponível"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="btn btn-secundario" style={{ flex: 1 }} disabled={!podeComprar} onClick={() => noCarrinho(true)}>Comprar agora</button>
            <BotaoFavorito produtoId={produto.id} comTexto />
          </div>

          <ul className="lista-confianca">
            <li><Package size={18} /> Embalagem neutra, sem identificação do conteúdo</li>
            <li><Lock size={18} /> Pagamento processado com segurança; não armazenamos dados de cartão</li>
            <li><RotateCcw size={18} /> <span>Arrependimento em até 7 dias após o recebimento (<Link to="/trocas-e-devolucoes" style={{ textDecoration: "underline" }}>política de trocas</Link>)</span></li>
          </ul>

          <div>
            <label htmlFor="cep-produto" className="texto-pequeno" style={{ fontWeight: 600, display: "flex", gap: 6, alignItems: "center" }}><Truck size={16} /> Calcular frete e prazo</label>
            <div className="cotacao-frete">
              <input id="cep-produto" inputMode="numeric" placeholder="00000-000" value={cep} onChange={(e) => setCep(mascaraCep(e.target.value))} onKeyDown={(e) => e.key === "Enter" && void cotarFrete()} />
              <button className="btn btn-secundario btn-pequeno" onClick={() => void cotarFrete()} disabled={frete.carregando}>{frete.carregando ? "Calculando…" : "Calcular"}</button>
            </div>
            {frete.erro && <p className="texto-erro texto-pequeno">{frete.erro}</p>}
            {frete.opcoes && (
              <ul className="opcoes-frete">
                {frete.opcoes.map((o) => <li key={o.id}><span>{o.nome} · {o.prazoMinDias === o.prazoMaxDias ? `${o.prazoMaxDias}` : `${o.prazoMinDias} a ${o.prazoMaxDias}`} dias úteis</span><strong>{o.valorCentavos === 0 ? "Grátis" : reais(o.valorCentavos)}</strong></li>)}
              </ul>
            )}
          </div>

          <div className="abas-produto" style={{ marginTop: 20 }}>
            <details open><summary>Descrição</summary><div style={{ whiteSpace: "pre-line" }}>{produto.descricaoCompleta || produto.descricaoCurta}</div></details>
            {produto.caracteristicas.length > 0 && <details><summary>Características</summary><ul>{produto.caracteristicas.map((c) => <li key={c}>{c}</li>)}</ul></details>}
            {produto.beneficios.length > 0 && <details><summary>Benefícios</summary><ul>{produto.beneficios.map((c) => <li key={c}>{c}</li>)}</ul></details>}
            {produto.modoDeUso && <details><summary>Modo de uso</summary><p style={{ whiteSpace: "pre-line" }}>{produto.modoDeUso}</p></details>}
            {produto.composicao && <details><summary>Composição</summary><p style={{ whiteSpace: "pre-line" }}>{produto.composicao}</p></details>}
            {produto.precaucoes.length > 0 && <details><summary>Precauções</summary><ul>{produto.precaucoes.map((c) => <li key={c}>{c}</li>)}</ul></details>}
          </div>
          <p className="texto-pequeno texto-suave" style={{ marginTop: 12 }}>Informações fornecidas pelo fabricante. Em caso de dúvidas de saúde, consulte um profissional.</p>
        </div>
      </div>

      <section id="avaliacoes" className="secao" aria-labelledby="t-avaliacoes">
        <h2 id="t-avaliacoes">Avaliações</h2>
        {avaliacoes.length === 0 ? <p className="texto-suave">Ainda não há avaliações. Clientes que receberam o produto podem avaliá-lo pela área “Meus pedidos”.</p> : avaliacoes.map((a) => (
          <div key={a.id} className="avaliacao">
            <span className="estrelas" aria-label={`${a.nota} de 5`}>{"★".repeat(a.nota)}{"☆".repeat(5 - a.nota)}</span>
            {a.titulo && <strong style={{ marginLeft: 8 }}>{a.titulo}</strong>}
            <p style={{ margin: "6px 0" }}>{a.comentario}</p>
            <span className="texto-pequeno texto-suave">{a.nomeExibicao} · {formatarData(a.criadoEm as never)}</span>
          </div>
        ))}
      </section>

      {lista.length > 0 && (
        <section className="secao" aria-labelledby="t-relacionados">
          <h2 id="t-relacionados">Você também pode gostar</h2>
          <div className="grade-produtos">{lista.map((p) => <CartaoProduto key={p.id} produto={p} />)}</div>
        </section>
      )}
    </div>
  );
}
