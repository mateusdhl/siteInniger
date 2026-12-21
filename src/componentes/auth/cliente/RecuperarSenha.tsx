import {
  useState,
  useRef,
  type FormEvent,
} from "react";

import { Link } from "react-router-dom";

import {
  ArrowLeft,
  ArrowRight,
  LockKeyhole,
  MailCheck,
} from "lucide-react";

import AuthLayoutCliente from "./AuthLayoutCliente";

import CampoEmail from "../compartilhados/CampoEmail";
import MensagemAuth from "../compartilhados/MensagemAuth";
import BotaoAuth from "../compartilhados/BotaoAuth";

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
   INNIGER - RECUPERAÇÃO DE SENHA DO CLIENTE
========================================================= */

export default function RecuperarSenha() {
  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    recuperarSenha,
    carregando,
    inicializando,
    operacaoEmAndamento,
  } = useAuth();

  /* =======================================================
     ESTADOS DO FORMULÁRIO
  ======================================================= */

  const [dados, setDados] =
    useState<DadosRecuperacaoSenha>({
      email: "",
    });

  const [erros, setErros] =
    useState<ErrosFormulario<DadosRecuperacaoSenha>>({});

  const [erroGeral, setErroGeral] =
    useState<ErroAutenticacao | null>(null);

  const [enviando, setEnviando] =
    useState(false);

  const [solicitacaoConcluida, setSolicitacaoConcluida] =
    useState(false);

  /* =======================================================
     CONTROLE DE CONCORRÊNCIA
  ======================================================= */

  const enviandoRef = useRef(false);

  const formularioBloqueado =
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

  async function handleRecuperacao(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();

    if (
      formularioBloqueado ||
      enviandoRef.current ||
      solicitacaoConcluida
    ) {
      return;
    }

    setErros({});
    setErroGeral(null);

    /* VALIDAR DADOS */

    const validacao =
      validarRecuperacaoSenha(dados);

    if (!validacao.valido) {
      setErros(validacao.erros);
      return;
    }

    /* BLOQUEAR ENVIOS SIMULTÂNEOS */

    enviandoRef.current = true;

    setEnviando(true);

    try {
      /* RECUPERAÇÃO CENTRALIZADA */

      const resultado =
        await recuperarSenha(
          validacao.dados,
        );

      /* TRATAR FALHA */

      if (!resultado.sucesso) {
        setErroGeral(resultado.erro);
        return;
      }

      /* LIMPAR DADOS DO FORMULÁRIO */

      setDados({
        email: "",
      });

      /* APRESENTAR CONFIRMAÇÃO GENÉRICA */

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
     RENDERIZAÇÃO
  ======================================================= */

  return (
    <AuthLayoutCliente
      title="Seu acesso, sua segurança."

      subtitle="Recupere o acesso à sua conta com tranquilidade e continue sua experiência com a Inniger."
    >
      <div className="w-full">

        {solicitacaoConcluida ? (

          /* ===============================================
             SOLICITAÇÃO CONCLUÍDA
          =============================================== */

          <div className="w-full">

            {/* ÍCONE */}

            <div
              className="
                mb-6
                flex
                h-16
                w-16
                items-center
                justify-center
                rounded-2xl
                bg-[#fff0f4]
                text-[#b91f52]
              "
            >
              <MailCheck
                size={30}
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </div>

            {/* CABEÇALHO */}

            <div className="mb-6">

              <h1
                className="
                  mb-3
                  text-3xl
                  font-semibold
                  tracking-tight
                  text-[#1a1719]
                  sm:text-[32px]
                "
              >
                Verifique seu e-mail
              </h1>

              <p
                className="
                  text-sm
                  leading-7
                  text-[#6f686b]
                "
              >
                Sua solicitação de recuperação
                foi processada.
              </p>

            </div>

            {/* MENSAGEM GENÉRICA */}

            <MensagemAuth
              tipo="sucesso"

              titulo="Solicitação concluída"

              mensagem={MENSAGEM_RECUPERACAO_SENHA}

              tema="cliente"
            />

            {/* ORIENTAÇÕES */}

            <div
              className="
                mt-6
                rounded-xl
                border
                border-[#eae6e4]
                bg-[#faf8f9]
                p-5
              "
            >

              <h2
                className="
                  mb-3
                  text-sm
                  font-semibold
                  text-[#1a1719]
                "
              >
                Próximos passos
              </h2>

              <ol
                className="
                  list-decimal
                  space-y-3
                  pl-4
                  text-sm
                  leading-6
                  text-[#6f686b]
                "
              >
                <li>
                  Verifique sua caixa de entrada.
                </li>

                <li>
                  Confira também a pasta de spam
                  ou lixo eletrônico.
                </li>

                <li>
                  Caso receba o e-mail, siga o link
                  para redefinir sua senha.
                </li>

                <li>
                  Retorne ao login utilizando
                  sua nova senha.
                </li>
              </ol>

            </div>

            {/* RETORNAR AO LOGIN */}

            <Link
              to="/login"

              replace

              className="
                mt-6
                flex
                min-h-[52px]
                w-full
                items-center
                justify-center
                gap-3
                rounded-xl
                bg-[#b91f52]
                px-6
                text-sm
                font-semibold
                text-white
                transition-colors
                duration-200
                hover:bg-[#941943]
                focus-visible:outline-2
                focus-visible:outline-offset-4
                focus-visible:outline-[#b91f52]
                motion-reduce:transition-none
              "
            >
              <ArrowLeft
                size={18}
                aria-hidden="true"
              />

              Voltar para o login
            </Link>

            {/* ORIENTAÇÃO COMPLEMENTAR */}

            <p
              className="
                mt-5
                text-center
                text-xs
                leading-6
                text-[#6f686b]
              "
            >
              Não recebeu as instruções?
              Aguarde alguns minutos e confira
              se informou o endereço corretamente.
            </p>

          </div>

        ) : (

          /* ===============================================
             FORMULÁRIO DE RECUPERAÇÃO
          =============================================== */

          <div className="w-full">

            {/* ÍCONE */}

            <div
              className="
                mb-6
                flex
                h-14
                w-14
                items-center
                justify-center
                rounded-2xl
                bg-[#fff0f4]
                text-[#b91f52]
              "
            >
              <LockKeyhole
                size={26}
                strokeWidth={1.7}
                aria-hidden="true"
              />
            </div>

            {/* CABEÇALHO */}

            <div className="mb-8">

              <h1
                className="
                  mb-3
                  text-3xl
                  font-semibold
                  tracking-tight
                  text-[#1a1719]
                  sm:text-[32px]
                "
              >
                Esqueceu sua senha?
              </h1>

              <p
                className="
                  text-sm
                  leading-6
                  text-[#6f686b]
                "
              >
                Informe o endereço de e-mail
                da sua conta para receber as
                instruções de redefinição de senha.
              </p>

            </div>

            {/* FORMULÁRIO */}

            <form
              onSubmit={handleRecuperacao}

              noValidate

              aria-busy={formularioBloqueado}

              className="space-y-5"
            >

              {/* CAMPO DE E-MAIL */}

              <CampoEmail
                id="recuperacao-email"

                name="email"

                label="E-mail"

                value={dados.email}

                onChange={atualizarEmail}

                placeholder="seuemail@exemplo.com"

                autoComplete="email"

                erro={erros.email}

                disabled={formularioBloqueado}

                tema="cliente"
              />

              {/* MENSAGEM DE ERRO */}

              {erroGeral && (
                <MensagemAuth
                  tipo="erro"

                  titulo="Não foi possível continuar"

                  mensagem={erroGeral.mensagem}

                  requestId={erroGeral.requestId}

                  tema="cliente"
                />
              )}

              {/* INICIALIZAÇÃO */}

              {inicializando && (
                <MensagemAuth
                  tipo="informacao"

                  titulo="Preparando acesso"

                  mensagem="Aguarde enquanto inicializamos a autenticação."

                  tema="cliente"
                />
              )}

              {/* BOTÃO DE ENVIO */}

              <BotaoAuth
                type="submit"

                variante="primario"

                tamanho="medio"

                tema="cliente"

                carregando={recuperando}

                textoCarregando="Processando solicitação..."

                disabled={formularioBloqueado}

                icone={ArrowRight}

                posicaoIcone="direita"

                larguraTotal
              >
                Enviar instruções
              </BotaoAuth>

            </form>

            {/* RETORNAR AO LOGIN */}

            <div
              className="
                mt-8
                border-t
                border-[#eae6e4]
                pt-6
              "
            >

              {formularioBloqueado ? (

                <span
                  aria-disabled="true"

                  className="
                    flex
                    items-center
                    justify-center
                    gap-2
                    text-sm
                    font-medium
                    text-[#b91f52]
                    opacity-50
                  "
                >
                  <ArrowLeft
                    size={17}
                    aria-hidden="true"
                  />

                  Voltar para o login
                </span>

              ) : (

                <Link
                  to="/login"

                  className="
                    flex
                    items-center
                    justify-center
                    gap-2
                    rounded-sm
                    text-sm
                    font-medium
                    text-[#b91f52]
                    transition-colors
                    duration-200
                    hover:text-[#941943]
                    hover:underline
                    focus-visible:outline-2
                    focus-visible:outline-offset-4
                    focus-visible:outline-[#b91f52]
                    motion-reduce:transition-none
                  "
                >
                  <ArrowLeft
                    size={17}
                    aria-hidden="true"
                  />

                  Voltar para o login
                </Link>

              )}

            </div>

          </div>

        )}

      </div>
    </AuthLayoutCliente>
  );
}