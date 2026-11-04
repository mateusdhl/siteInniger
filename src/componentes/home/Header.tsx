
import { useState } from "react";
import {
  FiSearch,
  FiUser,
  FiHeart,
  FiShoppingBag,
  FiMenu,
  FiX,
} from "react-icons/fi";

const links = [
  { label: "Descobrir", href: "#produtos" },
  { label: "Categorias", href: "#categorias" },
  { label: "Bem-estar", href: "#editorial" },
  { label: "Nossa essência", href: "#sobre" },
];

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  const cartItems = 1;

  return (
    <header className="site-header sticky top-0 z-50 w-full border-b border-[#eae6e4] bg-white shadow-sm">

      {/* Linha principal */}
      <div className="mx-auto flex min-h-[88px] w-full max-w-[1440px] items-center justify-between gap-6 px-4 md:px-8 lg:px-12">

        {/* Botão menu mobile */}
        <button
          type="button"
          aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
          className="flex h-10 w-10 shrink-0 items-center justify-center text-[#0a0a0a] transition-colors hover:text-[#ff2a6f] md:hidden"
        >
          {menuOpen ? (
            <FiX size={22} strokeWidth={1.7} />
          ) : (
            <FiMenu size={22} strokeWidth={1.7} />
          )}
        </button>

        {/* Logo */}
        <a
          href="#inicio"
          aria-label="Inniger, página inicial"
          className="flex shrink-0 items-center"
        >
          <img
            src="/inniger-logo.png"
            alt="Inniger"
            className="block h-auto w-50 object-contain sm:w-32 md:w-36 lg:w-40 xl:w-20"
          />
        </a>

        {/* Navegação desktop */}
        <nav
          aria-label="Navegação principal"
          className="hidden flex-1 items-center justify-center gap-8 lg:flex xl:gap-12"
        >
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap text-[12px] font-medium tracking-[0.02em] text-[#484246] transition-colors duration-200 hover:text-[#ff2a6f]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Ações */}
        <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-4">

          <button
            type="button"
            aria-label="Buscar"
            className="flex h-10 w-10 items-center justify-center text-[#0a0a0a] transition-colors hover:text-[#ff2a6f]"
          >
            <FiSearch size={20} strokeWidth={1.7} />
          </button>

          <a
            href="#conta"
            aria-label="Minha conta"
            className="hidden h-10 w-10 items-center justify-center text-[#0a0a0a] transition-colors hover:text-[#ff2a6f] sm:flex"
          >
            <FiUser size={20} strokeWidth={1.7} />
          </a>

          <a
            href="#favoritos"
            aria-label="Favoritos"
            className="hidden h-10 w-10 items-center justify-center text-[#0a0a0a] transition-colors hover:text-[#ff2a6f] sm:flex"
          >
            <FiHeart size={20} strokeWidth={1.7} />
          </a>

          <a
            href="#carrinho"
            aria-label={`Sacola com ${cartItems} itens`}
            className="relative flex h-10 w-10 items-center justify-center text-[#0a0a0a] transition-colors hover:text-[#ff2a6f]"
          >
            <FiShoppingBag size={20} strokeWidth={1.7} />

            <span className="absolute right-0 top-0 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-[#ff2a6f] px-1 text-[9px] font-semibold text-white">
              {cartItems}
            </span>
          </a>
        </div>
      </div>

      {/* Menu mobile */}
      {menuOpen && (
        <nav
          aria-label="Navegação mobile"
          className="absolute left-0 top-full flex w-full flex-col border-t border-[#eae6e4] bg-white px-6 py-4 shadow-lg md:hidden"
        >
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="border-b border-[#eae6e4] py-4 text-sm font-medium text-[#484246] transition-colors hover:text-[#ff2a6f] last:border-b-0"
            >
              {link.label}
            </a>
          ))}
        </nav>
      )}

      {/* Navegação tablet */}
      <nav
        aria-label="Navegação principal"
        className="hidden min-h-[48px] items-center justify-center gap-8 border-t border-[#eae6e4] md:flex lg:hidden"
      >
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className="text-[12px] font-medium text-[#484246] transition-colors hover:text-[#ff2a6f]"
          >
            {link.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
