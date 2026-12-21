import { useEffect, useState } from "react";
import { collection, doc, limit, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import type { PedidoCliente } from "../loja/paginas/Pedido";

export interface PedidoComId extends PedidoCliente { id: string }

export function usePedidosCliente(maximo = 50) {
  const { cliente } = useAuth();
  const [pedidos, setPedidos] = useState<PedidoComId[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    if (!cliente) return;
    return onSnapshot(
      query(collection(db, "pedidos"), where("usuarioId", "==", cliente.uid), orderBy("criadoEm", "desc"), limit(maximo)),
      (snap) => setPedidos(snap.docs.map((d) => ({ id: d.id, ...(d.data() as PedidoCliente) }))),
      () => setErro("Não foi possível carregar seus pedidos."),
    );
  }, [cliente, maximo]);
  return { pedidos, erro };
}

export function useDocumentoCliente() {
  const { cliente } = useAuth();
  const [dados, setDados] = useState<Record<string, unknown> | null | undefined>(undefined);
  useEffect(() => {
    if (!cliente) return;
    return onSnapshot(doc(db, "clientes", cliente.uid), (s) => setDados(s.exists() ? s.data() : null), () => setDados(null));
  }, [cliente]);
  return dados;
}
