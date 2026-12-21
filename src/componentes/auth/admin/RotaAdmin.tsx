import {
  useState,
  useRef,
} from "react";

import {
  Navigate,
  Outlet,
  Link,
} from "react-router-dom";

import {
  ShieldAlert,
  LoaderCircle,
  LogOut,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";

import { useAuth } from "../../../hooks/useAuth";

import AuthLayoutAdmin from "./AuthLayoutAdmin";

import BotaoAuth from "../compartilhados/BotaoAuth";

import MensagemAuth from "../compartilhados/MensagemAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  Permissao,
  CargoAdministrativo,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - PROTEÇÃO DAS ROTAS ADMINISTRATIVAS
========================================================= */

interface RotaAdminProps {

  permissoes?: readonly Permissao[];

  cargosPermitidos?: readonly CargoAdministrativo[];

  modo?: "todas" | "alguma";
}

/* =========================================================
   CARGOS ADMINISTRATIVOS RECONHECIDOS
========================================================= */

const CARGOS_ADMINISTRATIVOS:
  readonly CargoAdministrativo[] = [

    "super_admin",

    "administrador",

    "gerente",

    "operador",

    "financeiro",

    "auditor",

    "suporte",
  ];

/* =========================================================
   TIPOS INTERNOS
========================================================= */

type OperacaoRotaAdmin =
  | "logout"
  | "atualizar_sessao";

/* =========================================================
   COMPONENTE
========================================================= */

export default function RotaAdmin({

  permissoes = [],

  cargosPermitidos,

  modo = "todas",

}: RotaAdminProps) {

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    inicializando,
    carregando,
    possuiTodasPermissoes,
    possuiAlgumaPermissao,
    atualizarSessao,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS LOCAIS
  ======================================================= */

  const [operacao, setOperacao] =
    useState<OperacaoRotaAdmin | null>(null);

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const operacaoRef =
    useRef<OperacaoRotaAdmin | null>(null);

  const ocupado =
    inicializando ||
    carregando ||
    operacao !== null;

  /* =======================================================
     INICIAR OPERAÇÃO
  ======================================================= */

  function iniciarOperacao(
    tipo: OperacaoRotaAdmin,
  ): boolean {

    if (
      ocupado ||
      operacaoRef.current !== null
    ) {
      return false;
    }

    operacaoRef.current = tipo;

    setOperacao(tipo);

    setErroGeral(null);

    return true;
  }

  /* =======================================================
     FINALIZAR OPERAÇÃO
  ======================================================= */

  function finalizarOperacao() {

    operacaoRef.current = null;

    setOperacao(null);
  }

  /* =======================================================
     ENCERRAR SESSÃO
  ======================================================= */

  async function handleLogout() {

    if (!iniciarOperacao("logout")) {
      return;
    }

    try {

      const resultado = await logout();

      if (!resultado.sucesso) {

        setErroGeral(resultado.erro);
      }

    } catch (erro: unknown) {

      setErroGeral(
        tratarErroAuth(
          erro,
          "logout",
        ),
      );

    } finally {

      finalizarOperacao();
    }
  }

  /* =======================================================
     ATUALIZAR SESSÃO ADMINISTRATIVA
  ======================================================= */

  async function handleAtualizarSessao() {

    if (!iniciarOperacao("atualizar_sessao")) {
      return;
    }

    try {

      const resultado =
        await atualizarSessao();

      if (!resultado.sucesso) {

        setErroGeral(resultado.erro);
      }

    } catch (erro: unknown) {

      setErroGeral(
        tratarErroAuth(
          erro,
          "validacao_sessao",
        ),
      );

    } finally {

      finalizarOperacao();
    }
  }

  /* =======================================================
     1. AGUARDAR VALIDAÇÃO DA SESSÃO

     Nenhum conteúdo administrativo será renderizado
     durante a validação inicial ou operações bloqueantes.
  ======================================================= */

  if (
    ocupado ||
    estado.status === "inicializando" ||
    estado.status === "validando"
  ) {

    return (
      <main
        className="
          flex
          min-h-dvh
          items-center
          justify-center
          bg-[#141012]
          px-6
          text-[#f2ede6]
        "
      >

        <div
          role="status"

          aria-live="polite"

          className="
            flex
            w-full
            max-w-sm
            flex-col
            items-center
            text-center
          "
        >

          {/* LOGOTIPO */}

          <img
            src="/inniger-logo.png"

            alt="Inniger"

            className="
              mb-10
              h-auto
              w-44
              object-contain
            "
          />

          {/* CARREGAMENTO */}

          <LoaderCircle
            size={42}

            strokeWidth={1.7}

            aria-hidden="true"

            className="
              mb-6
              animate-spin
              text-[#ff2970]
              motion-reduce:animate-none
            "
          />

          {/* TÍTULO */}

          <h1
            className="
              mb-3
              text-xl
              font-semibold
            "
          >

            {operacao === "logout"
              ? "Encerrando sessão"
              : "Validando acesso administrativo"}

          </h1>

          {/* DESCRIÇÃO */}

          <p
            className="
              text-sm
              leading-7
              text-[#b4a4ac]
            "
          >
            Aguarde enquanto verificamos sua
            identidade e suas permissões de acesso.
          </p>

        </div>

      </main>
    );
  }

  /* =======================================================
     2. USUÁRIO NÃO AUTENTICADO
  ======================================================= */

  if (estado.status === "nao_autenticado") {

    return (
      <Navigate
        to="/admin/login"
        replace
      />
    );
  }

  /* =======================================================
     3. BLOQUEAR PERFIL DE CLIENTE
  ======================================================= */

  if (
    estado.status === "email_pendente" ||
    (
      estado.status === "autenticado" &&
      estado.usuario.perfil === "cliente"
    )
  ) {

    return (
      <Navigate
        to="/admin/login"
        replace
      />
    );
  }

  /* =======================================================
     4. IDENTIFICAR ADMINISTRADOR
  ======================================================= */

  const administrador =
    estado.status === "autenticado" &&
    estado.usuario.perfil === "administrador"
      ? estado.usuario
      : null;

  /* =======================================================
     5. VALIDAR CONDIÇÕES ADMINISTRATIVAS
  ======================================================= */

  const identidadeValida =
    administrador !== null &&

    administrador.emailVerificado === true &&

    administrador.status === "ativo" &&

    CARGOS_ADMINISTRATIVOS.includes(
      administrador.cargo,
    ) &&

    Number.isSafeInteger(
      administrador.versaoPermissoes,
    ) &&

    administrador.versaoPermissoes > 0;

  /* =======================================================
     6. VALIDAR CARGO EXIGIDO PELA ROTA
  ======================================================= */

  const cargoAutorizado =
    administrador !== null &&
    (
      cargosPermitidos === undefined ||

      cargosPermitidos.includes(
        administrador.cargo,
      )
    );

  /* =======================================================
     7. VALIDAR PERMISSÕES EXIGIDAS PELA ROTA
  ======================================================= */

  const permissoesAutorizadas =
    identidadeValida &&
    (
      permissoes.length === 0 ||

      (
        modo === "todas" &&

        possuiTodasPermissoes(permissoes)
      ) ||

      (
        modo === "alguma" &&

        possuiAlgumaPermissao(permissoes)
      )
    );

  /* =======================================================
     8. LIBERAR CONTEÚDO ADMINISTRATIVO

     Somente quando todas as condições forem atendidas.
  ======================================================= */

  if (
    identidadeValida &&
    cargoAutorizado &&
    permissoesAutorizadas
  ) {

    return <Outlet />;
  }

  /* =======================================================
     9. IDENTIFICAR MOTIVO DO BLOQUEIO
  ======================================================= */

  const mfaPendente =
    estado.status === "mfa_pendente";

  const permissaoInsuficiente =
    identidadeValida &&
    (
      !cargoAutorizado ||
      !permissoesAutorizadas
    );

  const erroContexto =
    estado.status === "erro" ||
    estado.status === "acesso_negado"
      ? estado.erro
      : null;

  const mensagemErro =
    erroGeral ?? erroContexto;

  /* =======================================================
     10. CONFIGURAR MENSAGEM DE BLOQUEIO
  ======================================================= */

  let titulo =
    "Acesso administrativo indisponível";

  let descricao =
    "Não foi possível confirmar sua autorização administrativa. Por segurança, o acesso permanece bloqueado.";

  if (mfaPendente) {

    titulo =
      "Verificação adicional necessária";

    descricao =
      "A autenticação multifator precisa ser concluída antes da liberação do acesso administrativo.";

  } else if (permissaoInsuficiente) {

    titulo =
      "Permissão insuficiente";

    descricao =
      "Sua conta não possui as permissões necessárias para acessar esta funcionalidade administrativa.";

  } else if (administrador && !identidadeValida) {

    titulo =
      "Sessão administrativa inválida";

    descricao =
      "Não foi possível confirmar todas as condições exigidas para o acesso administrativo.";
  }

  /* =======================================================
     11. EXIBIR TELA DE ACESSO BLOQUEADO
  ======================================================= */

  return (
    <AuthLayoutAdmin
      title="Segurança em primeiro lugar."

      subtitle="O acesso às funcionalidades administrativas depende da validação da identidade e das permissões."
    >

      {/* ===============================================
          ÍCONE DE SEGURANÇA
      =============================================== */}

      <div
        className="
          mx-auto
          mb-6
          flex
          h-20
          w-20
          items-center
          justify-center
          rounded-2xl
          border
          border-[#ff2970]/20
          bg-[#ff2970]/10
          text-[#ff2970]
        "
      >

        <ShieldAlert
          size={38}

          strokeWidth={1.6}

          aria-hidden="true"
        />

      </div>

      {/* ===============================================
          MENSAGEM PRINCIPAL
      =============================================== */}

      <div className="mb-8 text-center">

        <h1
          className="
            mb-4
            text-2xl
            font-semibold
            tracking-tight
            text-[#f2ede6]
            sm:text-3xl
          "
        >
          {titulo}
        </h1>

        <p
          className="
            text-sm
            leading-7
            text-[#b4a4ac]
          "
        >
          {descricao}
        </p>

      </div>

      {/* ===============================================
          ERROS DE AUTENTICAÇÃO
      =============================================== */}

      {mensagemErro && (

        <div className="mb-6">

          <MensagemAuth
            tipo="erro"

            mensagem={mensagemErro.mensagem}

            requestId={mensagemErro.requestId}

            tema="administrador"
          />

        </div>

      )}

      {/* ===============================================
          AÇÕES DISPONÍVEIS
      =============================================== */}

      <div className="space-y-4">

        {/* ATUALIZAR PERMISSÕES E SESSÃO */}

        {!mfaPendente && (

          <BotaoAuth
            type="button"

            tema="administrador"

            variante="primario"

            icone={RefreshCw}

            carregando={
              operacao === "atualizar_sessao"
            }

            textoCarregando="Validando sessão..."

            disabled={ocupado}

            onClick={handleAtualizarSessao}

            larguraTotal
          >
            Verificar acesso novamente
          </BotaoAuth>

        )}

        {/* ENCERRAR SESSÃO */}

        <BotaoAuth
          type="button"

          tema="administrador"

          variante="secundario"

          icone={LogOut}

          carregando={operacao === "logout"}

          textoCarregando="Encerrando sessão..."

          disabled={ocupado}

          onClick={handleLogout}

          larguraTotal
        >
          Encerrar sessão
        </BotaoAuth>

        {/* VOLTAR PARA A LOJA */}

        <Link
          to="/"

          className="
            flex
            min-h-12
            items-center
            justify-center
            gap-2
            rounded-lg
            text-sm
            font-medium
            text-[#b4a4ac]
            transition-colors
            hover:text-[#f2ede6]
            focus-visible:outline-2
            focus-visible:outline-offset-4
            focus-visible:outline-[#ff2970]
          "
        >

          <ArrowLeft
            size={17}
            aria-hidden="true"
          />

          Voltar para a loja

        </Link>

      </div>

      {/* ===============================================
          INFORMAÇÃO COMPLEMENTAR
      =============================================== */}

      <div
        className="
          mt-8
          border-t
          border-[#382b31]
          pt-6
        "
      >

        <p
          className="
            text-center
            text-xs
            leading-6
            text-[#9b9095]
          "
        >
          Caso considere que deveria possuir
          acesso a esta funcionalidade, solicite
          uma revisão das suas permissões ao
          responsável pela administração do sistema.
        </p>

      </div>

    </AuthLayoutAdmin>
  );
}   