
import {
  PERMISSOES,
  type Permissao,
  type CargoAdministrativo,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - CONFIGURAÇÃO CENTRAL DE PERMISSÕES
========================================================= */

/* =========================================================
   TODAS AS PERMISSÕES
========================================================= */

export const TODAS_PERMISSOES: readonly Permissao[] =
  Object.freeze(
    Object.values(PERMISSOES),
  );

/* =========================================================
   CARGOS ADMINISTRATIVOS
========================================================= */

export const CARGOS_ADMINISTRATIVOS:
  readonly CargoAdministrativo[] = Object.freeze([
    "super_admin",
    "administrador",
    "gerente",
    "operador",
    "financeiro",
    "auditor",
    "suporte",
  ]);

/* =========================================================
   PERMISSÕES EXCLUSIVAS DO PROPRIETÁRIO

   Estas permissões não podem ser delegadas
   a outros cargos administrativos.
========================================================= */

export const PERMISSOES_EXCLUSIVAS_PROPRIETARIO:
  readonly Permissao[] = Object.freeze([
    PERMISSOES.ADMINISTRADORES_CRIAR,

    PERMISSOES.ADMINISTRADORES_EDITAR,

    PERMISSOES.ADMINISTRADORES_BLOQUEAR,

    PERMISSOES.ADMINISTRADORES_PERMISSOES,

    PERMISSOES.FORNECEDORES_CONFIGURAR_INTEGRACAO,

    PERMISSOES.PRODUTOS_EXCLUIR,

    PERMISSOES.SEGURANCA_GERENCIAR,

    PERMISSOES.CONFIGURACOES_EDITAR,
  ]);

/* =========================================================
   PERMISSÕES POR CARGO

   Representam o limite máximo de permissões
   que cada cargo poderá receber.

   As permissões efetivamente concedidas devem
   ser recuperadas do registro administrativo.
========================================================= */

export const PERMISSOES_POR_CARGO: Readonly<
  Record<CargoAdministrativo, readonly Permissao[]>
> = Object.freeze({

  /* =======================================================
     SUPER ADMIN - PROPRIETÁRIO
  ======================================================= */

  super_admin: TODAS_PERMISSOES,

  /* =======================================================
     ADMINISTRADOR - todas as permissões, exceto as
     exclusivas do proprietário.
  ======================================================= */

  administrador: Object.freeze(
    Object.values(PERMISSOES).filter(
      (permissao) =>
        !PERMISSOES_EXCLUSIVAS_PROPRIETARIO.includes(permissao),
    ),
  ),

  /* =======================================================
     GERENTE
  ======================================================= */

  gerente: Object.freeze([

    // Dashboard
    PERMISSOES.DASHBOARD_VISUALIZAR,

    // Produtos
    PERMISSOES.PRODUTOS_VISUALIZAR,
    PERMISSOES.PRODUTOS_CRIAR,
    PERMISSOES.PRODUTOS_EDITAR,
    PERMISSOES.PRODUTOS_IMPORTAR,
    PERMISSOES.PRODUTOS_REVISAR,
    PERMISSOES.PRODUTOS_PUBLICAR,
    PERMISSOES.PRODUTOS_DESPUBLICAR,
    PERMISSOES.PRODUTOS_ARQUIVAR,
    PERMISSOES.PRODUTOS_RESTAURAR,

    // Categorias
    PERMISSOES.CATEGORIAS_VISUALIZAR,
    PERMISSOES.CATEGORIAS_GERENCIAR,

    // Fornecedores
    PERMISSOES.FORNECEDORES_VISUALIZAR,
    PERMISSOES.FORNECEDORES_CRIAR,
    PERMISSOES.FORNECEDORES_EDITAR,
    PERMISSOES.FORNECEDORES_GERENCIAR,
    PERMISSOES.FORNECEDORES_VINCULAR,
    PERMISSOES.FORNECEDORES_SINCRONIZAR,

    // Importações
    PERMISSOES.IMPORTACOES_VISUALIZAR,

    // Precificação
    PERMISSOES.PRECIFICACAO_VISUALIZAR,
    PERMISSOES.PRECIFICACAO_EDITAR,

    // Estoque
    PERMISSOES.ESTOQUE_VISUALIZAR,
    PERMISSOES.ESTOQUE_AJUSTAR,
    PERMISSOES.ESTOQUE_MOVIMENTACOES,

    // Mídias
    PERMISSOES.MIDIAS_VISUALIZAR,
    PERMISSOES.MIDIAS_ENVIAR,
    PERMISSOES.MIDIAS_EDITAR,
    PERMISSOES.MIDIAS_EXCLUIR,

    // Clientes
    PERMISSOES.CLIENTES_VISUALIZAR,
    PERMISSOES.CLIENTES_GERENCIAR,

    // Pedidos
    PERMISSOES.PEDIDOS_VISUALIZAR,
    PERMISSOES.PEDIDOS_GERENCIAR,
    PERMISSOES.PEDIDOS_CANCELAR,

    // Indicadores
    PERMISSOES.INDICADORES_VISUALIZAR,
    PERMISSOES.MARKETING_VISUALIZAR,
    PERMISSOES.MARKETING_GERENCIAR,
    PERMISSOES.ATENDIMENTO_VISUALIZAR,
    PERMISSOES.ATENDIMENTO_RESPONDER,
    PERMISSOES.FINANCEIRO_VISUALIZAR,
    PERMISSOES.AVALIACOES_MODERAR,
    PERMISSOES.PAGAMENTOS_VISUALIZAR,
    PERMISSOES.CONFIGURACOES_VISUALIZAR,
  ]),

  /* =======================================================
     OPERADOR
  ======================================================= */

  operador: Object.freeze([

    // Dashboard
    PERMISSOES.DASHBOARD_VISUALIZAR,

    // Produtos
    PERMISSOES.PRODUTOS_VISUALIZAR,
    PERMISSOES.PRODUTOS_CRIAR,
    PERMISSOES.PRODUTOS_EDITAR,
    PERMISSOES.PRODUTOS_IMPORTAR,

    // Categorias
    PERMISSOES.CATEGORIAS_VISUALIZAR,

    // Fornecedores
    PERMISSOES.FORNECEDORES_VISUALIZAR,

    // Importações
    PERMISSOES.IMPORTACOES_VISUALIZAR,

    // Estoque
    PERMISSOES.ESTOQUE_VISUALIZAR,

    // Mídias
    PERMISSOES.MIDIAS_VISUALIZAR,
    PERMISSOES.MIDIAS_ENVIAR,
    PERMISSOES.MIDIAS_EDITAR,
    PERMISSOES.PEDIDOS_VISUALIZAR,
    PERMISSOES.PEDIDOS_GERENCIAR,
    PERMISSOES.ESTOQUE_AJUSTAR,
    PERMISSOES.ESTOQUE_MOVIMENTACOES,
    PERMISSOES.ATENDIMENTO_VISUALIZAR,
  ]),

  /* =======================================================
     FINANCEIRO
  ======================================================= */

  financeiro: Object.freeze([

    // Dashboard
    PERMISSOES.DASHBOARD_VISUALIZAR,

    // Produtos
    PERMISSOES.PRODUTOS_VISUALIZAR,

    // Fornecedores
    PERMISSOES.FORNECEDORES_VISUALIZAR,

    // Precificação
    PERMISSOES.PRECIFICACAO_VISUALIZAR,
    PERMISSOES.PRECIFICACAO_EDITAR,

    // Estoque
    PERMISSOES.ESTOQUE_VISUALIZAR,
    PERMISSOES.ESTOQUE_MOVIMENTACOES,

    // Pedidos
    PERMISSOES.PEDIDOS_VISUALIZAR,

    // Pagamentos
    PERMISSOES.PAGAMENTOS_VISUALIZAR,
    PERMISSOES.PAGAMENTOS_ESTORNAR,

    // Indicadores
    PERMISSOES.INDICADORES_VISUALIZAR,
    PERMISSOES.FINANCEIRO_VISUALIZAR,
    PERMISSOES.FINANCEIRO_EXPORTAR,
    PERMISSOES.MARKETING_VISUALIZAR,
  ]),

  /* =======================================================
     AUDITOR
  ======================================================= */

  auditor: Object.freeze([

    // Dashboard
    PERMISSOES.DASHBOARD_VISUALIZAR,

    // Produtos
    PERMISSOES.PRODUTOS_VISUALIZAR,

    // Categorias
    PERMISSOES.CATEGORIAS_VISUALIZAR,

    // Fornecedores
    PERMISSOES.FORNECEDORES_VISUALIZAR,

    // Importações
    PERMISSOES.IMPORTACOES_VISUALIZAR,

    // Precificação
    PERMISSOES.PRECIFICACAO_VISUALIZAR,

    // Estoque
    PERMISSOES.ESTOQUE_VISUALIZAR,
    PERMISSOES.ESTOQUE_MOVIMENTACOES,

    // Mídias
    PERMISSOES.MIDIAS_VISUALIZAR,

    // Pedidos
    PERMISSOES.PEDIDOS_VISUALIZAR,

    // Pagamentos
    PERMISSOES.PAGAMENTOS_VISUALIZAR,

    // Administradores
    PERMISSOES.ADMINISTRADORES_VISUALIZAR,

    // Auditoria
    PERMISSOES.AUDITORIA_VISUALIZAR,
    PERMISSOES.AUDITORIA_EXPORTAR,

    // Segurança
    PERMISSOES.SEGURANCA_VISUALIZAR,

    // Indicadores
    PERMISSOES.INDICADORES_VISUALIZAR,

    // Configurações
    PERMISSOES.CONFIGURACOES_VISUALIZAR,
    PERMISSOES.FINANCEIRO_VISUALIZAR,
    PERMISSOES.MARKETING_VISUALIZAR,
    PERMISSOES.ATENDIMENTO_VISUALIZAR,
  ]),

  /* =======================================================
     SUPORTE
  ======================================================= */

  suporte: Object.freeze([

    // Dashboard
    PERMISSOES.DASHBOARD_VISUALIZAR,

    // Produtos
    PERMISSOES.PRODUTOS_VISUALIZAR,

    // Categorias
    PERMISSOES.CATEGORIAS_VISUALIZAR,

    // Estoque
    PERMISSOES.ESTOQUE_VISUALIZAR,

    // Clientes
    PERMISSOES.CLIENTES_VISUALIZAR,

    // Pedidos
    PERMISSOES.PEDIDOS_VISUALIZAR,
    PERMISSOES.ATENDIMENTO_VISUALIZAR,
    PERMISSOES.ATENDIMENTO_RESPONDER,
    PERMISSOES.AVALIACOES_MODERAR,
  ]),
});

/* =========================================================
   PERMISSÕES CRÍTICAS

   Operações que exigem autenticação recente
   e validação obrigatória do App Check.
========================================================= */

export const PERMISSOES_CRITICAS:
  readonly Permissao[] = Object.freeze([

    // Operações exclusivas do proprietário
    ...PERMISSOES_EXCLUSIVAS_PROPRIETARIO,

    // Produtos
    PERMISSOES.PRODUTOS_REVISAR,
    PERMISSOES.PRODUTOS_PUBLICAR,
    PERMISSOES.PRODUTOS_DESPUBLICAR,
    PERMISSOES.PRODUTOS_ARQUIVAR,
    PERMISSOES.PRODUTOS_RESTAURAR,

    // Categorias
    PERMISSOES.CATEGORIAS_GERENCIAR,

    // Fornecedores
    PERMISSOES.FORNECEDORES_CRIAR,
    PERMISSOES.FORNECEDORES_EDITAR,
    PERMISSOES.FORNECEDORES_GERENCIAR,
    PERMISSOES.FORNECEDORES_VINCULAR,
    PERMISSOES.FORNECEDORES_SINCRONIZAR,

    // Precificação
    PERMISSOES.PRECIFICACAO_EDITAR,

    // Estoque
    PERMISSOES.ESTOQUE_AJUSTAR,

    // Mídias
    PERMISSOES.MIDIAS_EXCLUIR,

    // Clientes
    PERMISSOES.CLIENTES_GERENCIAR,

    // Pedidos
    PERMISSOES.PEDIDOS_CANCELAR,

    // Pagamentos
    PERMISSOES.PAGAMENTOS_ESTORNAR,

    // Auditoria
    PERMISSOES.AUDITORIA_EXPORTAR,
  ]);

/* =========================================================
   CONJUNTOS INTERNOS
========================================================= */

const conjuntoCargos =
  new Set<string>(
    CARGOS_ADMINISTRATIVOS,
  );

const conjuntoPermissoes =
  new Set<string>(
    TODAS_PERMISSOES,
  );

const conjuntoPermissoesCriticas =
  new Set<string>(
    PERMISSOES_CRITICAS,
  );

const conjuntoPermissoesExclusivas =
  new Set<string>(
    PERMISSOES_EXCLUSIVAS_PROPRIETARIO,
  );

/* =========================================================
   VALIDAR CARGO
========================================================= */

export function cargoValido(
  cargo: unknown,
): cargo is CargoAdministrativo {
  return (
    typeof cargo === "string" &&
    conjuntoCargos.has(cargo)
  );
}

/* =========================================================
   VALIDAR PERMISSÃO
========================================================= */

export function permissaoValida(
  permissao: unknown,
): permissao is Permissao {
  return (
    typeof permissao === "string" &&
    conjuntoPermissoes.has(permissao)
  );
}

/* =========================================================
   VERIFICAR PERMISSÃO EXCLUSIVA DO PROPRIETÁRIO
========================================================= */

export function permissaoExclusivaProprietario(
  permissao: Permissao,
): boolean {
  return (
    permissaoValida(permissao) &&
    conjuntoPermissoesExclusivas.has(
      permissao,
    )
  );
}

/* =========================================================
   VERIFICAR PERMISSÃO CRÍTICA
========================================================= */

export function permissaoCritica(
  permissao: Permissao,
): boolean {
  return (
    permissaoValida(permissao) &&
    conjuntoPermissoesCriticas.has(
      permissao,
    )
  );
}

/* =========================================================
   OBTER PERMISSÕES DO CARGO

   Remove permissões exclusivas de qualquer
   cargo diferente de super_admin.
========================================================= */

export function obterPermissoesCargo(
  cargo: CargoAdministrativo,
): Permissao[] {
  if (!cargoValido(cargo)) {
    return [];
  }

  const permissoes =
    PERMISSOES_POR_CARGO[cargo];

  if (cargo === "super_admin") {
    return [...permissoes];
  }

  return permissoes.filter(
    (permissao) =>
      !permissaoExclusivaProprietario(
        permissao,
      ),
  );
}

/* =========================================================
   VERIFICAR PERMISSÃO DO CARGO
========================================================= */

export function cargoPossuiPermissao(
  cargo: CargoAdministrativo,

  permissao: Permissao,
): boolean {
  if (
    !cargoValido(cargo) ||
    !permissaoValida(permissao)
  ) {
    return false;
  }

  if (
    cargo !== "super_admin" &&
    permissaoExclusivaProprietario(
      permissao,
    )
  ) {
    return false;
  }

  return PERMISSOES_POR_CARGO[cargo].includes(
    permissao,
  );
}

/* =========================================================
   VALIDAR LISTA DE PERMISSÕES

   Rejeita permissões desconhecidas,
   duplicadas e posições vazias.
========================================================= */

export function listaPermissoesValida(
  permissoes: unknown,
): permissoes is Permissao[] {
  return (
    Array.isArray(permissoes) &&

    permissoes.length <=
      TODAS_PERMISSOES.length &&

    Array.from(permissoes).every(
      permissaoValida,
    ) &&

    new Set(permissoes).size ===
      permissoes.length
  );
}

/* =========================================================
   VALIDAR LISTA DE PERMISSÕES PARA UM CARGO
========================================================= */

export function listaPermissoesValidaParaCargo(
  cargo: CargoAdministrativo,

  permissoes: unknown,
): permissoes is Permissao[] {
  if (
    !cargoValido(cargo) ||
    !listaPermissoesValida(permissoes)
  ) {
    return false;
  }

  return permissoes.every(
    (permissao) =>
      cargoPossuiPermissao(
        cargo,
        permissao,
      ),
  );
}

/* =========================================================
   OBTER PERMISSÕES EFETIVAS

   Interseção entre as permissões registradas
   no Firestore e os limites do cargo.

   Nenhuma permissão é concedida automaticamente.
========================================================= */

export function obterPermissoesEfetivas(
  cargo: CargoAdministrativo,

  permissoesRegistradas: unknown,
): Permissao[] {
  if (
    !cargoValido(cargo) ||
    !listaPermissoesValida(
      permissoesRegistradas,
    )
  ) {
    return [];
  }

  const permissoesCargo =
    new Set(
      obterPermissoesCargo(cargo),
    );

  return permissoesRegistradas.filter(
    (permissao) =>
      permissoesCargo.has(permissao),
  );
}

/* =========================================================
   VERIFICAR TODAS AS PERMISSÕES
========================================================= */

export function possuiTodasPermissoes(
  permissoesUsuario: readonly Permissao[],

  permissoesExigidas: readonly Permissao[],
): boolean {
  if (
    !listaPermissoesValida(
      permissoesUsuario,
    ) ||
    !listaPermissoesValida(
      permissoesExigidas,
    ) ||
    permissoesExigidas.length === 0
  ) {
    return false;
  }

  const conjunto =
    new Set(permissoesUsuario);

  return permissoesExigidas.every(
    (permissao) =>
      conjunto.has(permissao),
  );
}

/* =========================================================
   VERIFICAR AO MENOS UMA PERMISSÃO
========================================================= */

export function possuiAlgumaPermissao(
  permissoesUsuario: readonly Permissao[],

  permissoesExigidas: readonly Permissao[],
): boolean {
  if (
    !listaPermissoesValida(
      permissoesUsuario,
    ) ||
    !listaPermissoesValida(
      permissoesExigidas,
    ) ||
    permissoesExigidas.length === 0
  ) {
    return false;
  }

  const conjunto =
    new Set(permissoesUsuario);

  return permissoesExigidas.some(
    (permissao) =>
      conjunto.has(permissao),
  );
}

/* =========================================================
   VALIDAR UID

   Não normaliza nem modifica o identificador.
========================================================= */

function uidValido(
  uid: unknown,
): uid is string {
  return (
    typeof uid === "string" &&
    uid.length > 0 &&
    uid.length <= 128 &&
    uid === uid.trim()
  );
}

/* =========================================================
   VALIDAR PROPRIETÁRIO AUTORIZADO

   Exige simultaneamente:

   1. Cargo super_admin.
   2. UID autenticado válido.
   3. UID configurado no backend válido.
   4. Correspondência exata entre os UIDs.

   O UID configurado nunca deve ser recebido
   de uma requisição do frontend.
========================================================= */

export function proprietarioAutorizado(
  uidAutenticado: unknown,

  cargo: unknown,

  uidProprietario: unknown,
): boolean {
  return (
    cargo === "super_admin" &&

    uidValido(uidAutenticado) &&

    uidValido(uidProprietario) &&

    uidAutenticado === uidProprietario
  );
}

/* =========================================================
   VALIDAR CARGO PARA NOVO FUNCIONÁRIO

   Nenhum funcionário poderá receber
   o cargo reservado ao proprietário.
========================================================= */

export function cargoPermitidoNovoFuncionario(
  cargo: unknown,
): cargo is Exclude<
  CargoAdministrativo,
  "super_admin"
> {
  return (
    cargoValido(cargo) &&
    cargo !== "super_admin"
  );
}
