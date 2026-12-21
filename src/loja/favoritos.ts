import { useEffect, useState, useSyncExternalStore } from "react";
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, db } from "../firebase";

/* Favoritos: gravados direto no Firestore pelo cliente (regras limitam o formato). */

let ids = new Set<string>();
let uidAtual: string | null = null;
let cancelar: (() => void) | null = null;
const ouvintes = new Set<() => void>();
const emitir = () => ouvintes.forEach((f) => f());

function observar(usuario: User | null) {
  cancelar?.();
  cancelar = null;
  ids = new Set();
  uidAtual = usuario && !usuario.isAnonymous ? usuario.uid : null;
  emitir();
  if (!uidAtual) return;
  cancelar = onSnapshot(collection(db, "clientes", uidAtual, "favoritos"), (snap) => {
    ids = new Set(snap.docs.map((d) => d.id));
    emitir();
  }, () => undefined);
}

let iniciado = false;
function iniciar() {
  if (iniciado) return;
  iniciado = true;
  onAuthStateChanged(auth, observar);
}

export function useFavoritos() {
  const [, forcar] = useState(0);
  useEffect(() => { iniciar(); }, []);
  const favoritos = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => ids);
  return {
    favoritos,
    disponivel: uidAtual !== null,
    async alternar(produtoId: string) {
      if (!uidAtual) return;
      const ref = doc(db, "clientes", uidAtual, "favoritos", produtoId);
      if (ids.has(produtoId)) await deleteDoc(ref);
      else await setDoc(ref, { adicionadoEm: serverTimestamp() });
      forcar((n) => n + 1);
    },
  };
}
