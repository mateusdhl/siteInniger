import {
  createBrowserRouter,
  Navigate,
} from "react-router-dom";

/* =========================================================
   PÁGINAS PÚBLICAS
========================================================= */

import Home from "../componentes/home/Home";

/* =========================================================
   AUTENTICAÇÃO DO CLIENTE
========================================================= */

import LoginCliente from "../componentes/auth/cliente/LoginCliente";

import CadastroCliente from "../componentes/auth/cliente/CadastroCliente";

import RecuperarSenha from "../componentes/auth/cliente/RecuperarSenha";

import VerificarEmail from "../componentes/auth/cliente/VerificarEmail";

import RotaCliente from "../componentes/auth/cliente/RotaCliente";

import MinhaConta from "../componentes/auth/cliente/MinhaConta";

/* =========================================================
   AUTENTICAÇÃO ADMINISTRATIVA
========================================================= */

import LoginAdmin from "../componentes/auth/admin/LoginAdmin";

import RecuperarSenhaAdmin from "../componentes/auth/admin/RecuperarSenhaAdmin";

import RotaAdmin from "../componentes/auth/admin/RotaAdmin";

/* =========================================================
   PÁGINAS ADMINISTRATIVAS
========================================================= */

import Dashboard from "../componentes/admin/Dashboard";

import CadastroProduto from "../componentes/admin/produtos/CadastroProduto";

import ImportarProduto from "../componentes/admin/produtos/ImportarProduto";

import RevisarImportacaoProduto from "../componentes/admin/produtos/RevisarImportacaoProduto";

/* =========================================================
   COMPONENTES COMPARTILHADOS
========================================================= */

import PaginaEmDesenvolvimento from "../componentes/UI/PaginaEmDesenvolvimento";

/* =========================================================
   PERMISSÕES ADMINISTRATIVAS
========================================================= */

import {
  PERMISSOES,
} from "../types/autenticacao";

/* =========================================================
   ROUTER PRINCIPAL - INNIGER
========================================================= */

export const router = createBrowserRouter([

  /* =======================================================
     1. ROTAS PÚBLICAS
  ======================================================= */

  {
    path: "/",

    element: <Home />,
  },

  /* =======================================================
     2. AUTENTICAÇÃO DO CLIENTE
  ======================================================= */

  {
    path: "/login",

    element: <LoginCliente />,
  },

  {
    path: "/cadastro",

    element: <CadastroCliente />,
  },

  {
    path: "/registro",

    element: (
      <Navigate
        to="/cadastro"
        replace
      />
    ),
  },

  {
    path: "/recuperar-senha",

    element: <RecuperarSenha />,
  },

  {
    path: "/verificar-email",

    element: <VerificarEmail />,
  },

  /* =======================================================
     3. ROTAS PRIVADAS DO CLIENTE
  ======================================================= */

  {
    element: <RotaCliente />,

    children: [

      {
        path: "/minha-conta",

        element: <MinhaConta />,
      },

    ],
  },

  /* =======================================================
     4. AUTENTICAÇÃO ADMINISTRATIVA
  ======================================================= */

  {
    path: "/admin/login",

    element: <LoginAdmin />,
  },

  {
    path: "/admin/recuperar-senha",

    element: <RecuperarSenhaAdmin />,
  },

  /* =======================================================
     5. AMBIENTE ADMINISTRATIVO PROTEGIDO
  ======================================================= */

  {
    path: "/admin",

    element: <RotaAdmin />,

    children: [

      /* ===================================================
         DASHBOARD ADMINISTRATIVO
      =================================================== */

      {
        element: (
          <RotaAdmin
            permissoes={[
              PERMISSOES.DASHBOARD_VISUALIZAR,
            ]}
          />
        ),

        children: [

          {
            index: true,

            element: <Dashboard />,
          },

        ],
      },

      /* ===================================================
         CADASTRO DE PRODUTOS
      =================================================== */

      {
        element: (
          <RotaAdmin
            permissoes={[
              PERMISSOES.PRODUTOS_CRIAR,
            ]}
          />
        ),

        children: [

          {
            path: "produtos/cadastrar",

            element: <CadastroProduto />,
          },

        ],
      },

      /* ===================================================
         IMPORTAÇÃO E REVISÃO DE PRODUTOS
      =================================================== */

      {
        element: (
          <RotaAdmin
            permissoes={[
              PERMISSOES.PRODUTOS_IMPORTAR,
              PERMISSOES.PRODUTOS_CRIAR,
            ]}
            modo="todas"
          />
        ),

        children: [
          {
            path: "produtos/importar",
            element: <ImportarProduto />,
          },
          {
            path: "produtos/importar/:importacaoId/revisar",
            element: <RevisarImportacaoProduto />,
          },
        ],
      },

      /* ===================================================
         VISUALIZAÇÃO DE FUNCIONÁRIOS ADMINISTRATIVOS
      =================================================== */

      {
        element: (
          <RotaAdmin
            permissoes={[
              PERMISSOES.ADMINISTRADORES_VISUALIZAR,
            ]}
          />
        ),

        children: [

          {
            path: "funcionarios",

            element: (
              <PaginaEmDesenvolvimento
                titulo="Funcionários administrativos"
              />
            ),
          },

        ],
      },

      /* ===================================================
         CADASTRO DE FUNCIONÁRIOS ADMINISTRATIVOS

         EXCLUSIVO DO SUPER ADMINISTRADOR

         Nenhum outro cargo poderá acessar esta rota,
         mesmo que possua a permissão ADMINISTRADORES_CRIAR.
      =================================================== */

      {
        element: (
          <RotaAdmin
            cargosPermitidos={[
              "super_admin",
            ]}

            permissoes={[
              PERMISSOES.ADMINISTRADORES_CRIAR,
            ]}

            modo="todas"
          />
        ),

        children: [

          {
            path: "funcionarios/cadastrar",

            element: (
              <PaginaEmDesenvolvimento
                titulo="Cadastrar funcionário administrativo"
              />
            ),
          },

        ],
      },

      /* ===================================================
         ROTA ADMINISTRATIVA NÃO ENCONTRADA
      =================================================== */

      {
        path: "*",

        element: (
          <Navigate
            to="/admin"
            replace
          />
        ),
      },

    ],
  },

  /* =======================================================
     6. ROTA PÚBLICA NÃO ENCONTRADA
  ======================================================= */

  {
    path: "*",

    element: (
      <Navigate
        to="/"
        replace
      />
    ),
  },

]);