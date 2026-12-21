import {
  useState,
  useEffect,
  useRef,
} from "react";

import { Link } from "react-router-dom";

import {
  FiSearch,
  FiUser,
  FiHeart,
  FiShoppingBag,
  FiMenu,
  FiX,
  FiLogOut,
  FiChevronRight,
  FiCheckCircle,
  FiAlertCircle,
  FiLoader,
} from "react-icons/fi";

import { useAuth } from "../../hooks/useAuth";

import {
  tratarErroAuth,
} from "../../utils/errosAuth";

/* =========================================================
   LINKS DE NAVEGAÇÃO
========================================================= */

const links = [
  { label: "Descobrir", href: "#produtos" },
  { label: "Categorias", href: "#categorias" },
  { label: "Bem-estar", href: "#editorial" },
  { label: "Nossa essência", href: "#sobre" },
];

/* =========================================================
   COMPONENTE HEADER
========================================================= */

export default function Header() {

  /* =======================================================
     CONTEXTO DE AUTENTICAÇÃO
  ======================================================= */

  const {
    estado,
    cliente,
    inicializando,
    carregando,
    logout,
  } = useAuth();

  /* =======================================================
     ESTADOS LOCAIS
  ======================================================= */

  const [menuOpen, setMenuOpen] = useState(false);

  const [contaOpen, setContaOpen] = useState(false);

  const [saindo, setSaindo] = useState(false);

  const [erroLogout, setErroLogout] = useState("");

  /* =======================================================
     REFERÊNCIAS
  ======================================================= */

  const contaRef = useRef<HTMLDivElement>(null);

  const botaoContaRef = useRef<HTMLButtonElement>(null);

  const saindoRef = useRef(false);

  /* =======================================================
     ESTADO DA CONTA
  ======================================================= */

  const clienteConectado =
    estado.status === "autenticado" &&
    estado.usuario.perfil === "cliente" &&
    estado.usuario.emailVerificado;

  const emailPendente =
    estado.status === "email_pendente" ||
    (
      estado.status === "autenticado" &&
      estado.usuario.perfil === "cliente" &&
      !estado.usuario.emailVerificado
    );

  const sessaoExistente =
    estado.status !== "nao_autenticado" &&
    estado.status !== "inicializando" &&
    estado.status !== "validando";

  const verificandoSessao =
    inicializando ||
    estado.status === "inicializando" ||
    estado.status === "validando";

  const ocupado =
    verificandoSessao ||
    carregando ||
    saindo;

  const nomeCliente =
    cliente?.nome?.trim() || "Minha conta";

  /* =======================================================
     CARRINHO

     Valor temporário do Header original.
     Será integrado futuramente ao carrinho real.
  ======================================================= */

  const cartItems = 1;

  /* =======================================================
     FECHAR MENU AO CLICAR FORA
  ======================================================= */

  useEffect(() => {

    if (!contaOpen) {
      return;
    }

    function handleClickOutside(evento: PointerEvent) {

      if (
        evento.target instanceof Node &&
        contaRef.current &&
        !contaRef.current.contains(evento.target)
      ) {
        setContaOpen(false);
      }
    }

    function handleEscape(evento: KeyboardEvent) {

      if (evento.key === "Escape") {

        setContaOpen(false);

        botaoContaRef.current?.focus();
      }
    }

    document.addEventListener(
      "pointerdown",
      handleClickOutside,
    );

    document.addEventListener(
      "keydown",
      handleEscape,
    );

    return () => {

      document.removeEventListener(
        "pointerdown",
        handleClickOutside,
      );

      document.removeEventListener(
        "keydown",
        handleEscape,
      );
    };

  }, [contaOpen]);

  /* =======================================================
     ABRIR OU FECHAR MENU MOBILE
  ======================================================= */

  function alternarMenuMobile() {

    setContaOpen(false);

    setMenuOpen((anterior) => !anterior);
  }

  /* =======================================================
     ABRIR OU FECHAR MENU DA CONTA
  ======================================================= */

  function alternarMenuConta() {

    if (ocupado) {
      return;
    }

    setMenuOpen(false);

    setErroLogout("");

    setContaOpen((anterior) => !anterior);
  }

  /* =======================================================
     FECHAR MENUS
  ======================================================= */

  function fecharMenus() {

    setMenuOpen(false);

    setContaOpen(false);
  }

  /* =======================================================
     ENCERRAR SESSÃO
  ======================================================= */

  async function handleLogout() {

    if (
      ocupado ||
      saindoRef.current
    ) {
      return;
    }

    saindoRef.current = true;

    setSaindo(true);

    setErroLogout("");

    try {

      const resultado = await logout();

      if (!resultado.sucesso) {

        setErroLogout(resultado.erro.mensagem);

        return;
      }

      fecharMenus();

    } catch (erro: unknown) {

      const erroTratado = tratarErroAuth(
        erro,
        "logout",
      );

      setErroLogout(erroTratado.mensagem);

    } finally {

      saindoRef.current = false;

      setSaindo(false);
    }
  }

  /* =======================================================
     HEADER
  ======================================================= */

  return (
    <header
      className="
        site-header
        sticky
        top-0
        z-50
        w-full
        border-b
        border-[#eae6e4]
        bg-white
        shadow-sm
      "
    >

      {/* ===============================================
          LINHA PRINCIPAL
      =============================================== */}

      <div
        className="
          mx-auto
          flex
          min-h-[88px]
          w-full
          max-w-[1440px]
          items-center
          justify-between
          gap-2
          px-4
          sm:gap-6
          md:px-8
          lg:px-12
        "
      >

        {/* =============================================
            BOTÃO MENU MOBILE
        ============================================= */}

        <button
          type="button"

          aria-label={
            menuOpen
              ? "Fechar menu"
              : "Abrir menu"
          }

          aria-expanded={menuOpen}

          aria-controls="inniger-menu-mobile"

          onClick={alternarMenuMobile}

          className="
            flex
            h-10
            w-10
            shrink-0
            items-center
            justify-center
            text-[#0a0a0a]
            transition-colors
            hover:text-[#ff2a6f]
            md:hidden
          "
        >

          {menuOpen ? (
            <FiX
              size={22}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          ) : (
            <FiMenu
              size={22}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          )}

        </button>

        {/* =============================================
            LOGOTIPO
        ============================================= */}

        <Link
          to="/"

          aria-label="Inniger, página inicial"

          onClick={fecharMenus}

          className="
            flex
            min-w-0
            items-center
          "
        >

          <img
            src="/inniger-logo.png"

            alt="Inniger"

            className="
              block
              h-auto
              w-50
              max-w-full
              object-contain
              sm:w-32
              md:w-36
              lg:w-36
              xl:w-36
            "
          />

        </Link>

        {/* =============================================
            NAVEGAÇÃO DESKTOP
        ============================================= */}

        <nav
          aria-label="Navegação principal"

          className="
            hidden
            flex-1
            items-center
            justify-center
            gap-8
            lg:flex
            xl:gap-12
          "
        >

          {links.map((link) => (

            <a
              key={link.href}

              href={link.href}

              className="
                whitespace-nowrap
                text-[12px]
                font-medium
                tracking-[0.02em]
                text-[#484246]
                transition-colors
                duration-200
                hover:text-[#ff2a6f]
              "
            >
              {link.label}
            </a>

          ))}

        </nav>

        {/* =============================================
            AÇÕES DO HEADER
        ============================================= */}

        <div
          className="
            flex
            shrink-0
            items-center
            justify-end
            gap-1
            sm:gap-4
          "
        >

          {/* ===========================================
              BUSCAR
          =========================================== */}

          <button
            type="button"

            aria-label="Buscar"

            className="
              flex
              h-10
              w-10
              items-center
              justify-center
              text-[#0a0a0a]
              transition-colors
              hover:text-[#ff2a6f]
            "
          >

            <FiSearch
              size={20}
              strokeWidth={1.7}
              aria-hidden="true"
            />

          </button>

          {/* ===========================================
              CONTA DO USUÁRIO
          =========================================== */}

          <div
            ref={contaRef}

            className="relative"
          >

            {/* VERIFICANDO AUTENTICAÇÃO */}

            {verificandoSessao ? (

              <div
                role="status"

                aria-label="Verificando sessão"

                className="
                  flex
                  h-10
                  w-10
                  items-center
                  justify-center
                  text-[#9b9095]
                "
              >

                <FiLoader
                  size={19}

                  aria-hidden="true"

                  className="
                    animate-spin
                    motion-reduce:animate-none
                  "
                />

              </div>

            ) : !sessaoExistente ? (

              /* USUÁRIO DESCONECTADO */

              <Link
                to="/login"

                aria-label="Entrar na minha conta"

                title="Entrar na minha conta"

                onClick={fecharMenus}

                className="
                  flex
                  h-10
                  w-10
                  items-center
                  justify-center
                  text-[#0a0a0a]
                  transition-colors
                  hover:text-[#ff2a6f]
                  focus-visible:outline-2
                  focus-visible:outline-[#ff2a6f]
                "
              >

                <FiUser
                  size={20}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />

              </Link>

            ) : (

              /* USUÁRIO COM SESSÃO EXISTENTE */

              <button
                ref={botaoContaRef}

                type="button"

                aria-label={
                  contaOpen
                    ? "Fechar opções da conta"
                    : "Abrir opções da conta"
                }

                aria-expanded={contaOpen}

                aria-controls="inniger-menu-conta"

                disabled={ocupado}

                onClick={alternarMenuConta}

                className={`
                  relative
                  flex
                  h-10
                  w-10
                  items-center
                  justify-center
                  transition-colors
                  hover:text-[#ff2a6f]
                  focus-visible:outline-2
                  focus-visible:outline-[#ff2a6f]
                  disabled:cursor-wait
                  disabled:opacity-60

                  ${
                    clienteConectado
                      ? "text-[#ff2a6f]"
                      : "text-[#0a0a0a]"
                  }
                `}
              >

                <FiUser
                  size={20}
                  strokeWidth={1.7}
                  aria-hidden="true"
                />

                {clienteConectado && (

                  <span
                    aria-hidden="true"

                    className="
                      absolute
                      right-1.5
                      top-1.5
                      h-2
                      w-2
                      rounded-full
                      border
                      border-white
                      bg-emerald-500
                    "
                  />

                )}

              </button>

            )}

            {/* =========================================
                MENU DA CONTA
            ========================================= */}

            {contaOpen && sessaoExistente && (

              <div
                id="inniger-menu-conta"

                className="
                  absolute
                  right-0
                  top-full
                  z-50
                  mt-4
                  w-64
                  max-w-[calc(100vw-2rem)]
                  overflow-hidden
                  rounded-xl
                  border
                  border-[#eae6e4]
                  bg-white
                  shadow-xl
                  sm:w-72
                "
              >

                {/* IDENTIFICAÇÃO DO CLIENTE */}

                <div
                  className="
                    border-b
                    border-[#eae6e4]
                    px-5
                    py-5
                  "
                >

                  <p
                    className="
                      mb-1
                      text-xs
                      text-[#6f686b]
                    "
                  >
                    {clienteConectado
                      ? "Bem-vindo(a)"
                      : "Sua sessão"}
                  </p>

                  <p
                    className="
                      truncate
                      text-base
                      font-semibold
                      text-[#1a1719]
                    "
                  >
                    {nomeCliente}
                  </p>

                  {/* E-MAIL VERIFICADO */}

                  {clienteConectado && (

                    <div
                      className="
                        mt-2
                        flex
                        items-center
                        gap-1.5
                        text-xs
                        text-emerald-600
                      "
                    >

                      <FiCheckCircle
                        size={13}
                        aria-hidden="true"
                      />

                      E-mail verificado

                    </div>

                  )}

                  {/* E-MAIL PENDENTE */}

                  {emailPendente && (

                    <div
                      className="
                        mt-2
                        flex
                        items-center
                        gap-1.5
                        text-xs
                        text-amber-700
                      "
                    >

                      <FiAlertCircle
                        size={13}
                        aria-hidden="true"
                      />

                      E-mail não verificado

                    </div>

                  )}

                </div>

                {/* OPÇÕES DA CONTA */}

                <div className="p-2">

                  {/* MINHA CONTA */}

                  {clienteConectado && (

                    <Link
                      to="/minha-conta"

                      onClick={fecharMenus}

                      className="
                        flex
                        min-h-12
                        items-center
                        gap-3
                        rounded-lg
                        px-3
                        py-3
                        text-sm
                        font-medium
                        text-[#484246]
                        transition-colors
                        hover:bg-[#fff1f5]
                        hover:text-[#b91f52]
                      "
                    >

                      <FiUser
                        size={18}
                        aria-hidden="true"
                      />

                      <span className="flex-1">
                        Minha conta
                      </span>

                      <FiChevronRight
                        size={16}
                        aria-hidden="true"
                      />

                    </Link>

                  )}

                  {/* VERIFICAR E-MAIL */}

                  {emailPendente && (

                    <Link
                      to="/verificar-email"

                      onClick={fecharMenus}

                      className="
                        flex
                        min-h-12
                        items-center
                        gap-3
                        rounded-lg
                        px-3
                        py-3
                        text-sm
                        font-medium
                        text-[#484246]
                        transition-colors
                        hover:bg-[#fff1f5]
                        hover:text-[#b91f52]
                      "
                    >

                      <FiAlertCircle
                        size={18}
                        aria-hidden="true"
                      />

                      <span className="flex-1">
                        Verificar meu e-mail
                      </span>

                      <FiChevronRight
                        size={16}
                        aria-hidden="true"
                      />

                    </Link>

                  )}

                  {/* ERRO AO ENCERRAR SESSÃO */}

                  {erroLogout && (

                    <div
                      role="alert"

                      className="
                        mx-2
                        my-2
                        rounded-lg
                        border
                        border-red-200
                        bg-red-50
                        p-3
                        text-xs
                        leading-5
                        text-red-700
                      "
                    >
                      {erroLogout}
                    </div>

                  )}

                  {/* ENCERRAR SESSÃO */}

                  <button
                    type="button"

                    disabled={ocupado}

                    onClick={handleLogout}

                    className="
                      flex
                      min-h-12
                      w-full
                      items-center
                      gap-3
                      rounded-lg
                      px-3
                      py-3
                      text-left
                      text-sm
                      font-medium
                      text-[#b91f52]
                      transition-colors
                      hover:bg-[#fff1f5]
                      disabled:cursor-not-allowed
                      disabled:opacity-60
                    "
                  >

                    {saindo ? (

                      <FiLoader
                        size={18}

                        aria-hidden="true"

                        className="
                          animate-spin
                          motion-reduce:animate-none
                        "
                      />

                    ) : (

                      <FiLogOut
                        size={18}
                        aria-hidden="true"
                      />

                    )}

                    {saindo
                      ? "Encerrando sessão..."
                      : "Sair da minha conta"}

                  </button>

                </div>

              </div>

            )}

          </div>

          {/* ===========================================
              FAVORITOS
          =========================================== */}

          <a
            href="#favoritos"

            aria-label="Favoritos"

            className="
              hidden
              h-10
              w-10
              items-center
              justify-center
              text-[#0a0a0a]
              transition-colors
              hover:text-[#ff2a6f]
              sm:flex
            "
          >

            <FiHeart
              size={20}
              strokeWidth={1.7}
              aria-hidden="true"
            />

          </a>

          {/* ===========================================
              CARRINHO
          =========================================== */}

          <a
            href="#carrinho"

            aria-label={`Sacola com ${cartItems} itens`}

            className="
              relative
              flex
              h-10
              w-10
              items-center
              justify-center
              text-[#0a0a0a]
              transition-colors
              hover:text-[#ff2a6f]
            "
          >

            <FiShoppingBag
              size={20}
              strokeWidth={1.7}
              aria-hidden="true"
            />

            {cartItems > 0 && (

              <span
                className="
                  absolute
                  right-0
                  top-0
                  flex
                  h-[15px]
                  min-w-[15px]
                  items-center
                  justify-center
                  rounded-full
                  bg-[#ff2a6f]
                  px-1
                  text-[9px]
                  font-semibold
                  text-white
                "
              >
                {cartItems}
              </span>

            )}

          </a>

        </div>

      </div>

      {/* ===============================================
          MENU MOBILE
      =============================================== */}

      {menuOpen && (

        <nav
          id="inniger-menu-mobile"

          aria-label="Navegação mobile"

          className="
            absolute
            left-0
            top-full
            flex
            w-full
            flex-col
            border-t
            border-[#eae6e4]
            bg-white
            px-6
            py-4
            shadow-lg
            md:hidden
          "
        >

          {links.map((link) => (

            <a
              key={link.href}

              href={link.href}

              onClick={fecharMenus}

              className="
                border-b
                border-[#eae6e4]
                py-4
                text-sm
                font-medium
                text-[#484246]
                transition-colors
                hover:text-[#ff2a6f]
              "
            >
              {link.label}
            </a>

          ))}

          {/* CONTA NO MENU MOBILE */}

          {(
            clienteConectado ||
            emailPendente ||
            estado.status === "nao_autenticado"
          ) && (

            <Link
              to={
                clienteConectado
                  ? "/minha-conta"
                  : emailPendente
                    ? "/verificar-email"
                    : "/login"
              }

              onClick={fecharMenus}

              className="
                flex
                items-center
                gap-3
                py-4
                text-sm
                font-medium
                text-[#484246]
                transition-colors
                hover:text-[#ff2a6f]
              "
            >

              <FiUser
                size={18}
                aria-hidden="true"
              />

              {clienteConectado
                ? "Minha conta"
                : emailPendente
                  ? "Verificar meu e-mail"
                  : "Entrar na minha conta"}

            </Link>

          )}

        </nav>

      )}

      {/* ===============================================
          NAVEGAÇÃO TABLET
      =============================================== */}

      <nav
        aria-label="Navegação principal"

        className="
          hidden
          min-h-[48px]
          items-center
          justify-center
          gap-8
          border-t
          border-[#eae6e4]
          md:flex
          lg:hidden
        "
      >

        {links.map((link) => (

          <a
            key={link.href}

            href={link.href}

            className="
              text-[12px]
              font-medium
              text-[#484246]
              transition-colors
              hover:text-[#ff2a6f]
            "
          >
            {link.label}
          </a>

        ))}

      </nav>

    </header>
  );
}