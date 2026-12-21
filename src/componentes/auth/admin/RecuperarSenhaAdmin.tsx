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
  ArrowLeft,
  ArrowRight,
  KeyRound,
  MailCheck,
  ShieldCheck,
  ShieldAlert,
  LoaderCircle,
} from "lucide-react";

import AuthLayoutAdmin from "./AuthLayoutAdmin";

import CampoEmail from "../compartilhados/CampoEmail";

import BotaoAuth from "../compartilhados/BotaoAuth";

import MensagemAuth from "../compartilhados/MensagemAuth";

import { useAuth } from "../../../hooks/useAuth";

import {
  validarRecuperacaoSenha,
} from "../../../utils/validacaoAuth";

import {
  tratarErroAuth,
  MENSAGEM_RECUPERACAO_SENHA,
} from "../../../utils/errosAuth";

import type {
  DadosRecuperacaoSenha,
  ErrosFormulario,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - RECUPERAÇÃO DE SENHA ADMINISTRATIVA
========================================================= */

const DADOS_INICIAIS: DadosRecuperacaoSenha = {
  email: "",
};

/* =========================================================
   COMPONENTE
========================================================= */

export default function RecuperarSenhaAdmin() {

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    inicializando,
    carregando,
    operacaoEmAndamento,
    recuperarSenha,
  } = useAuth();

  /* =======================================================
     ESTADOS DO FORMULÁRIO
  ======================================================= */

  const [dados, setDados] =
    useState<DadosRecuperacaoSenha>({
      ...DADOS_INICIAIS,
    });

  const [erros, setErros] =
    useState<
      ErrosFormulario<DadosRecuperacaoSenha>
    >({});

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  const [enviando, setEnviando] =
    useState(false);

  const [
    solicitacaoConcluida,
    setSolicitacaoConcluida,
  ] = useState(false);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const enviandoRef = useRef(false);

  const ocupado =
    inicializando ||
    carregando ||
    enviando;

  const recuperando =
    enviando ||
    operacaoEmAndamento === "recuperacao_senha";

  /* =======================================================
     ATUALIZAR E-MAIL
  ======================================================= */

  function atualizarEmail(valor: string) {

    setDados({
      email: valor,
    });

    setErros({});

    setErroGeral(null);
  }

  /* =======================================================
     SOLICITAR RECUPERAÇÃO DE SENHA
  ======================================================= */

  async function handleRecuperarSenha(
    evento: FormEvent<HTMLFormElement>,
  ) {

    evento.preventDefault();

    /* IMPEDIR SOLICITAÇÕES DUPLICADAS */

    if (
      ocupado ||
      enviandoRef.current ||
      solicitacaoConcluida ||
      estado.status !== "nao_autenticado"
    ) {
      return;
    }

    setErros({});
    setErroGeral(null);

    /* VALIDAR E-MAIL */

    const validacao =
      validarRecuperacaoSenha(dados);

    if (!validacao.valido) {

      setErros(validacao.erros);

      return;
    }

    /* BLOQUEAR FORMULÁRIO */

    enviandoRef.current = true;

    setEnviando(true);

    try {

      /* ===============================================
         RECUPERAÇÃO CENTRALIZADA

         Utiliza o serviço de autenticação existente.

         A autorização administrativa não é concedida
         nem modificada pela recuperação de senha.
      =============================================== */

      const resultado =
        await recuperarSenha(
          validacao.dados,
        );

      if (!resultado.sucesso) {

        setErroGeral(
          tratarErroAuth(
            resultado.erro,
            "recuperacao_senha",
          ),
        );

        return;
      }

      /* LIMPAR DADOS DO FORMULÁRIO */

      setDados({
        ...DADOS_INICIAIS,
      });

      setErros({});

      /* EXIBIR CONFIRMAÇÃO GENÉRICA */

      setSolicitacaoConcluida(true);

    } catch (erro: unknown) {

      setErroGeral(
        tratarErroAuth(
          erro,
          "recuperacao_senha",
        ),
      );

    } finally {

      enviandoRef.current = false;

      setEnviando(false);
    }
  }

  /* =======================================================
     ESTADO DE CARREGAMENTO INICIAL
  ======================================================= */

  if (
    inicializando ||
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
            size={40}

            strokeWidth={1.7}

            aria-hidden="true"

            className="
              mb-5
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
            Verificando sessão
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#b4a4ac]
            "
          >
            Aguarde enquanto verificamos
            as condições de acesso.
          </p>

        </div>

      </AuthLayoutAdmin>
    );
  }

  /* =======================================================
     ADMINISTRADOR JÁ AUTENTICADO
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
     BLOQUEAR SESSÕES EXISTENTES OU INVÁLIDAS
  ======================================================= */

  if (estado.status !== "nao_autenticado") {

    return (
      <AuthLayoutAdmin>

        <div className="text-center">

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

          <h1
            className="
              mb-3
              text-2xl
              font-semibold
              text-[#f2ede6]
            "
          >
            Recuperação indisponível
          </h1>

          <p
            className="
              mb-8
              text-sm
              leading-7
              text-[#b4a4ac]
            "
          >
            Retorne à página de login administrativo
            para verificar ou encerrar a sessão
            existente antes de solicitar a
            recuperação de senha.
          </p>

          <Link
            to="/admin/login"

            className="
              inline-flex
              min-h-13
              w-full
              items-center
              justify-center
              gap-2
              rounded-xl
              bg-[#ff2970]
              px-5
              py-3
              text-sm
              font-semibold
              text-[#141012]
              transition-colors
              hover:bg-[#ff6798]
              focus-visible:outline-2
              focus-visible:outline-offset-4
              focus-visible:outline-[#ff2970]
            "
          >

            <ArrowLeft
              size={18}
              aria-hidden="true"
            />

            Voltar para o login

          </Link>

        </div>

      </AuthLayoutAdmin>
    );
  }

  /* =======================================================
     SOLICITAÇÃO CONCLUÍDA
  ======================================================= */

  if (solicitacaoConcluida) {

    return (
      <AuthLayoutAdmin>

        <div className="text-center">

          {/* ÍCONE DE CONFIRMAÇÃO */}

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
              border-emerald-500/20
              bg-emerald-500/10
              text-emerald-400
            "
          >

            <MailCheck
              size={38}

              strokeWidth={1.6}

              aria-hidden="true"
            />

          </div>

          {/* TÍTULO */}

          <h1
            className="
              mb-4
              text-3xl
              font-semibold
              tracking-tight
              text-[#f2ede6]
            "
          >
            Solicitação recebida
          </h1>

          {/* MENSAGEM GENÉRICA */}

          <p
            role="status"

            className="
              mb-8
              text-sm
              leading-7
              text-[#b4a4ac]
            "
          >
            {MENSAGEM_RECUPERACAO_SENHA}
          </p>

          {/* INSTRUÇÕES DE SEGURANÇA */}

          <div
            className="
              mb-8
              rounded-xl
              border
              border-[#55434b]
              bg-[#201a1d]
              p-5
              text-left
            "
          >

            <div
              className="
                mb-4
                flex
                items-center
                gap-2
              "
            >

              <ShieldCheck
                size={20}

                aria-hidden="true"

                className="text-[#ff2970]"
              />

              <h2
                className="
                  text-sm
                  font-semibold
                  text-[#f2ede6]
                "
              >
                Recomendações de segurança
              </h2>

            </div>

            <ul
              className="
                list-disc
                space-y-3
                pl-5
                text-xs
                leading-6
                text-[#b4a4ac]
              "
            >

              <li>
                Verifique sua caixa de entrada
                e a pasta de spam.
              </li>

              <li>
                Utilize somente o link oficial
                de recuperação recebido.
              </li>

              <li>
                Não compartilhe o link de
                redefinição com outras pessoas.
              </li>

              <li>
                Escolha uma senha forte e exclusiva
                para sua conta administrativa.
              </li>

            </ul>

          </div>

          {/* VOLTAR PARA O LOGIN */}

          <Link
            to="/admin/login"

            className="
              inline-flex
              min-h-13
              w-full
              items-center
              justify-center
              gap-2
              rounded-xl
              bg-[#ff2970]
              px-5
              py-3
              text-sm
              font-semibold
              text-[#141012]
              transition-colors
              hover:bg-[#ff6798]
              focus-visible:outline-2
              focus-visible:outline-offset-4
              focus-visible:outline-[#ff2970]
            "
          >

            Voltar para o login

            <ArrowRight
              size={18}
              aria-hidden="true"
            />

          </Link>

        </div>

      </AuthLayoutAdmin>
    );
  }

  /* =======================================================
     FORMULÁRIO DE RECUPERAÇÃO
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
            h-13
            w-13
            items-center
            justify-center
            rounded-xl
            border
            border-[#ff2970]/20
            bg-[#ff2970]/10
            text-[#ff2970]
          "
        >

          <KeyRound
            size={26}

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
          Recuperar senha
        </h1>

        <p
          className="
            text-sm
            leading-7
            text-[#b4a4ac]
          "
        >
          Informe o e-mail vinculado à sua
          conta administrativa para solicitar
          a redefinição da senha.
        </p>

      </div>

      {/* ===============================================
          MENSAGEM DE ERRO
      =============================================== */}

      {erroGeral && (

        <div className="mb-6">

          <MensagemAuth
            tipo="erro"

            titulo="Não foi possível continuar"

            mensagem={erroGeral.mensagem}

            requestId={erroGeral.requestId}

            tema="administrador"
          />

        </div>

      )}

      {/* ===============================================
          FORMULÁRIO
      =============================================== */}

      <form
        noValidate

        aria-busy={ocupado}

        onSubmit={handleRecuperarSenha}

        className="space-y-6"
      >

        {/* E-MAIL ADMINISTRATIVO */}

        <CampoEmail
          id="admin-recuperacao-email"

          name="email"

          label="E-mail administrativo"

          value={dados.email}

          onChange={atualizarEmail}

          placeholder="Digite seu e-mail"

          autoComplete="email"

          erro={erros.email}

          disabled={ocupado}

          tema="administrador"

          required
        />

        {/* ENVIAR SOLICITAÇÃO */}

        <BotaoAuth
          type="submit"

          tema="administrador"

          variante="primario"

          tamanho="medio"

          icone={ArrowRight}

          posicaoIcone="direita"

          carregando={recuperando}

          textoCarregando="Enviando solicitação..."

          disabled={ocupado}

          larguraTotal
        >
          Enviar instruções
        </BotaoAuth>

      </form>

      {/* ===============================================
          VOLTAR PARA O LOGIN
      =============================================== */}

      <div
        className="
          mt-6
          flex
          justify-center
        "
      >

        <Link
          to="/admin/login"

          className="
            inline-flex
            items-center
            gap-2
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

          <ArrowLeft
            size={17}
            aria-hidden="true"
          />

          Voltar para o login administrativo

        </Link>

      </div>

      {/* ===============================================
          AVISO DE SEGURANÇA
      =============================================== */}

      <div
        className="
          mt-8
          flex
          items-start
          gap-3
          border-t
          border-[#382b31]
          pt-6
        "
      >

        <ShieldCheck
          size={20}

          strokeWidth={1.7}

          aria-hidden="true"

          className="
            shrink-0
            text-[#ff2970]
          "
        />

        <div>

          <p
            className="
              mb-1
              text-xs
              font-semibold
              text-[#f2ede6]
            "
          >
            Segurança da conta
          </p>

          <p
            className="
              text-xs
              leading-6
              text-[#b4a4ac]
            "
          >
            Nunca compartilhe o link de recuperação
            de senha recebido por e-mail.
            A redefinição de senha não concede
            permissões administrativas.
          </p>

        </div>

      </div>

    </AuthLayoutAdmin>
  );
}