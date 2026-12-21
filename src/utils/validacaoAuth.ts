import type {
  DadosLoginCliente,
  DadosLoginAdministrador,
  DadosCadastroCliente,
  DadosRecuperacaoSenha,
  DadosAlteracaoSenha,
  ErrosFormulario,
  ResultadoValidacaoAuth,
} from "../types/autenticacao";

/* =========================================================
   INNIGER - VALIDAÇÃO DE AUTENTICAÇÃO
========================================================= */

/* =========================================================
   LIMITES DE VALIDAÇÃO
========================================================= */

export const LIMITES_AUTH = Object.freeze({
  nomeMinimo: 2,
  nomeMaximo: 100,

  emailMaximo: 254,

  senhaMinima: 8,
  senhaMaxima: 128,
});

/* =========================================================
   REQUISITOS DE SENHA
========================================================= */

export interface RequisitosSenha {
  comprimentoMinimo: boolean;
  comprimentoMaximo: boolean;
  letraMaiuscula: boolean;
  letraMinuscula: boolean;
  numero: boolean;
  caractereEspecial: boolean;
}

/* =========================================================
   NORMALIZAÇÃO DOS DADOS
========================================================= */

export function normalizarEmail(
  email: string,
): string {
  return email.trim().toLowerCase();
}

export function normalizarNome(
  nome: string,
): string {
  return nome
    .trim()
    .normalize("NFC")
    .replace(/\s+/g, " ");
}

/* =========================================================
   VALIDAÇÃO DE NOME
========================================================= */

export function validarNome(
  nome: string,
): string | null {
  const nomeNormalizado = normalizarNome(nome);

  if (!nomeNormalizado) {
    return "Informe seu nome.";
  }

  if (
    nomeNormalizado.length <
    LIMITES_AUTH.nomeMinimo
  ) {
    return "Informe um nome válido.";
  }

  if (
    nomeNormalizado.length >
    LIMITES_AUTH.nomeMaximo
  ) {
    return `O nome deve possuir até ${LIMITES_AUTH.nomeMaximo} caracteres.`;
  }

  if (!/\p{L}/u.test(nomeNormalizado)) {
    return "Informe um nome válido.";
  }

  if (/\p{Cc}/u.test(nomeNormalizado)) {
    return "O nome contém caracteres inválidos.";
  }

  return null;
}

/* =========================================================
   VALIDAÇÃO DE E-MAIL
========================================================= */

export function validarEmail(
  email: string,
): string | null {
  const emailNormalizado = normalizarEmail(email);

  if (!emailNormalizado) {
    return "Informe seu e-mail.";
  }

  if (
    emailNormalizado.length >
    LIMITES_AUTH.emailMaximo
  ) {
    return "O e-mail informado é muito longo.";
  }

  const formatoEmail =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

  if (!formatoEmail.test(emailNormalizado)) {
    return "Informe um e-mail válido.";
  }

  if (/\p{Cc}/u.test(emailNormalizado)) {
    return "O e-mail contém caracteres inválidos.";
  }

  return null;
}

/* =========================================================
   VERIFICAÇÃO DOS REQUISITOS DA SENHA
========================================================= */

export function verificarRequisitosSenha(
  senha: string,
): RequisitosSenha {
  return {
    comprimentoMinimo:
      senha.length >= LIMITES_AUTH.senhaMinima,

    comprimentoMaximo:
      senha.length <= LIMITES_AUTH.senhaMaxima,

    letraMaiuscula: /\p{Lu}/u.test(senha),

    letraMinuscula: /\p{Ll}/u.test(senha),

    numero: /[0-9]/.test(senha),

    caractereEspecial: /[\p{P}\p{S}]/u.test(senha),
  };
}

/* =========================================================
   VALIDAÇÃO DE NOVA SENHA
========================================================= */

export function validarNovaSenha(
  senha: string,
): string | null {
  if (!senha) {
    return "Informe uma senha.";
  }

  const requisitos =
    verificarRequisitosSenha(senha);

  if (!requisitos.comprimentoMinimo) {
    return `A senha deve possuir pelo menos ${LIMITES_AUTH.senhaMinima} caracteres.`;
  }

  if (!requisitos.comprimentoMaximo) {
    return `A senha deve possuir até ${LIMITES_AUTH.senhaMaxima} caracteres.`;
  }

  if (/\p{Cc}/u.test(senha)) {
    return "A senha contém caracteres inválidos.";
  }

  if (!requisitos.letraMaiuscula) {
    return "Inclua pelo menos uma letra maiúscula.";
  }

  if (!requisitos.letraMinuscula) {
    return "Inclua pelo menos uma letra minúscula.";
  }

  if (!requisitos.numero) {
    return "Inclua pelo menos um número.";
  }

  if (!requisitos.caractereEspecial) {
    return "Inclua pelo menos um caractere especial.";
  }

  return null;
}

/* =========================================================
   VALIDAÇÃO DE SENHA EXISTENTE

   Não aplica os requisitos de criação de senha
   durante o login de usuários existentes.
========================================================= */

export function validarSenhaLogin(
  senha: string,
): string | null {
  if (!senha) {
    return "Informe sua senha.";
  }

  return null;
}

/* =========================================================
   CONFIRMAÇÃO DE SENHA
========================================================= */

export function validarConfirmacaoSenha(
  senha: string,
  confirmarSenha: string,
): string | null {
  if (!confirmarSenha) {
    return "Confirme sua senha.";
  }

  if (senha !== confirmarSenha) {
    return "As senhas informadas não coincidem.";
  }

  return null;
}

/* =========================================================
   ACEITAÇÃO DOS TERMOS
========================================================= */

export function validarAceitacaoTermos(
  aceitarTermos: boolean,
): string | null {
  if (aceitarTermos !== true) {
    return "Você precisa aceitar os termos de uso.";
  }

  return null;
}

/* =========================================================
   VERIFICAÇÃO DE ERROS
========================================================= */

function possuiErros<T>(
  erros: ErrosFormulario<T>,
): boolean {
  return Object.keys(erros).length > 0;
}

/* =========================================================
   VALIDAÇÃO DO LOGIN DO CLIENTE
========================================================= */

export function validarLoginCliente(
  dados: DadosLoginCliente,
): ResultadoValidacaoAuth<DadosLoginCliente> {
  const erros: ErrosFormulario<DadosLoginCliente> =
    {};

  const email = normalizarEmail(dados.email);

  const erroEmail = validarEmail(email);

  const erroSenha = validarSenhaLogin(dados.senha);

  if (erroEmail) {
    erros.email = erroEmail;
  }

  if (erroSenha) {
    erros.senha = erroSenha;
  }

  if (possuiErros(erros)) {
    return {
      valido: false,
      erros,
    };
  }

  return {
    valido: true,
    dados: {
      email,
      senha: dados.senha,
      lembrarSessao: dados.lembrarSessao === true,
    },
  };
}

/* =========================================================
   VALIDAÇÃO DO LOGIN ADMINISTRATIVO
========================================================= */

export function validarLoginAdministrador(
  dados: DadosLoginAdministrador,
): ResultadoValidacaoAuth<DadosLoginAdministrador> {
  const erros: ErrosFormulario<DadosLoginAdministrador> =
    {};

  const email = normalizarEmail(dados.email);

  const erroEmail = validarEmail(email);

  const erroSenha = validarSenhaLogin(dados.senha);

  if (erroEmail) {
    erros.email = erroEmail;
  }

  if (erroSenha) {
    erros.senha = erroSenha;
  }

  if (possuiErros(erros)) {
    return {
      valido: false,
      erros,
    };
  }

  return {
    valido: true,
    dados: {
      email,
      senha: dados.senha,
    },
  };
}

/* =========================================================
   VALIDAÇÃO DO CADASTRO DE CLIENTE
========================================================= */

export function validarCadastroCliente(
  dados: DadosCadastroCliente,
): ResultadoValidacaoAuth<DadosCadastroCliente> {
  const erros: ErrosFormulario<DadosCadastroCliente> =
    {};

  const nome = normalizarNome(dados.nome);

  const email = normalizarEmail(dados.email);

  const erroNome = validarNome(nome);

  const erroEmail = validarEmail(email);

  const erroSenha = validarNovaSenha(dados.senha);

  const erroConfirmacao =
    validarConfirmacaoSenha(
      dados.senha,
      dados.confirmarSenha,
    );

  const erroTermos =
    validarAceitacaoTermos(dados.aceitarTermos);

  if (erroNome) {
    erros.nome = erroNome;
  }

  if (erroEmail) {
    erros.email = erroEmail;
  }

  if (erroSenha) {
    erros.senha = erroSenha;
  }

  if (erroConfirmacao) {
    erros.confirmarSenha = erroConfirmacao;
  }

  if (erroTermos) {
    erros.aceitarTermos = erroTermos;
  }

  if (possuiErros(erros)) {
    return {
      valido: false,
      erros,
    };
  }

  return {
    valido: true,
    dados: {
      nome,
      email,
      senha: dados.senha,
      confirmarSenha: dados.confirmarSenha,
      aceitarTermos: true,
    },
  };
}

/* =========================================================
   VALIDAÇÃO DA RECUPERAÇÃO DE SENHA
========================================================= */

export function validarRecuperacaoSenha(
  dados: DadosRecuperacaoSenha,
): ResultadoValidacaoAuth<DadosRecuperacaoSenha> {
  const email = normalizarEmail(dados.email);

  const erroEmail = validarEmail(email);

  if (erroEmail) {
    return {
      valido: false,
      erros: {
        email: erroEmail,
      },
    };
  }

  return {
    valido: true,
    dados: {
      email,
    },
  };
}

/* =========================================================
   VALIDAÇÃO DA ALTERAÇÃO DE SENHA
========================================================= */

export function validarAlteracaoSenha(
  dados: DadosAlteracaoSenha,
): ResultadoValidacaoAuth<DadosAlteracaoSenha> {
  const erros: ErrosFormulario<DadosAlteracaoSenha> =
    {};

  const erroSenhaAtual =
    validarSenhaLogin(dados.senhaAtual);

  const erroNovaSenha =
    validarNovaSenha(dados.novaSenha);

  const erroConfirmacao =
    validarConfirmacaoSenha(
      dados.novaSenha,
      dados.confirmarNovaSenha,
    );

  if (erroSenhaAtual) {
    erros.senhaAtual = erroSenhaAtual;
  }

  if (erroNovaSenha) {
    erros.novaSenha = erroNovaSenha;
  } else if (
    dados.senhaAtual === dados.novaSenha
  ) {
    erros.novaSenha =
      "A nova senha deve ser diferente da senha atual.";
  }

  if (erroConfirmacao) {
    erros.confirmarNovaSenha = erroConfirmacao;
  }

  if (possuiErros(erros)) {
    return {
      valido: false,
      erros,
    };
  }

  return {
    valido: true,
    dados: {
      senhaAtual: dados.senhaAtual,
      novaSenha: dados.novaSenha,
      confirmarNovaSenha: dados.confirmarNovaSenha,
    },
  };
}