/* =========================================================
   PROPRIEDADES DO COMPONENTE
========================================================= */

interface PaginaEmDesenvolvimentoProps {
  titulo: string;
}

/* =========================================================
   PÁGINA TEMPORÁRIA

   Utilizada exclusivamente durante o desenvolvimento
   das funcionalidades administrativas.

   Este componente não executa operações administrativas
   nem realiza verificações de autorização.

   A proteção de acesso é responsabilidade das rotas
   protegidas e do backend.
========================================================= */

export default function PaginaEmDesenvolvimento({
  titulo,
}: PaginaEmDesenvolvimentoProps) {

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

      <section
        className="
          w-full
          max-w-lg
          rounded-2xl
          border
          border-[#55434b]
          bg-[#201a1d]
          p-8
          text-center
        "
      >

        <img
          src="/inniger-logo.png"

          alt="Inniger"

          className="
            mx-auto
            mb-8
            h-auto
            w-40
            object-contain
          "
        />

        <h1
          className="
            mb-4
            text-2xl
            font-semibold
          "
        >
          {titulo}
        </h1>

        <p
          className="
            mb-6
            text-sm
            leading-7
            text-[#b4a4ac]
          "
        >
          Esta funcionalidade está em desenvolvimento.
          Nenhuma operação administrativa será
          executada nesta página.
        </p>

        <span
          className="
            inline-flex
            rounded-lg
            border
            border-[#ff2970]/20
            bg-[#ff2970]/10
            px-4
            py-2
            text-xs
            font-medium
            text-[#ff2970]
          "
        >
          Implementação pendente
        </span>

      </section>

    </main>
  );
}