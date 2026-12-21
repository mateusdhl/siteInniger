import {
  useState,
  useRef,
  type FormEvent,
} from "react";

import {
  Link,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";

import { ArrowRight } from "lucide-react";

import AuthLayoutCliente from "./AuthLayoutCliente";

import CampoEmail from "../compartilhados/CampoEmail";
import CampoSenha from "../compartilhados/CampoSenha";
import MensagemAuth from "../compartilhados/MensagemAuth";
import BotaoAuth from "../compartilhados/BotaoAuth";

import { useAuth } from "../../../hooks/useAuth";

import {
  validarLoginCliente,
} from "../../../utils/validacaoAuth";

import {
  tratarErroAuth,
} from "../../../utils/errosAuth";

import type {
  DadosLoginCliente,
  ErrosFormulario,
  ErroAutenticacao,
} from "../../../types/autenticacao";

/* =========================================================
   INNIGER - LOGIN DO CLIENTE
========================================================= */

export default function LoginCliente() {
  /* =======================================================
     NAVEGAÇÃO
  ======================================================= */

  const navigate = useNavigate();

  /* Destino após o login (somente caminhos internos). */
  const localizacao = useLocation() as { state?: { voltar?: unknown } };
  const voltar = localizacao.state?.voltar;
  const destino = typeof voltar === "string" && voltar.startsWith("/") && !voltar.startsWith("//") ? voltar : "/minha-conta";

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    loginCliente,
    carregando,
    inicializando,
    operacaoEmAndamento,
  } = useAuth();

  /* =======================================================
     ESTADOS DO FORMULÁRIO
  ======================================================= */

  const [dados, setDados] =
    useState<DadosLoginCliente>({
      email: "",
      senha: "",
      lembrarSessao: false,
    });

  const [erros, setErros] =
    useState<ErrosFormulario<DadosLoginCliente>>({});

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  const [enviando, setEnviando] =
    useState(false);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA LOCAL
  ======================================================= */

  const enviandoRef = useRef(false);

  const formularioBloqueado =
    inicializando ||
    carregando ||
    enviando;

  const autenticando =
    enviando ||
    operacaoEmAndamento === "login_cliente";

  /* =======================================================
     ATUALIZAR CAMPOS
  ======================================================= */

  function atualizarCampo<
    K extends keyof DadosLoginCliente,
  >(
    campo: K,
    valor: DadosLoginCliente[K],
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

      return novosErros;
    });

    setErroGeral(null);
  }

  /* =======================================================
     VALIDAR FORMULÁRIO E REALIZAR LOGIN
  ======================================================= */

  async function handleLogin(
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

    /* VALIDAÇÃO LOCAL */

    const validacao =
      validarLoginCliente(dados);

    if (!validacao.valido) {
      setErros(validacao.erros);
      return;
    }

    /* BLOQUEAR ENVIOS SIMULTÂNEOS */

    enviandoRef.current = true;
    setEnviando(true);

    try {
      /* AUTENTICAÇÃO CENTRALIZADA */

      const resultado =
        await loginCliente(
          validacao.dados,
        );

      /* FALHA NA AUTENTICAÇÃO */

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      /* LIMPAR A SENHA DO FORMULÁRIO */

      setDados((estadoAnterior) => ({
        ...estadoAnterior,
        senha: "",
      }));

      /* VERIFICAÇÃO DE E-MAIL */

      if (!resultado.dados.emailVerificado) {
        navigate("/verificar-email", {
          replace: true,
        });

        return;
      }

      /* LOGIN CONCLUÍDO */

      navigate(destino, {
        replace: true,
      });
    } catch (erro: unknown) {
      setErroGeral(
        tratarErroAuth(
          erro,
          "login_cliente",
        ),
      );
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  /* =======================================================
     SESSÃO JÁ AUTENTICADA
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
          to={destino}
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
      title="Sua intimidade, seu espaço."
      subtitle="Entre na sua conta e continue sua experiência de bem-estar e liberdade."
    >
      <div className="w-full">

        {/* ===============================================
            CABEÇALHO DO FORMULÁRIO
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
            Bem-vindo de volta
          </h1>

          <p
            className="
              text-sm
              leading-6
              text-[#6f686b]
            "
          >
            Informe seus dados para acessar
            sua conta.
          </p>

        </div>

        {/* ===============================================
            FORMULÁRIO
        =============================================== */}

        <form
          onSubmit={handleLogin}

          noValidate

          aria-busy={formularioBloqueado}

          className="space-y-5"
        >

          {/* E-MAIL */}

          <CampoEmail
            id="login-email"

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

          {/* SENHA */}

          <CampoSenha
            id="login-senha"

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

            disabled={formularioBloqueado}

            mostrarRequisitos={false}

            tema="cliente"
          />

          {/* =============================================
              OPÇÕES DE ACESSO
          ============================================= */}

          <div
            className="
              flex
              flex-wrap
              items-center
              justify-between
              gap-x-4
              gap-y-3
            "
          >

            {/* MANTER SESSÃO */}

            <label
              htmlFor="lembrar-sessao"

              className="
                inline-flex
                cursor-pointer
                items-center
                gap-2
                text-xs
                font-medium
                leading-relaxed
                text-[#6f686b]
                sm:text-sm
              "
            >
              <input
                id="lembrar-sessao"

                name="lembrarSessao"

                type="checkbox"

                checked={dados.lembrarSessao}

                onChange={(evento) =>
                  atualizarCampo(
                    "lembrarSessao",
                    evento.target.checked,
                  )
                }

                disabled={formularioBloqueado}

                className="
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

              <span>
                Manter minha sessão
              </span>
            </label>

            {/* RECUPERAR SENHA */}

            {formularioBloqueado ? (
              <span
                aria-disabled="true"
                className="
                  text-xs
                  font-medium
                  text-[#b91f52]
                  opacity-50
                  sm:text-sm
                "
              >
                Esqueceu a senha?
              </span>
            ) : (
              <Link
                to="/recuperar-senha"

                className="
                  rounded-sm
                  text-xs
                  font-medium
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
                  sm:text-sm
                "
              >
                Esqueceu a senha?
              </Link>
            )}

          </div>

          {/* =============================================
              MENSAGENS DE ERRO
          ============================================= */}

          {mensagemErro && (
            <MensagemAuth
              tipo="erro"

              titulo="Não foi possível entrar"

              mensagem={mensagemErro.mensagem}

              requestId={mensagemErro.requestId}

              tema="cliente"
            />
          )}

          {/* =============================================
              INICIALIZAÇÃO DA AUTENTICAÇÃO
          ============================================= */}

          {inicializando && (
            <MensagemAuth
              tipo="informacao"

              titulo="Preparando acesso"

              mensagem="Aguarde enquanto verificamos sua sessão."

              tema="cliente"
            />
          )}

          {/* =============================================
              BOTÃO DE LOGIN
          ============================================= */}

          <BotaoAuth
            type="submit"

            variante="primario"

            tamanho="medio"

            tema="cliente"

            carregando={autenticando}

            textoCarregando="Verificando acesso..."

            disabled={formularioBloqueado}

            icone={ArrowRight}

            posicaoIcone="direita"

            larguraTotal
          >
            Entrar na minha conta
          </BotaoAuth>

        </form>

        {/* ===============================================
            CADASTRO DE CLIENTE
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
            Ainda não tem uma conta?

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
                Criar conta
              </span>
            ) : (
              <Link
                to="/cadastro"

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
                Criar conta
              </Link>
            )}

          </p>
        </div>

      </div>
    </AuthLayoutCliente>
  );
}