import {
  useState,
  useRef,
  type FormEvent,
} from "react";

import {
  Link,
  Navigate,
  useNavigate,
} from "react-router-dom";

import {
  ArrowLeft,
  UserRound,
  ShieldCheck,
  LockKeyhole,
  Package,
  MapPin,
  LogOut,
  Mail,
  ChevronRight,
  CircleAlert,
} from "lucide-react";

import { useAuth } from "../../../hooks/useAuth";

import CampoSenha from "../compartilhados/CampoSenha";

import BotaoAuth from "../compartilhados/BotaoAuth";

import MensagemAuth from "../compartilhados/MensagemAuth";

import {
  validarAlteracaoSenha,
} from "../../../utils/validacaoAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  DadosAlteracaoSenha,
  ErrosFormulario,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - ÁREA PRIVADA DO CLIENTE
========================================================= */

type SecaoConta =
  | "dados"
  | "seguranca";

type OperacaoConta =
  | "alterar_senha"
  | "logout";

const DADOS_INICIAIS_SENHA: DadosAlteracaoSenha = {
  senhaAtual: "",
  novaSenha: "",
  confirmarNovaSenha: "",
};

/* =========================================================
   COMPONENTE
========================================================= */

export default function MinhaConta() {

  /* =======================================================
     NAVEGAÇÃO
  ======================================================= */

  const navigate = useNavigate();

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    cliente,
    carregando,
    inicializando,
    alterarSenha,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS DA PÁGINA
  ======================================================= */

  const [secao, setSecao] =
    useState<SecaoConta>("dados");

  const [operacao, setOperacao] =
    useState<OperacaoConta | null>(null);

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  /* =======================================================
     FORMULÁRIO DE ALTERAÇÃO DE SENHA
  ======================================================= */

  const [dadosSenha, setDadosSenha] =
    useState<DadosAlteracaoSenha>({
      ...DADOS_INICIAIS_SENHA,
    });

  const [errosSenha, setErrosSenha] =
    useState<ErrosFormulario<DadosAlteracaoSenha>>({});

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const operacaoRef =
    useRef<OperacaoConta | null>(null);

  const ocupado =
    carregando ||
    inicializando ||
    operacao !== null;

  /* =======================================================
     LIMPAR FORMULÁRIO
  ======================================================= */

  function limparFormularioSenha() {
    setDadosSenha({
      ...DADOS_INICIAIS_SENHA,
    });

    setErrosSenha({});
  }

  /* =======================================================
     ALTERAR SEÇÃO
  ======================================================= */

  function selecionarSecao(
    novaSecao: SecaoConta,
  ) {
    if (
      ocupado ||
      operacaoRef.current !== null
    ) {
      return;
    }

    limparFormularioSenha();

    setErroGeral(null);

    setSecao(novaSecao);
  }

  /* =======================================================
     ATUALIZAR CAMPO DE SENHA
  ======================================================= */

  function atualizarCampoSenha(
    campo: keyof DadosAlteracaoSenha,
    valor: string,
  ) {
    setDadosSenha((anterior) => ({
      ...anterior,
      [campo]: valor,
    }));

    setErrosSenha((anterior) => {
      const novosErros = {
        ...anterior,
      };

      delete novosErros[campo];

      if (campo === "novaSenha") {
        delete novosErros.confirmarNovaSenha;
      }

      return novosErros;
    });

    setErroGeral(null);
  }

  /* =======================================================
     INICIAR OPERAÇÃO
  ======================================================= */

  function iniciarOperacao(
    tipo: OperacaoConta,
  ): boolean {
    if (
      ocupado ||
      operacaoRef.current !== null ||
      estado.status !== "autenticado" ||
      estado.usuario.perfil !== "cliente" ||
      !estado.usuario.emailVerificado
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
     ALTERAR SENHA
  ======================================================= */

  async function handleAlterarSenha(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      ocupado ||
      operacaoRef.current !== null
    ) {
      return;
    }

    setErrosSenha({});
    setErroGeral(null);

    /* VALIDAR FORMULÁRIO */

    const validacao =
      validarAlteracaoSenha(dadosSenha);

    if (!validacao.valido) {
      setErrosSenha(validacao.erros);
      return;
    }

    if (!iniciarOperacao("alterar_senha")) {
      return;
    }

    try {

      /* ALTERAÇÃO CENTRALIZADA */

      const resultado =
        await alterarSenha(validacao.dados);

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      /* REMOVER SENHAS DO ESTADO LOCAL */

      limparFormularioSenha();

      /*
       * O serviço de autenticação é responsável
       * por encerrar a sessão após a alteração.
       */

      navigate("/login", {
        replace: true,
      });

    } catch (erro: unknown) {

      setErroGeral(
        tratarErroAuth(
          erro,
          "alteracao_senha",
        ),
      );

    } finally {

      limparFormularioSenha();

      finalizarOperacao();
    }
  }

  /* =======================================================
     ENCERRAR SESSÃO
  ======================================================= */

  async function handleLogout() {
    if (!iniciarOperacao("logout")) {
      return;
    }

    limparFormularioSenha();

    try {

      const resultado = await logout();

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      navigate("/login", {
        replace: true,
      });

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
     PROTEÇÃO COMPLEMENTAR

     A proteção principal será realizada pelo RotaCliente.
  ======================================================= */

  if (
    inicializando ||
    estado.status === "validando" ||
    estado.status === "inicializando"
  ) {
    return (
      <main
        className="
          flex
          min-h-dvh
          items-center
          justify-center
          bg-white
          px-6
        "
      >
        <p
          role="status"
          className="text-sm text-[#6f686b]"
        >
          Validando sua sessão...
        </p>
      </main>
    );
  }

  if (estado.status === "email_pendente") {
    return (
      <Navigate
        to="/verificar-email"
        replace
      />
    );
  }

  if (
    estado.status === "autenticado" &&
    estado.usuario.perfil === "administrador"
  ) {
    return <Navigate to="/" replace />;
  }

  if (
    estado.status !== "autenticado" ||
    !cliente
  ) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (!cliente.emailVerificado) {
    return (
      <Navigate
        to="/verificar-email"
        replace
      />
    );
  }

  /* =======================================================
     INFORMAÇÕES DO CLIENTE
  ======================================================= */

  const nomeCliente =
    cliente.nome?.trim() ||
    "Cliente";

  const primeiroNome =
    nomeCliente.split(/\s+/)[0];

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <main
      className="
        min-h-dvh
        bg-[#faf8f9]
        text-[#1a1719]
      "
    >

      {/* ===============================================
          CABEÇALHO
      =============================================== */}

      <header
        className="
          border-b
          border-[#eae6e4]
          bg-white
        "
      >

        <div
          className="
            mx-auto
            flex
            min-h-20
            max-w-6xl
            items-center
            justify-between
            gap-4
            px-5
            sm:px-8
          "
        >

          <Link
            to="/"

            className="
              inline-flex
              items-center
              gap-2
              rounded-sm
              text-sm
              font-medium
              text-[#b91f52]
              transition-colors
              hover:text-[#941943]
              focus-visible:outline-2
              focus-visible:outline-offset-4
              focus-visible:outline-[#b91f52]
            "
          >
            <ArrowLeft
              size={18}
              aria-hidden="true"
            />

            Voltar para a loja
          </Link>

          <Link
            to="/"
            aria-label="Inniger - Página inicial"
          >
            <img
              src="/inniger-logo.png"

              alt="Inniger"

              className="
                h-auto
                w-28
                object-contain
                sm:w-36
              "
            />
          </Link>

        </div>

      </header>

      {/* ===============================================
          CONTEÚDO PRINCIPAL
      =============================================== */}

      <div
        className="
          mx-auto
          max-w-6xl
          px-5
          py-8
          sm:px-8
          sm:py-12
        "
      >

        {/* TÍTULO */}

        <div className="mb-8">

          <h1
            className="
              mb-2
              text-3xl
              font-semibold
              tracking-tight
              sm:text-4xl
            "
          >
            Minha conta
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#6f686b]
            "
          >
            Gerencie seus dados e a segurança
            da sua conta.
          </p>

        </div>

        {/* =============================================
            IDENTIFICAÇÃO DO CLIENTE
        ============================================= */}

        <section
          className="
            mb-6
            rounded-2xl
            border
            border-[#eae6e4]
            bg-white
            p-5
            sm:p-7
          "
        >

          <div
            className="
              flex
              items-center
              gap-4
              sm:gap-5
            "
          >

            <div
              className="
                flex
                h-16
                w-16
                shrink-0
                items-center
                justify-center
                rounded-full
                bg-[#fff0f4]
                text-[#b91f52]
                sm:h-20
                sm:w-20
              "
            >
              <UserRound
                size={32}
                strokeWidth={1.6}
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0 flex-1">

              <h2
                className="
                  mb-1
                  break-words
                  text-xl
                  font-semibold
                  sm:text-2xl
                "
              >
                Olá, {primeiroNome}
              </h2>

              <p
                className="
                  break-all
                  text-sm
                  text-[#6f686b]
                "
              >
                {cliente.email ??
                  "E-mail indisponível"}
              </p>

              <div
                className="
                  mt-2
                  flex
                  items-center
                  gap-1.5
                  text-xs
                  font-medium
                  text-emerald-700
                "
              >
                <ShieldCheck
                  size={16}
                  aria-hidden="true"
                />

                E-mail verificado
              </div>

            </div>

          </div>

        </section>

        {/* =============================================
            MENSAGENS GERAIS
        ============================================= */}

        {erroGeral && (
          <div className="mb-6">

            <MensagemAuth
              tipo="erro"

              mensagem={erroGeral.mensagem}

              requestId={erroGeral.requestId}

              tema="cliente"
            />

          </div>
        )}

        {/* =============================================
            MENU E CONTEÚDO
        ============================================= */}

        <div
          className="
            grid
            gap-6
            lg:grid-cols-[280px_minmax(0,1fr)]
          "
        >

          {/* ===========================================
              MENU DA CONTA
          =========================================== */}

          <aside
            aria-label="Opções da conta"

            className="
              h-fit
              rounded-2xl
              border
              border-[#eae6e4]
              bg-white
              p-3
            "
          >

            <div
              className="
                grid
                grid-cols-2
                gap-2
                lg:grid-cols-1
              "
            >

              {/* MEUS DADOS */}

              <button
                type="button"

                disabled={ocupado}

                aria-pressed={secao === "dados"}

                onClick={() =>
                  selecionarSecao("dados")
                }

                className={`
                  flex
                  min-h-16
                  items-center
                  gap-3
                  rounded-xl
                  p-3
                  text-left
                  transition-colors
                  disabled:opacity-60
                  focus-visible:outline-2
                  focus-visible:outline-[#b91f52]
                  ${
                    secao === "dados"
                      ? "bg-[#fff0f4] text-[#b91f52]"
                      : "text-[#6f686b] hover:bg-[#faf8f9]"
                  }
                `}
              >

                <UserRound
                  size={22}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <span className="flex-1">

                  <span
                    className="
                      block
                      text-sm
                      font-semibold
                    "
                  >
                    Meus dados
                  </span>

                  <span
                    className="
                      mt-1
                      block
                      text-xs
                      font-normal
                    "
                  >
                    Informações pessoais
                  </span>

                </span>

                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className="hidden lg:block"
                />

              </button>

              {/* SEGURANÇA */}

              <button
                type="button"

                disabled={ocupado}

                aria-pressed={secao === "seguranca"}

                onClick={() =>
                  selecionarSecao("seguranca")
                }

                className={`
                  flex
                  min-h-16
                  items-center
                  gap-3
                  rounded-xl
                  p-3
                  text-left
                  transition-colors
                  disabled:opacity-60
                  focus-visible:outline-2
                  focus-visible:outline-[#b91f52]
                  ${
                    secao === "seguranca"
                      ? "bg-[#fff0f4] text-[#b91f52]"
                      : "text-[#6f686b] hover:bg-[#faf8f9]"
                  }
                `}
              >

                <LockKeyhole
                  size={22}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <span className="flex-1">

                  <span
                    className="
                      block
                      text-sm
                      font-semibold
                    "
                  >
                    Segurança
                  </span>

                  <span
                    className="
                      mt-1
                      block
                      text-xs
                      font-normal
                    "
                  >
                    Alterar minha senha
                  </span>

                </span>

                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className="hidden lg:block"
                />

              </button>

              {/* PEDIDOS - FUTURA IMPLEMENTAÇÃO */}

              <div
                className="
                  flex
                  min-h-16
                  items-center
                  gap-3
                  rounded-xl
                  p-3
                  text-[#9b9095]
                "
              >

                <Package
                  size={22}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <div>

                  <p className="text-sm font-medium">
                    Meus pedidos
                  </p>

                  <p className="mt-1 text-xs">
                    Em breve
                  </p>

                </div>

              </div>

              {/* ENDEREÇOS - FUTURA IMPLEMENTAÇÃO */}

              <div
                className="
                  flex
                  min-h-16
                  items-center
                  gap-3
                  rounded-xl
                  p-3
                  text-[#9b9095]
                "
              >

                <MapPin
                  size={22}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <div>

                  <p className="text-sm font-medium">
                    Endereços
                  </p>

                  <p className="mt-1 text-xs">
                    Em breve
                  </p>

                </div>

              </div>

            </div>

            {/* ENCERRAR SESSÃO */}

            <div
              className="
                mt-4
                border-t
                border-[#eae6e4]
                pt-4
              "
            >

              <BotaoAuth
                type="button"

                variante="terciario"

                tema="cliente"

                icone={LogOut}

                carregando={operacao === "logout"}

                textoCarregando="Encerrando sessão..."

                disabled={ocupado}

                onClick={handleLogout}

                larguraTotal
              >
                Encerrar sessão
              </BotaoAuth>

            </div>

          </aside>

          {/* ===========================================
              CONTEÚDO DA SEÇÃO
          =========================================== */}

          <section
            aria-busy={ocupado}

            className="
              min-w-0
              rounded-2xl
              border
              border-[#eae6e4]
              bg-white
              p-5
              sm:p-8
            "
          >

            {secao === "dados" ? (

              /* =======================================
                  INFORMAÇÕES PESSOAIS
              ======================================= */

              <div>

                <div className="mb-8">

                  <h2
                    className="
                      mb-2
                      text-xl
                      font-semibold
                    "
                  >
                    Informações pessoais
                  </h2>

                  <p
                    className="
                      text-sm
                      leading-6
                      text-[#6f686b]
                    "
                  >
                    Consulte as informações
                    vinculadas à sua conta.
                  </p>

                </div>

                <dl className="space-y-6">

                  {/* NOME */}

                  <div>

                    <dt
                      className="
                        mb-2
                        text-sm
                        font-medium
                      "
                    >
                      Nome completo
                    </dt>

                    <dd
                      className="
                        flex
                        min-h-13
                        items-center
                        gap-3
                        rounded-xl
                        border
                        border-[#eae6e4]
                        bg-[#faf8f9]
                        px-4
                        py-3
                        text-sm
                      "
                    >

                      <UserRound
                        size={19}
                        className="
                          shrink-0
                          text-[#9b9095]
                        "
                        aria-hidden="true"
                      />

                      <span className="break-words">
                        {cliente.nome ??
                          "Não informado"}
                      </span>

                    </dd>

                  </div>

                  {/* E-MAIL */}

                  <div>

                    <dt
                      className="
                        mb-2
                        text-sm
                        font-medium
                      "
                    >
                      E-mail
                    </dt>

                    <dd
                      className="
                        flex
                        min-h-13
                        items-center
                        gap-3
                        rounded-xl
                        border
                        border-[#eae6e4]
                        bg-[#faf8f9]
                        px-4
                        py-3
                        text-sm
                      "
                    >

                      <Mail
                        size={19}
                        className="
                          shrink-0
                          text-[#9b9095]
                        "
                        aria-hidden="true"
                      />

                      <span className="break-all">
                        {cliente.email ??
                          "Não informado"}
                      </span>

                    </dd>

                  </div>

                  {/* STATUS */}

                  <div>

                    <dt
                      className="
                        mb-2
                        text-sm
                        font-medium
                      "
                    >
                      Status de verificação
                    </dt>

                    <dd
                      className="
                        flex
                        items-center
                        gap-2
                        rounded-xl
                        border
                        border-emerald-200
                        bg-emerald-50
                        p-4
                        text-sm
                        font-medium
                        text-emerald-800
                      "
                    >

                      <ShieldCheck
                        size={20}
                        className="shrink-0"
                        aria-hidden="true"
                      />

                      E-mail confirmado

                    </dd>

                  </div>

                </dl>

                {/* PRIVACIDADE */}

                <div
                  className="
                    mt-8
                    flex
                    items-start
                    gap-3
                    border-t
                    border-[#eae6e4]
                    pt-6
                  "
                >

                  <ShieldCheck
                    size={20}
                    className="
                      shrink-0
                      text-[#b91f52]
                    "
                    aria-hidden="true"
                  />

                  <p
                    className="
                      text-xs
                      leading-6
                      text-[#6f686b]
                    "
                  >
                    Respeitamos sua privacidade.
                    Mantenha suas credenciais
                    protegidas e nunca compartilhe
                    sua senha.
                  </p>

                </div>

              </div>

            ) : (

              /* =======================================
                  SEGURANÇA DA CONTA
              ======================================= */

              <div>

                <div className="mb-6">

                  <h2
                    className="
                      mb-2
                      text-xl
                      font-semibold
                    "
                  >
                    Alterar minha senha
                  </h2>

                  <p
                    className="
                      text-sm
                      leading-6
                      text-[#6f686b]
                    "
                  >
                    Informe sua senha atual e
                    escolha uma nova senha para
                    proteger sua conta.
                  </p>

                </div>

                {/* AVISO DE SEGURANÇA */}

                <div
                  className="
                    mb-6
                    flex
                    items-start
                    gap-3
                    rounded-xl
                    border
                    border-amber-200
                    bg-amber-50
                    p-4
                  "
                >

                  <CircleAlert
                    size={20}
                    className="
                      shrink-0
                      text-amber-700
                    "
                    aria-hidden="true"
                  />

                  <p
                    className="
                      text-sm
                      leading-6
                      text-amber-800
                    "
                  >
                    Após alterar sua senha,
                    será necessário entrar
                    novamente na sua conta.
                  </p>

                </div>

                {/* FORMULÁRIO */}

                <form
                  noValidate

                  onSubmit={handleAlterarSenha}

                  className="space-y-6"
                >

                  {/* SENHA ATUAL */}

                  <CampoSenha
                    id="senha-atual"

                    name="senhaAtual"

                    label="Senha atual"

                    value={dadosSenha.senhaAtual}

                    onChange={(valor) =>
                      atualizarCampoSenha(
                        "senhaAtual",
                        valor,
                      )
                    }

                    placeholder="Digite sua senha atual"

                    autoComplete="current-password"

                    erro={errosSenha.senhaAtual}

                    disabled={ocupado}

                    tema="cliente"
                  />

                  {/* NOVA SENHA */}

                  <CampoSenha
                    id="nova-senha"

                    name="novaSenha"

                    label="Nova senha"

                    value={dadosSenha.novaSenha}

                    onChange={(valor) =>
                      atualizarCampoSenha(
                        "novaSenha",
                        valor,
                      )
                    }

                    placeholder="Digite sua nova senha"

                    autoComplete="new-password"

                    mostrarRequisitos

                    erro={errosSenha.novaSenha}

                    disabled={ocupado}

                    tema="cliente"
                  />

                  {/* CONFIRMAR NOVA SENHA */}

                  <CampoSenha
                    id="confirmar-nova-senha"

                    name="confirmarNovaSenha"

                    label="Confirme sua nova senha"

                    value={
                      dadosSenha.confirmarNovaSenha
                    }

                    onChange={(valor) =>
                      atualizarCampoSenha(
                        "confirmarNovaSenha",
                        valor,
                      )
                    }

                    placeholder="Repita sua nova senha"

                    autoComplete="new-password"

                    erro={
                      errosSenha.confirmarNovaSenha
                    }

                    disabled={ocupado}

                    tema="cliente"
                  />

                  {/* BOTÕES */}

                  <div
                    className="
                      flex
                      flex-col
                      gap-3
                      pt-2
                      sm:flex-row
                    "
                  >

                    <BotaoAuth
                      type="submit"

                      variante="primario"

                      tema="cliente"

                      icone={LockKeyhole}

                      carregando={
                        operacao === "alterar_senha"
                      }

                      textoCarregando="Alterando senha..."

                      disabled={ocupado}

                      larguraTotal
                    >
                      Alterar senha
                    </BotaoAuth>

                    <BotaoAuth
                      type="button"

                      variante="secundario"

                      tema="cliente"

                      disabled={ocupado}

                      onClick={() =>
                        selecionarSecao("dados")
                      }

                      larguraTotal
                    >
                      Cancelar
                    </BotaoAuth>

                  </div>

                </form>

              </div>

            )}

          </section>

        </div>

        {/* =============================================
            RODAPÉ
        ============================================= */}

        <footer
          className="
            mt-12
            border-t
            border-[#eae6e4]
            py-6
            text-center
          "
        >

          <p
            className="
              text-xs
              leading-6
              text-[#6f686b]
            "
          >
            © {new Date().getFullYear()} Inniger.
            Todos os direitos reservados.
          </p>

        </footer>

      </div>

    </main>
  );
}