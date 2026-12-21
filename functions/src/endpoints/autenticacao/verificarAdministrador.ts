
import {
  criarEndpoint,
} from "../../utils/criarEndpoint";

import {
  ErroApi,
} from "../../utils/respostaApi";

import {
  PERMISSOES,
  type AdministradorAutenticado,
} from "../../types/autenticacao";

/* =========================================================
   VERIFICAR ADMINISTRADOR

   Confirma a identidade administrativa utilizando
   exclusivamente os dados validados pelo backend.
========================================================= */

export const verificarAdministrador =
  criarEndpoint<AdministradorAutenticado>({
    metodo: "GET",

    tamanhoMaximoBytes: 1024,

    /* =====================================================
       CONFIGURAÇÕES DE SEGURANÇA
    ===================================================== */

    protecao: {
      perfil: "administrador",

      permissoes: [
        PERMISSOES.DASHBOARD_VISUALIZAR,
      ],

      politicaRateLimit:
        "operacaoAdministrativa",

      consumirTokenAppCheck: false,

      exigirAutenticacaoRecente: false,
    },

    /* =====================================================
       EXECUTAR VERIFICAÇÃO
    ===================================================== */

    executar: async (contexto) => {
      const usuario =
        contexto.autenticacao.usuario;

      /* ===================================================
         CONFIRMAR PERFIL ADMINISTRATIVO
      =================================================== */

      if (
        usuario.perfil !== "administrador" ||
        usuario.emailVerificado !== true
      ) {
        throw new ErroApi(
          "ADMIN_NAO_AUTORIZADO",
          403,
          "Acesso administrativo não autorizado.",
        );
      }

      /* ===================================================
         CONSTRUIR IDENTIDADE ADMINISTRATIVA

         Não retornar tokens, credenciais, documentos
         completos do Firestore ou configurações internas.
      =================================================== */

      const identidade: AdministradorAutenticado = {
        uid: usuario.uid,

        perfil: "administrador",

        emailVerificado:
          usuario.emailVerificado,

        autenticadoEm:
          usuario.autenticadoEm,

        cargo: usuario.cargo,

        permissoes: [
          ...usuario.permissoes,
        ],

        versaoPermissoes:
          usuario.versaoPermissoes,
      };

      /* ===================================================
         RETORNAR IDENTIDADE VALIDADA
      =================================================== */

      return {
        status: 200,

        mensagem:
          "Identidade administrativa validada.",

        dados: identidade,
      };
    },
  });
