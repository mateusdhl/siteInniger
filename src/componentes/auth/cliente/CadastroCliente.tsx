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
  UserRound,
  UserPlus,
  CircleAlert,
} from "lucide-react";

import AuthLayoutCliente from "./AuthLayoutCliente";

import CampoEmail from "../compartilhados/CampoEmail";
import CampoSenha from "../compartilhados/CampoSenha";
import MensagemAuth from "../compartilhados/MensagemAuth";
import BotaoAuth from "../compartilhados/BotaoAuth";

import { useAuth } from "../../../hooks/useAuth";

import {
  validarCadastroCliente,
  LIMITES_AUTH,
} from "../../../utils/validacaoAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  DadosCadastroCliente,
  ErrosFormulario,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - CADASTRO DE CLIENTE
========================================================= */

export default function CadastroCliente() {
  /* =======================================================
     NAVEGAÇÃO
  ======================================================= */

  const navigate = useNavigate();

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    cadastrarCliente,
    carregando,
    inicializando,
    operacaoEmAndamento,
  } = useAuth();

  /* =======================================================
     ESTADOS DO FORMULÁRIO
  ======================================================= */

  const [dados, setDados] =
    useState<DadosCadastroCliente>({
      nome: "",
      email: "",
      senha: "",
      confirmarSenha: "",
      aceitarTermos: false,
    });

  const [erros, setErros] =
    useState<ErrosFormulario<DadosCadastroCliente>>({});

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  const [enviando, setEnviando] =
    useState(false);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const enviandoRef = useRef(false);

  const formularioBloqueado =
    inicializando ||
    carregando ||
    enviando;

  const cadastrando =
    enviando ||
    operacaoEmAndamento === "cadastro";

  /* =======================================================
     ATUALIZAÇÃO DOS CAMPOS
  ======================================================= */

  function atualizarCampo<
    K extends keyof DadosCadastroCliente,
  >(
    campo: K,
    valor: DadosCadastroCliente[K],
  ) {
    setDados((estadoAnterior) => ({
      ...estadoAnterior,
      [campo]: valor,
    }));

    setErros((estadoAnterior) => {
      const novosErros = {
        ...estadoAnterior,
      };

      delete novosErros[campo];

      if (campo === "senha") {
        delete novosErros.confirmarSenha;
      }

      return novosErros;
    });

    setErroGeral(null);
  }

  /* =======================================================
     CADASTRAR CLIENTE
  ======================================================= */

  async function handleCadastro(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      formularioBloqueado ||
      enviandoRef.current
    ) {
      return;
    }

    setErros({});
    setErroGeral(null);

    /* VALIDAÇÃO DOS DADOS */

    const validacao =
      validarCadastroCliente(dados);

    if (!validacao.valido) {
      setErros(validacao.erros);
      return;
    }

    /* BLOQUEIO DE ENVIOS SIMULTÂNEOS */

    enviandoRef.current = true;
    setEnviando(true);

    try {
      /* CADASTRO CENTRALIZADO */

      const resultado =
        await cadastrarCliente(
          validacao.dados,
        );

      /* TRATAMENTO DE FALHA */

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      /* LIMPAR DADOS SENSÍVEIS */

      setDados({
        nome: "",
        email: "",
        senha: "",
        confirmarSenha: "",
        aceitarTermos: false,
      });

      /* ENCAMINHAR PARA VERIFICAÇÃO */

      navigate("/verificar-email", {
        replace: true,

        state: {
          cadastroConcluido: true,

          verificacaoEmailEnviada:
            resultado.dados.verificacaoEmailEnviada,
        },
      });
    } catch (erro: unknown) {
      setErroGeral(
        tratarErroAuth(
          erro,
          "cadastro",
        ),
      );
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  /* =======================================================
     VERIFICAR SESSÃO EXISTENTE
  ======================================================= */

  if (!enviando) {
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
      estado.usuario.perfil === "cliente"
    ) {
      return (
        <Navigate
          to="/"
          replace
        />
      );
    }
  }

  /* =======================================================
     MENSAGEM DE ERRO
  ======================================================= */

  const mensagemErro =
    erroGeral ??
    (
      estado.status === "erro" ||
      estado.status === "acesso_negado"
        ? estado.erro
        : null
    );

  /* =======================================================
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <AuthLayoutCliente
      title="Sua liberdade começa aqui."

      subtitle="Crie sua conta e descubra uma nova experiência de bem-estar, liberdade e autocuidado."
    >
      <div className="w-full">

        {/* ===============================================
            CABEÇALHO
        =============================================== */}

        <div className="mb-8">

          <h1
            className="
              mb-2
              text-3xl
              font-semibold
              tracking-tight
              text-[#1a1719]
              sm:text-[32px]
            "
          >
            Crie sua conta
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#6f686b]
            "
          >
            Preencha seus dados para começar
            sua experiência com a Inniger.
          </p>

        </div>

        {/* ===============================================
            FORMULÁRIO
        =============================================== */}

        <form
          onSubmit={handleCadastro}

          noValidate

          aria-busy={formularioBloqueado}

          className="space-y-5"
        >

          {/* =============================================
              NOME COMPLETO
          ============================================= */}

          <div>

            <label
              htmlFor="cadastro-nome"

              className="
                mb-2
                block
                text-sm
                font-medium
                text-[#1a1719]
              "
            >
              Nome completo
            </label>

            <div className="relative">

              <UserRound
                aria-hidden="true"

                size={18}

                strokeWidth={1.8}

                className="
                  pointer-events-none
                  absolute
                  left-4
                  top-1/2
                  -translate-y-1/2
                  text-[#9b9095]
                "
              />

              <input
                id="cadastro-nome"

                name="nome"

                type="text"

                autoComplete="name"

                placeholder="Digite seu nome completo"

                value={dados.nome}

                onChange={(evento) =>
                  atualizarCampo(
                    "nome",
                    evento.target.value,
                  )
                }

                maxLength={
                  LIMITES_AUTH.nomeMaximo
                }

                disabled={formularioBloqueado}

                required

                aria-invalid={Boolean(erros.nome)}

                aria-describedby={
                  erros.nome
                    ? "cadastro-nome-erro"
                    : undefined
                }

                className={`
                  min-h-[52px]
                  w-full
                  rounded-xl
                  border
                  bg-white
                  py-3.5
                  pl-12
                  pr-4
                  text-sm
                  text-[#292124]
                  outline-none
                  transition-colors
                  duration-200
                  placeholder:text-[#9b9095]
                  focus:ring-2
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                  motion-reduce:transition-none
                  ${
                    erros.nome
                      ? `
                        border-red-400
                        focus:border-red-500
                        focus:ring-red-500/10
                      `
                      : `
                        border-[#d6ced1]
                        focus:border-[#5c1521]
                        focus:ring-[#5c1521]/10
                      `
                  }
                `}
              />

            </div>

            {erros.nome && (
              <p
                id="cadastro-nome-erro"

                role="alert"

                className="
                  mt-2
                  flex
                  items-start
                  gap-1.5
                  text-xs
                  leading-relaxed
                  text-red-600
                "
              >
                <CircleAlert
                  aria-hidden="true"

                  size={14}

                  className="mt-0.5 shrink-0"
                />

                {erros.nome}
              </p>
            )}

          </div>

          {/* =============================================
              E-MAIL
          ============================================= */}

          <CampoEmail
            id="cadastro-email"

            name="email"

            label="E-mail"

            value={dados.email}

            onChange={(valor) =>
              atualizarCampo(
                "email",
                valor,
              )
            }

            placeholder="seuemail@exemplo.com"

            autoComplete="email"

            erro={erros.email}

            disabled={formularioBloqueado}

            tema="cliente"
          />

          {/* =============================================
              SENHA
          ============================================= */}

          <CampoSenha
            id="cadastro-senha"

            name="senha"

            label="Senha"

            value={dados.senha}

            onChange={(valor) =>
              atualizarCampo(
                "senha",
                valor,
              )
            }

            placeholder="Crie uma senha segura"

            autoComplete="new-password"

            erro={erros.senha}

            disabled={formularioBloqueado}

            mostrarRequisitos

            tema="cliente"
          />

          {/* =============================================
              CONFIRMAÇÃO DE SENHA
          ============================================= */}

          <CampoSenha
            id="cadastro-confirmar-senha"

            name="confirmarSenha"

            label="Confirmar senha"

            value={dados.confirmarSenha}

            onChange={(valor) =>
              atualizarCampo(
                "confirmarSenha",
                valor,
              )
            }

            placeholder="Digite novamente sua senha"

            autoComplete="new-password"

            erro={erros.confirmarSenha}

            disabled={formularioBloqueado}

            mostrarRequisitos={false}

            tema="cliente"
          />

          {/* =============================================
              ACEITE DOS TERMOS
          ============================================= */}

          <div
            className="
              rounded-xl
              border
              border-[#eae6e4]
              bg-[#faf8f9]
              p-4
            "
          >

            <div className="flex items-start gap-3">

              <input
                id="cadastro-termos"

                name="aceitarTermos"

                type="checkbox"

                checked={dados.aceitarTermos}

                onChange={(evento) =>
                  atualizarCampo(
                    "aceitarTermos",
                    evento.target.checked,
                  )
                }

                disabled={formularioBloqueado}

                required

                aria-invalid={
                  Boolean(erros.aceitarTermos)
                }

                aria-describedby={
                  erros.aceitarTermos
                    ? "cadastro-termos-erro"
                    : "cadastro-privacidade"
                }

                className="
                  mt-1
                  h-4
                  w-4
                  shrink-0
                  cursor-pointer
                  rounded
                  accent-[#b91f52]
                  focus-visible:outline-2
                  focus-visible:outline-offset-2
                  focus-visible:outline-[#b91f52]
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              />

              <div className="min-w-0">

                <label
                  htmlFor="cadastro-termos"

                  className="
                    cursor-pointer
                    text-xs
                    leading-6
                    text-[#6f686b]
                    sm:text-sm
                  "
                >
                  Li e aceito os Termos de Uso
                  da Inniger.
                </label>

                <div
                  className="
                    mt-1
                    flex
                    flex-wrap
                    gap-x-3
                    gap-y-1
                    text-xs
                  "
                >

                  <Link
                    to="/termos-de-uso"

                    target="_blank"

                    rel="noopener noreferrer"

                    className="
                      rounded-sm
                      font-semibold
                      text-[#b91f52]
                      hover:text-[#941943]
                      hover:underline
                      focus-visible:outline-2
                      focus-visible:outline-offset-2
                      focus-visible:outline-[#b91f52]
                    "
                  >
                    Termos de Uso
                    <span className="sr-only">
                      {" "}(abre em nova aba)
                    </span>
                  </Link>

                  <Link
                    to="/politica-de-privacidade"

                    target="_blank"

                    rel="noopener noreferrer"

                    className="
                      rounded-sm
                      font-semibold
                      text-[#b91f52]
                      hover:text-[#941943]
                      hover:underline
                      focus-visible:outline-2
                      focus-visible:outline-offset-2
                      focus-visible:outline-[#b91f52]
                    "
                  >
                    Política de Privacidade
                    <span className="sr-only">
                      {" "}(abre em nova aba)
                    </span>
                  </Link>

                </div>

                <p
                  id="cadastro-privacidade"

                  className="
                    mt-2
                    text-xs
                    leading-relaxed
                    text-[#6f686b]
                  "
                >
                  Consulte nossa política para entender
                  como seus dados pessoais são tratados.
                </p>

              </div>

            </div>

            {erros.aceitarTermos && (
              <p
                id="cadastro-termos-erro"

                role="alert"

                className="
                  mt-3
                  flex
                  items-start
                  gap-1.5
                  text-xs
                  leading-relaxed
                  text-red-600
                "
              >
                <CircleAlert
                  aria-hidden="true"

                  size={14}

                  className="mt-0.5 shrink-0"
                />

                {erros.aceitarTermos}
              </p>
            )}

          </div>

          {/* =============================================
              MENSAGENS DE ERRO
          ============================================= */}

          {mensagemErro && (
            <MensagemAuth
              tipo="erro"

              titulo="Não foi possível criar sua conta"

              mensagem={mensagemErro.mensagem}

              requestId={mensagemErro.requestId}

              tema="cliente"
            />
          )}

          {/* =============================================
              INICIALIZAÇÃO
          ============================================= */}

          {inicializando && (
            <MensagemAuth
              tipo="informacao"

              titulo="Preparando cadastro"

              mensagem="Aguarde enquanto verificamos sua sessão."

              tema="cliente"
            />
          )}

          {/* =============================================
              BOTÃO DE CADASTRO
          ============================================= */}

          <BotaoAuth
            type="submit"

            variante="primario"

            tamanho="medio"

            tema="cliente"

            carregando={cadastrando}

            textoCarregando="Criando sua conta..."

            disabled={formularioBloqueado}

            icone={UserPlus}

            posicaoIcone="direita"

            larguraTotal
          >
            Criar minha conta
          </BotaoAuth>

        </form>

        {/* ===============================================
            RETORNAR AO LOGIN
        =============================================== */}

        <div
          className="
            mt-8
            border-t
            border-[#eae6e4]
            pt-6
          "
        >

          <p
            className="
              text-center
              text-sm
              leading-relaxed
              text-[#6f686b]
            "
          >
            Já possui uma conta?

            {" "}

            {formularioBloqueado ? (
              <span
                aria-disabled="true"

                className="
                  font-semibold
                  text-[#b91f52]
                  opacity-50
                "
              >
                Entrar
              </span>
            ) : (
              <Link
                to="/login"

                className="
                  rounded-sm
                  font-semibold
                  text-[#b91f52]
                  outline-none
                  transition-colors
                  duration-200
                  hover:text-[#941943]
                  hover:underline
                  focus-visible:ring-2
                  focus-visible:ring-[#b91f52]
                  focus-visible:ring-offset-2
                  motion-reduce:transition-none
                "
              >
                Entrar
              </Link>
            )}

          </p>

        </div>

      </div>
    </AuthLayoutCliente>
  );
}