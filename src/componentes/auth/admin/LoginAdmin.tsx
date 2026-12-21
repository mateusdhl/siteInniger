import {
  useState,
  useRef,
  type FormEvent,
} from "react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import {
  ArrowRight,
  ShieldCheck,
  ShieldAlert,
  LogOut,
  LoaderCircle,
} from "lucide-react";

import AuthLayoutAdmin from "./AuthLayoutAdmin";

import CampoEmail from "../compartilhados/CampoEmail";

import CampoSenha from "../compartilhados/CampoSenha";

import BotaoAuth from "../compartilhados/BotaoAuth";

import MensagemAuth from "../compartilhados/MensagemAuth";

import { useAuth } from "../../../hooks/useAuth";

import {
  validarLoginAdministrador,
} from "../../../utils/validacaoAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  DadosLoginAdministrador,
  ErrosFormulario,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - LOGIN ADMINISTRATIVO
========================================================= */

const DADOS_INICIAIS: DadosLoginAdministrador = {
  email: "",
  senha: "",
};

type OperacaoLoginAdmin =
  | "login"
  | "logout";

/* =========================================================
   COMPONENTE
========================================================= */

export default function LoginAdmin() {

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    inicializando,
    carregando,
    operacaoEmAndamento,
    loginAdministrador,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS DO FORMULÁRIO
  ======================================================= */

  const [dados, setDados] =
    useState<DadosLoginAdministrador>({
      ...DADOS_INICIAIS,
    });

  const [erros, setErros] =
    useState<
      ErrosFormulario<DadosLoginAdministrador>
    >({});

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  const [operacao, setOperacao] =
    useState<OperacaoLoginAdmin | null>(null);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const operacaoRef =
    useRef<OperacaoLoginAdmin | null>(null);

  const ocupado =
    inicializando ||
    carregando ||
    operacao !== null;

  const autenticando =
    operacao === "login" ||
    operacaoEmAndamento === "login_administrador";

  const encerrandoSessao =
    operacao === "logout" ||
    operacaoEmAndamento === "logout";

  /* =======================================================
     ATUALIZAR CAMPOS
  ======================================================= */

  function atualizarCampo(
    campo: keyof DadosLoginAdministrador,
    valor: string,
  ) {

    setDados((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));

    setErros((anterior) => {

      const novosErros = {
        ...anterior,
      };

      delete novosErros[campo];

      return novosErros;
    });

    setErroGeral(null);
  }

  /* =======================================================
     LIMPAR SENHA
  ======================================================= */

  function limparSenha() {
    setDados((anterior) => ({
      ...anterior,
      senha: "",
    }));
  }

  /* =======================================================
     INICIAR OPERAÇÃO
  ======================================================= */

  function iniciarOperacao(
    tipo: OperacaoLoginAdmin,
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
     LOGIN ADMINISTRATIVO
  ======================================================= */

  async function handleLogin(
    evento: FormEvent<HTMLFormElement>,
  ) {

    evento.preventDefault();

    if (
      ocupado ||
      operacaoRef.current !== null ||
      estado.status !== "nao_autenticado"
    ) {
      return;
    }

    setErros({});
    setErroGeral(null);

    /* VALIDAR CREDENCIAIS */

    const validacao =
      validarLoginAdministrador(dados);

    if (!validacao.valido) {

      setErros(validacao.erros);

      return;
    }

    /* BLOQUEAR ENVIO DUPLICADO */

    if (!iniciarOperacao("login")) {
      return;
    }

    try {

      /* AUTENTICAÇÃO CENTRALIZADA */

      const resultado =
        await loginAdministrador(
          validacao.dados,
        );

      if (!resultado.sucesso) {

        setErroGeral(resultado.erro);

        return;
      }

      /*
       * Não redirecionar diretamente.
       *
       * O acesso somente será liberado quando
       * o AuthProvider confirmar o perfil
       * administrativo e o estado autenticado.
       */

    } catch (erro: unknown) {

      setErroGeral(
        tratarErroAuth(
          erro,
          "login_administrador",
        ),
      );

    } finally {

      limparSenha();

      finalizarOperacao();
    }
  }

  /* =======================================================
     ENCERRAR SESSÃO EXISTENTE
  ======================================================= */

  async function handleLogout() {

    if (!iniciarOperacao("logout")) {
      return;
    }

    setDados({
      ...DADOS_INICIAIS,
    });

    setErros({});

    try {

      const resultado =
        await logout();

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
     REDIRECIONAMENTO ADMINISTRATIVO

     Somente após confirmação pelo AuthProvider.
  ======================================================= */

  if (
    !ocupado &&
    estado.status === "autenticado" &&
    estado.usuario.perfil === "administrador" &&
    estado.usuario.emailVerificado &&
    estado.usuario.status === "ativo"
  ) {

    return (
      <Navigate
        to="/admin"
        replace
      />
    );
  }

  /* =======================================================
     ESTADO DE CARREGAMENTO
  ======================================================= */

  if (
    inicializando ||
    carregando ||
    operacao !== null ||
    estado.status === "inicializando" ||
    estado.status === "validando"
  ) {

    return (
      <AuthLayoutAdmin>

        <div
          role="status"

          aria-live="polite"

          className="
            flex
            min-h-64
            flex-col
            items-center
            justify-center
            text-center
          "
        >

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

          <h1
            className="
              mb-3
              text-xl
              font-semibold
              text-[#f2ede6]
            "
          >

            {encerrandoSessao
              ? "Encerrando sessão"
              : autenticando
                ? "Validando credenciais"
                : "Verificando sessão"}

          </h1>

          <p
            className="
              max-w-sm
              text-sm
              leading-6
              text-[#b4a4ac]
            "
          >
            Aguarde enquanto verificamos
            a autenticação e as condições
            de acesso administrativo.
          </p>

        </div>

      </AuthLayoutAdmin>
    );
  }

  /* =======================================================
     IDENTIFICAR SESSÃO DE CLIENTE
  ======================================================= */

  const sessaoCliente =
    estado.status === "email_pendente" ||
    (
      estado.status === "autenticado" &&
      estado.usuario.perfil === "cliente"
    );

  /* =======================================================
     IDENTIFICAR AUTENTICAÇÃO MULTIFATOR
  ======================================================= */

  const mfaPendente =
    estado.status === "mfa_pendente";

  /* =======================================================
     TRATAMENTO DE ERROS DO CONTEXTO
  ======================================================= */

  const erroContexto =
    estado.status === "erro" ||
    estado.status === "acesso_negado"
      ? estado.erro
      : null;

  const mensagemErro =
    erroGeral ?? erroContexto;

  /* =======================================================
     BLOQUEAR SESSÕES NÃO AUTORIZADAS
  ======================================================= */

  if (estado.status !== "nao_autenticado") {

    return (
      <AuthLayoutAdmin>

        <div className="text-center">

          {/* ÍCONE */}

          <div
            className="
              mx-auto
              mb-6
              flex
              h-18
              w-18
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
              size={34}

              strokeWidth={1.6}

              aria-hidden="true"
            />

          </div>

          {/* TÍTULO */}

          <h1
            className="
              mb-3
              text-2xl
              font-semibold
              tracking-tight
              text-[#f2ede6]
            "
          >

            {sessaoCliente
              ? "Sessão de cliente identificada"
              : mfaPendente
                ? "Verificação adicional necessária"
                : "Acesso indisponível"}

          </h1>

          {/* DESCRIÇÃO */}

          <p
            className="
              mb-8
              text-sm
              leading-7
              text-[#b4a4ac]
            "
          >

            {sessaoCliente
              ? "Encerre sua sessão de cliente antes de iniciar uma autenticação administrativa."
              : mfaPendente
                ? "A autenticação adicional precisa ser concluída antes da liberação do acesso administrativo."
                : "Não foi possível validar sua autorização. Encerre a sessão e tente novamente."}

          </p>

          {/* MENSAGEM DE ERRO */}

          {mensagemErro && (

            <div className="mb-6 text-left">

              <MensagemAuth
                tipo="erro"

                mensagem={mensagemErro.mensagem}

                requestId={mensagemErro.requestId}

                tema="administrador"
              />

            </div>

          )}

          {/* ENCERRAR SESSÃO */}

          <BotaoAuth
            type="button"

            tema="administrador"

            variante="primario"

            icone={LogOut}

            carregando={encerrandoSessao}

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
              mt-6
              inline-block
              rounded-sm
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
            Voltar para a loja
          </Link>

        </div>

      </AuthLayoutAdmin>
    );
  }

  /* =======================================================
     FORMULÁRIO DE LOGIN
  ======================================================= */

  return (
    <AuthLayoutAdmin>

      {/* ===============================================
          CABEÇALHO
      =============================================== */}

      <div className="mb-8">

        <div
          className="
            mb-5
            flex
            h-12
            w-12
            items-center
            justify-center
            rounded-xl
            border
            border-[#ff2970]/20
            bg-[#ff2970]/10
            text-[#ff2970]
          "
        >

          <ShieldCheck
            size={25}

            strokeWidth={1.7}

            aria-hidden="true"
          />

        </div>

        <h1
          className="
            mb-3
            text-3xl
            font-semibold
            tracking-tight
            text-[#f2ede6]
            sm:text-4xl
          "
        >
          Acesso administrativo
        </h1>

        <p
          className="
            text-sm
            leading-7
            text-[#b4a4ac]
          "
        >
          Informe suas credenciais para acessar
          o painel de gestão da Inniger.
        </p>

      </div>

      {/* ===============================================
          MENSAGEM DE ERRO
      =============================================== */}

      {mensagemErro && (

        <div className="mb-6">

          <MensagemAuth
            tipo="erro"

            titulo="Não foi possível entrar"

            mensagem={mensagemErro.mensagem}

            requestId={mensagemErro.requestId}

            tema="administrador"
          />

        </div>

      )}

      {/* ===============================================
          FORMULÁRIO
      =============================================== */}

      <form
        noValidate

        onSubmit={handleLogin}

        className="space-y-6"
      >

        {/* E-MAIL ADMINISTRATIVO */}

        <CampoEmail
          id="admin-email"

          name="email"

          label="E-mail administrativo"

          value={dados.email}

          onChange={(valor) =>
            atualizarCampo(
              "email",
              valor,
            )
          }

          placeholder="Digite seu e-mail"

          autoComplete="username"

          erro={erros.email}

          disabled={ocupado}

          tema="administrador"

          required
        />

        {/* SENHA ADMINISTRATIVA */}

        <div>

          <CampoSenha
            id="admin-senha"

            name="senha"

            label="Senha"

            value={dados.senha}

            onChange={(valor) =>
              atualizarCampo(
                "senha",
                valor,
              )
            }

            placeholder="Digite sua senha"

            autoComplete="current-password"

            erro={erros.senha}

            disabled={ocupado}

            tema="administrador"

            required
          />

          {/* RECUPERAÇÃO DE SENHA */}

          <div
            className="
              mt-3
              flex
              justify-end
            "
          >

            <Link
              to="/admin/recuperar-senha"

              className="
                rounded-sm
                text-xs
                font-medium
                text-[#ff2970]
                transition-colors
                hover:text-[#ff6798]
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-[#ff2970]
                sm:text-sm
              "
            >
              Esqueceu sua senha?
            </Link>

          </div>

        </div>

        {/* BOTÃO DE AUTENTICAÇÃO */}

        <BotaoAuth
          type="submit"

          tema="administrador"

          variante="primario"

          tamanho="medio"

          icone={ArrowRight}

          posicaoIcone="direita"

          carregando={autenticando}

          textoCarregando="Validando acesso..."

          disabled={ocupado}

          larguraTotal
        >
          Acessar painel administrativo
        </BotaoAuth>

      </form>

      {/* ===============================================
          INFORMAÇÕES DE SEGURANÇA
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
          O acesso administrativo depende de uma
          conta previamente autorizada.
          Não é permitido o cadastro público
          de administradores.
        </p>

      </div>

    </AuthLayoutAdmin>
  );
}