import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../../firebase";
import { carregarIndice, carregarVitrine, type EntradaIndice, type Vitrine } from "../../lib/catalogo";
import { AvisosContexto, CarrinhoContexto, LojaContexto, type ItemCarrinho, type TipoAviso } from "./contextos";

/* ---------------------- LOJA ---------------------- */

export function ProvedorLoja({ children }: { children: ReactNode }) {
  const [vitrine, setVitrine] = useState<Vitrine | null>(null);
  const [indice, setIndice] = useState<EntradaIndice[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async (forcar: boolean) => {
    setErro(null);
    try {
      const [v, i] = await Promise.all([carregarVitrine(forcar), carregarIndice(forcar)]);
      setVitrine(v);
      setIndice(i);
    } catch {
      setErro("Não foi possível carregar a loja. Verifique sua conexão.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { void carregar(false); }, [carregar]);

  const valor = useMemo(() => ({ vitrine, indice, carregando, erro, recarregar: () => carregar(true) }), [vitrine, indice, carregando, erro, carregar]);
  return <LojaContexto.Provider value={valor}>{children}</LojaContexto.Provider>;
}

/* ---------------------- CARRINHO ---------------------- */

const CHAVE = "inniger:carrinho";
const MAX_ITENS = 30;
const MAX_QTD = 20;

function lerLocal(): ItemCarrinho[] {
  try {
    const itens = JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as ItemCarrinho[];
    return Array.isArray(itens) ? itens.filter((i) => i && typeof i.produtoId === "string" && i.quantidade > 0).slice(0, MAX_ITENS) : [];
  } catch { return []; }
}

const mesmo = (a: { produtoId: string; variacaoId: string | null }, produtoId: string, variacaoId: string | null) =>
  a.produtoId === produtoId && (a.variacaoId ?? null) === (variacaoId ?? null);

function mesclar(a: ItemCarrinho[], b: ItemCarrinho[]): ItemCarrinho[] {
  const resultado = [...a];
  for (const item of b) {
    const existente = resultado.find((x) => mesmo(x, item.produtoId, item.variacaoId));
    if (existente) existente.quantidade = Math.min(MAX_QTD, Math.max(existente.quantidade, item.quantidade));
    else resultado.push(item);
  }
  return resultado.slice(0, MAX_ITENS);
}

export function ProvedorCarrinho({ children }: { children: ReactNode }) {
  const [itens, setItens] = useState<ItemCarrinho[]>(lerLocal);
  const [aberto, setAberto] = useState(false);
  const [usuario, setUsuario] = useState<User | null>(null);
  const sincronizado = useRef<string | null>(null);

  useEffect(() => onAuthStateChanged(auth, setUsuario), []);

  // Ao entrar com uma conta, mescla o carrinho salvo em outro dispositivo.
  useEffect(() => {
    if (!usuario || usuario.isAnonymous) { sincronizado.current = null; return; }
    let ativo = true;
    getDoc(doc(db, "clientes", usuario.uid, "carrinho", "atual")).then((snap) => {
      if (!ativo) return;
      const remotos = (snap.data()?.itens ?? []) as ItemCarrinho[];
      setItens((locais) => mesclar(locais, remotos));
      sincronizado.current = usuario.uid;
    }).catch(() => { sincronizado.current = usuario.uid; });
    return () => { ativo = false; };
  }, [usuario]);

  // Persistência local imediata e remota com atraso (economiza escritas).
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify(itens)); } catch { /* ignorado */ }
    if (!usuario || usuario.isAnonymous || sincronizado.current !== usuario.uid) return;
    const t = setTimeout(() => {
      void setDoc(doc(db, "clientes", usuario.uid, "carrinho", "atual"), { itens, atualizadoEm: serverTimestamp() }).catch(() => undefined);
    }, 1500);
    return () => clearTimeout(t);
  }, [itens, usuario]);

  // Mantém abas sincronizadas.
  useEffect(() => {
    const ouvir = (e: StorageEvent) => { if (e.key === CHAVE) setItens(lerLocal()); };
    window.addEventListener("storage", ouvir);
    return () => window.removeEventListener("storage", ouvir);
  }, []);

  const valor = useMemo(() => ({
    itens,
    quantidadeTotal: itens.reduce((s, i) => s + i.quantidade, 0),
    aberto,
    setAberto,
    adicionar(item: ItemCarrinho) {
      setItens((atual) => {
        const existente = atual.find((x) => mesmo(x, item.produtoId, item.variacaoId));
        if (existente) return atual.map((x) => (x === existente ? { ...x, ...item, quantidade: Math.min(MAX_QTD, x.quantidade + item.quantidade) } : x));
        return [...atual, { ...item, quantidade: Math.min(MAX_QTD, item.quantidade) }].slice(0, MAX_ITENS);
      });
    },
    alterarQuantidade(produtoId: string, variacaoId: string | null, quantidade: number) {
      setItens((atual) => atual.map((x) => (mesmo(x, produtoId, variacaoId) ? { ...x, quantidade: Math.max(1, Math.min(MAX_QTD, quantidade)) } : x)));
    },
    remover(produtoId: string, variacaoId: string | null) {
      setItens((atual) => atual.filter((x) => !mesmo(x, produtoId, variacaoId)));
    },
    limpar() {
      // Grava já: após o pedido pode haver redirecionamento de página inteira (gateway) antes do efeito rodar.
      try { localStorage.setItem(CHAVE, "[]"); } catch { /* ignorado */ }
      setItens([]);
    },
  }), [itens, aberto]);

  return <CarrinhoContexto.Provider value={valor}>{children}</CarrinhoContexto.Provider>;
}

/* ---------------------- AVISOS (toasts) ---------------------- */

export function ProvedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<{ id: number; mensagem: string; tipo: TipoAviso }[]>([]);
  const avisar = useCallback((mensagem: string, tipo: TipoAviso = "info") => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a.slice(-3), { id, mensagem, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 5000);
  }, []);
  const valor = useMemo(() => ({ avisar }), [avisar]);
  return (
    <AvisosContexto.Provider value={valor}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => <div key={a.id} className={`aviso aviso-${a.tipo}`}>{a.mensagem}</div>)}
      </div>
    </AvisosContexto.Provider>
  );
}
