import { useContext } from "react";

import {
  AuthContext,
  type AuthContextValue,
} from "../contexts/authContext";

/* =========================================================
   INNIGER - HOOK GLOBAL DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   HOOK DE AUTENTICAÇÃO

   Disponibiliza o contexto global de autenticação
   para os componentes da aplicação.

   Deve ser utilizado dentro do AuthProvider.
========================================================= */

export function useAuth(): AuthContextValue {
  const contexto = useContext(AuthContext);

  /* -------------------------------------------------------
     VALIDAR DISPONIBILIDADE DO CONTEXTO
  ------------------------------------------------------- */

  if (contexto === undefined) {
    throw new Error(
      "[Inniger] O hook useAuth deve ser utilizado dentro do AuthProvider.",
    );
  }

  /* -------------------------------------------------------
     RETORNAR CONTEXTO DE AUTENTICAÇÃO
  ------------------------------------------------------- */

  return contexto;
}