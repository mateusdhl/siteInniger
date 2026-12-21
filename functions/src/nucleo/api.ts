import {
  onCall,
  HttpsError,
  type CallableRequest,
  type FunctionsErrorCode,
} from "firebase-functions/v2/https";
import type { SecretParam } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { z } from "zod";

// Mensagens de validação em português para o usuário final.
z.config(z.locales.ptBR());

import { adminDb } from "../config/firebaseAdmin";
import { emEmulador, ErroConfiguracao } from "../config/ambiente";
import { obterPermissoesEfetivas, cargoValido, TODAS_PERMISSOES } from "../config/permissoes";
import type { CargoAdministrativo, Permissao } from "../types/autenticacao";
import { obterUidProprietario, origensCors } from "./proprietario";

/* =========================================================
   INNIGER - NÚCLEO DAS APIs CHAMÁVEIS (onCall)

   Cada API agrupa várias ações ("acao") em uma única
   Cloud Function. Isso reduz instâncias frias, custo e
   superfície de deploy. Toda ação:
     1. valida a entrada com zod;
     2. identifica o usuário pelo token verificado pelo SDK;
     3. aplica limites de uso;
     4. verifica permissões no backend.
========================================================= */

export class ErroNegocio extends HttpsError {
  constructor(codigo: FunctionsErrorCode, mensagem: string, detalhes?: Record<string, unknown>) {
    super(codigo, mensagem, detalhes);
  }
}

export function falhar(codigo: FunctionsErrorCode, mensagem: string, detalhes?: Record<string, unknown>): never {
  throw new ErroNegocio(codigo, mensagem, detalhes);
}

export interface Usuario {
  uid: string;
  anonimo: boolean;
  email: string | null;
  emailVerificado: boolean;
  nome: string | null;
}

export interface Administrador extends Usuario {
  cargo: CargoAdministrativo;
  permissoes: ReadonlySet<Permissao>;
  proprietario: boolean;
}

export interface ContextoAcao {
  usuario: Usuario | null;
  ip: string;
  requisicao: CallableRequest<unknown>;
}

export interface ContextoAdmin extends ContextoAcao {
  usuario: Administrador;
  admin: Administrador;
}

type Executor<S extends z.ZodType, C> = (dados: z.infer<S>, contexto: C) => Promise<unknown>;

export interface DefinicaoAcao<S extends z.ZodType = z.ZodType, C = ContextoAcao> {
  esquema: S;
  executar: Executor<S, C>;
  /** Exige usuário autenticado (anônimo permitido se `permitirAnonimo`). */
  exigeLogin?: boolean;
  permitirAnonimo?: boolean;
  /** Limite por usuário/IP: [quantidade, janela em segundos]. */
  limite?: [number, number];
  /** Persistir o limite no Firestore (operações sensíveis). */
  limitePersistente?: boolean;
  permissao?: Permissao | Permissao[];
  somenteProprietario?: boolean;
}

export function acao<S extends z.ZodType>(definicao: DefinicaoAcao<S, ContextoAcao>): DefinicaoAcao<S, ContextoAcao> {
  return definicao;
}

export function acaoAdmin<S extends z.ZodType>(definicao: DefinicaoAcao<S, ContextoAdmin> & { permissao: Permissao | Permissao[] }): DefinicaoAcao<S, ContextoAdmin> {
  return definicao;
}

/* =========================================================
   LIMITE DE REQUISIÇÕES

   - Em memória: custo zero, protege cada instância.
   - Persistente: 1 leitura + 1 escrita; usado apenas em
     ações sensíveis (criação de pedido, newsletter, etc.).
========================================================= */

const janelasMemoria = new Map<string, { inicio: number; total: number }>();

function limiteMemoria(chave: string, maximo: number, janelaSegundos: number): boolean {
  const agora = Date.now();
  const atual = janelasMemoria.get(chave);
  if (!atual || agora - atual.inicio > janelaSegundos * 1000) {
    janelasMemoria.set(chave, { inicio: agora, total: 1 });
    if (janelasMemoria.size > 5000) {
      for (const [k, v] of janelasMemoria) if (agora - v.inicio > 3_600_000) janelasMemoria.delete(k);
    }
    return true;
  }
  atual.total += 1;
  return atual.total <= maximo;
}

async function limitePersistente(chave: string, maximo: number, janelaSegundos: number): Promise<boolean> {
  const id = chave.replace(/[^A-Za-z0-9_:.-]/g, "_").slice(0, 300);
  const ref = adminDb.collection("limitesUso").doc(id);
  return adminDb.runTransaction(async (t) => {
    const doc = await t.get(ref);
    const agora = Date.now();
    const dados = doc.data() as { inicio: number; total: number } | undefined;
    if (!dados || agora - dados.inicio > janelaSegundos * 1000) {
      t.set(ref, { inicio: agora, total: 1, expiraEm: new Date(agora + janelaSegundos * 1000) });
      return true;
    }
    if (dados.total >= maximo) return false;
    t.update(ref, { total: dados.total + 1 });
    return true;
  });
}

/* =========================================================
   IDENTIDADE
========================================================= */

function obterUsuario(requisicao: CallableRequest<unknown>): Usuario | null {
  const auth = requisicao.auth;
  if (!auth) return null;
  const token = auth.token;
  return {
    uid: auth.uid,
    anonimo: token.firebase?.sign_in_provider === "anonymous",
    email: typeof token.email === "string" ? token.email : null,
    emailVerificado: token.email_verified === true,
    nome: typeof token.name === "string" ? token.name : null,
  };
}

const cacheAdmin = new Map<string, { expira: number; admin: Administrador | null }>();

export async function carregarAdministrador(requisicao: CallableRequest<unknown>): Promise<Administrador> {
  const usuario = obterUsuario(requisicao);
  const token = requisicao.auth?.token;
  if (!usuario || !token || token.admin !== true || usuario.anonimo) {
    falhar("permission-denied", "Acesso administrativo não autorizado.");
  }
  if (!usuario.emailVerificado) falhar("permission-denied", "Confirme seu e-mail para acessar o painel.");

  const emCache = cacheAdmin.get(usuario.uid);
  if (emCache && emCache.expira > Date.now() && emCache.admin && emCache.admin.cargo === token?.cargo) return emCache.admin;

  const doc = await adminDb.collection("administradores").doc(usuario.uid).get();
  const registro = doc.data();
  const cargo = registro?.cargo;
  if (!doc.exists || registro?.status !== "ativo" || !cargoValido(cargo) || token.cargo !== cargo) {
    cacheAdmin.set(usuario.uid, { expira: Date.now() + 10_000, admin: null });
    falhar("permission-denied", "Acesso administrativo não autorizado.");
  }
  const uidProprietario = obterUidProprietario();
  const proprietario = uidProprietario !== null && usuario.uid === uidProprietario;
  if (cargo === "super_admin" && !proprietario) {
    falhar("permission-denied", "Cargo de proprietário inválido para esta conta.");
  }
  // O proprietário (UID configurado) tem todas as permissões, inclusive as criadas depois do seu cadastro.
  const permissoes = new Set(proprietario ? TODAS_PERMISSOES : obterPermissoesEfetivas(cargo, registro?.permissoes));
  const admin: Administrador = { ...usuario, cargo, permissoes, proprietario };
  cacheAdmin.set(usuario.uid, { expira: Date.now() + 30_000, admin });
  return admin;
}

/** Usado pelos testes e após alteração de permissões. */
export function limparCacheAdministradores(): void {
  cacheAdmin.clear();
}

function ipDaRequisicao(requisicao: CallableRequest<unknown>): string {
  const cabecalho = requisicao.rawRequest?.headers?.["x-forwarded-for"];
  const valor = Array.isArray(cabecalho) ? cabecalho[0] : cabecalho;
  return (valor?.split(",")[0]?.trim() || requisicao.rawRequest?.ip || "desconhecido").slice(0, 64);
}

/* =========================================================
   EXECUÇÃO DE UMA AÇÃO
========================================================= */

export async function executarAcao(
  acoes: Record<string, DefinicaoAcao<z.ZodType, ContextoAcao> | DefinicaoAcao<z.ZodType, ContextoAdmin>>,
  requisicao: CallableRequest<unknown>,
  modo: "publico" | "admin",
): Promise<unknown> {
  const corpo = requisicao.data as { acao?: unknown; dados?: unknown } | null;
  const nomeAcao = typeof corpo?.acao === "string" ? corpo.acao : "";
  if (!Object.prototype.hasOwnProperty.call(acoes, nomeAcao)) {
    falhar("not-found", "Operação desconhecida.");
  }
  const definicao = acoes[nomeAcao] as DefinicaoAcao<z.ZodType, ContextoAcao & Partial<ContextoAdmin>>;
  const ip = ipDaRequisicao(requisicao);
  let usuario: Usuario | null = obterUsuario(requisicao);
  let admin: Administrador | undefined;

  if (modo === "admin") {
    admin = await carregarAdministrador(requisicao);
    usuario = admin;
    const exigidas = definicao.permissao === undefined ? [] :
      Array.isArray(definicao.permissao) ? definicao.permissao : [definicao.permissao];
    if (exigidas.some((p) => !admin!.permissoes.has(p))) {
      falhar("permission-denied", "Você não tem permissão para esta operação.");
    }
    if (definicao.somenteProprietario && !admin.proprietario) {
      falhar("permission-denied", "Operação exclusiva do proprietário.");
    }
  } else if (definicao.exigeLogin) {
    if (!usuario) falhar("unauthenticated", "Faça login para continuar.");
    if (usuario.anonimo && !definicao.permitirAnonimo) falhar("unauthenticated", "Faça login com sua conta para continuar.");
  }

  const [maximo, janela] = definicao.limite ?? (modo === "admin" ? [120, 60] : [60, 60]);
  const chaveLimite = `${modo}:${nomeAcao}:${usuario?.uid ?? ip}`;
  if (!limiteMemoria(chaveLimite, maximo, janela)) {
    falhar("resource-exhausted", "Muitas tentativas. Aguarde um instante e tente novamente.");
  }
  if (definicao.limitePersistente && !(await limitePersistente(chaveLimite, maximo, janela))) {
    falhar("resource-exhausted", "Muitas tentativas. Aguarde alguns minutos e tente novamente.");
  }

  const validacao = definicao.esquema.safeParse(corpo?.dados ?? {});
  if (!validacao.success) {
    const campos = validacao.error.issues.slice(0, 5).map((i) => ({ campo: i.path.join("."), mensagem: i.message }));
    falhar("invalid-argument", "Dados inválidos.", { campos });
  }

  const contexto = { usuario, ip, requisicao, ...(admin ? { admin } : {}) } as ContextoAcao & ContextoAdmin;
  try {
    return await definicao.executar(validacao.data, contexto);
  } catch (erro) {
    if (erro instanceof HttpsError) throw erro;
    if (erro instanceof ErroConfiguracao) {
      logger.error("CONFIGURACAO_INVALIDA", { acao: nomeAcao, mensagem: erro.message });
      throw new HttpsError("failed-precondition", "Este recurso ainda não foi configurado pela loja.");
    }
    logger.error("ERRO_ACAO", { acao: nomeAcao, erro: erro instanceof Error ? erro.message : String(erro) });
    throw new HttpsError("internal", "Não foi possível concluir a operação. Tente novamente.");
  }
}

export interface OpcoesApi {
  segredos?: SecretParam[];
  maxInstancias?: number;
  memoria?: "256MiB" | "512MiB" | "1GiB";
  timeoutSegundos?: number;
  appCheck?: boolean;
}

export function criarApi(
  acoes: Record<string, DefinicaoAcao<z.ZodType, ContextoAcao>>,
  opcoes: OpcoesApi = {},
) {
  return onCall({
    region: "southamerica-east1",
    maxInstances: opcoes.maxInstancias ?? 5,
    memory: opcoes.memoria ?? "256MiB",
    timeoutSeconds: opcoes.timeoutSegundos ?? 30,
    concurrency: 40,
    secrets: opcoes.segredos,
    enforceAppCheck: !emEmulador() && (opcoes.appCheck ?? process.env.INNIGER_APP_CHECK_OBRIGATORIO !== "false"),
    cors: origensCors(),
  }, (requisicao) => executarAcao(acoes, requisicao, "publico"));
}

export function criarApiAdmin(
  acoes: Record<string, DefinicaoAcao<z.ZodType, ContextoAdmin>>,
  opcoes: OpcoesApi = {},
) {
  return onCall({
    region: "southamerica-east1",
    maxInstances: opcoes.maxInstancias ?? 3,
    memory: opcoes.memoria ?? "512MiB",
    timeoutSeconds: opcoes.timeoutSegundos ?? 60,
    concurrency: 20,
    secrets: opcoes.segredos,
    enforceAppCheck: !emEmulador() && process.env.INNIGER_APP_CHECK_OBRIGATORIO !== "false",
    cors: origensCors(),
  }, (requisicao) => executarAcao(acoes, requisicao, "admin"));
}

export function ehModoTeste(): boolean {
  return emEmulador();
}
