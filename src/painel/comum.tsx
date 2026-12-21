import { useEffect, useState } from "react";
import { collection, getDocs, query, type QueryConstraint } from "firebase/firestore";
import { db } from "../firebase";

export function useColecao<T>(nome: string, restricoes: QueryConstraint[] = [], dependencia = ""): { itens: (T & { id: string })[] | null; erro: string | null; recarregar: () => void } {
  const [itens, setItens] = useState<(T & { id: string })[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    let ativo = true;
    setItens(null);
    getDocs(query(collection(db, nome), ...restricoes))
      .then((s) => ativo && setItens(s.docs.map((d) => ({ id: d.id, ...(d.data() as T) }))))
      .catch(() => ativo && setErro("Não foi possível carregar (verifique suas permissões)."));
    return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nome, dependencia, versao]);
  return { itens, erro, recarregar: () => setVersao((v) => v + 1) };
}

/** Converte "12,90" → 1290 centavos. */
export function paraCentavos(valor: string): number | null {
  const limpo = valor.replace(/\s|R\$/g, "").replace(/\./g, "").replace(",", ".");
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export function deCentavos(c: number | null | undefined): string {
  return c == null ? "" : (c / 100).toFixed(2).replace(".", ",");
}

export function Titulo({ titulo, children }: { titulo: string; children?: React.ReactNode }) {
  useEffect(() => { document.title = `${titulo} | Painel Inniger`; }, [titulo]);
  return <div className="painel-topo"><h1>{titulo}</h1><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{children}</div></div>;
}
