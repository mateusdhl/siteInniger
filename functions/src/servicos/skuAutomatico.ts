import {
  FieldValue,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from "firebase-admin/firestore";

import {
  formatarSku,
  NUMERO_SKU_MAXIMO,
} from "../dominio/sku";

/* =========================================================
   INNIGER - RESERVA DE SKU AUTOMÁTICO

   Deve ser chamada dentro de uma transação, ANTES de
   qualquer gravação: o Firestore exige que todas as
   leituras venham antes das escritas.

   O contador por código (contadoresSku/{codigo}) é
   lido e, depois, atualizado com registrarContadorSku.
   Como a transação reexecuta em caso de concorrência,
   dois cadastros simultâneos não recebem o mesmo número.
========================================================= */

export interface SkuReservado {
  readonly sku: string;

  readonly numero: number;

  readonly refContador: DocumentReference;
}

const TENTATIVAS_MAXIMAS = 50;

export async function reservarSkuAutomatico(
  transacao: Transaction,
  db: Firestore,
  codigo: string,
): Promise<SkuReservado | null> {
  const refContador = db.collection("contadoresSku").doc(codigo);

  const contador = await transacao.get(refContador);

  let numero =
    ((contador.data()?.ultimo as number | undefined) ?? 0) + 1;

  for (let i = 0; i < TENTATIVAS_MAXIMAS; i++) {
    if (numero > NUMERO_SKU_MAXIMO) return null;

    const sku = formatarSku(codigo, numero);

    // Pula números já usados, inclusive por SKUs digitados antes da automação.
    const reserva = await transacao.get(
      db.collection("reservasSku").doc(sku),
    );

    if (!reserva.exists) {
      return { sku, numero, refContador };
    }

    numero++;
  }

  return null;
}

export function registrarContadorSku(
  transacao: Transaction,
  reservado: SkuReservado,
): void {
  transacao.set(
    reservado.refContador,

    {
      ultimo: reservado.numero,

      atualizadoEm: FieldValue.serverTimestamp(),
    },

    { merge: true },
  );
}
