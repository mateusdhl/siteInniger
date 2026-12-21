import { useEffect, useState } from "react";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";
import { useAuth } from "../hooks/useAuth";
import Carregando from "../loja/componentes/Carregando";
import { Titulo } from "./comum";

interface Membro { uid: string; nome: string | null; email: string | null; cargo: string; status: string; permissoes: string[] }

const CARGOS: { id: string; nome: string; descricao: string }[] = [
  { id: "administrador", nome: "Administrador", descricao: "Tudo, exceto gerenciar a equipe." },
  { id: "gerente", nome: "Gerente", descricao: "Produtos, pedidos, estoque, marketing, clientes e relatórios." },
  { id: "operador", nome: "Operador", descricao: "Separação e envio de pedidos, estoque." },
  { id: "financeiro", nome: "Financeiro", descricao: "Relatórios, pagamentos e reembolsos." },
  { id: "suporte", nome: "Atendimento", descricao: "Chamados, consulta de pedidos e clientes." },
  { id: "auditor", nome: "Auditor", descricao: "Somente leitura." },
];
const NOME_CARGO: Record<string, string> = { super_admin: "Proprietário", ...Object.fromEntries(CARGOS.map((c) => [c.id, c.nome])) };

export default function Equipe() {
  const { administrador } = useAuth();
  const { avisar } = useAvisos();
  const proprietario = administrador?.cargo === "super_admin";
  const [lista, setLista] = useState<Membro[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState({ email: "", nome: "", cargo: "operador", status: "ativo" as "ativo" | "bloqueado" });
  const [enviando, setEnviando] = useState(false);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    chamar<Membro[]>("adminApi", "administradoresListar", {}).then(setLista).catch((e) => setErro(mensagemErro(e)));
  }, [versao]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    try {
      const r = await chamar<{ mensagem: string }>("adminApi", "administradorSalvar", { ...form, permissoes: null });
      avisar(r.mensagem, "sucesso");
      setForm({ email: "", nome: "", cargo: "operador", status: "ativo" });
      setVersao((v) => v + 1);
    } catch (err) { avisar(mensagemErro(err), "erro"); } finally { setEnviando(false); }
  }

  return (
    <>
      <Titulo titulo="Equipe e permissões" />
      {erro && <div className="alerta alerta-erro">{erro}</div>}
      {!lista && !erro && <Carregando />}
      {lista && (
        <div className="bloco" style={{ padding: 0 }}><table className="tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Cargo</th><th>Status</th><th>Permissões</th></tr></thead>
          <tbody>{lista.map((m) => <tr key={m.uid}><td>{m.nome ?? "—"}</td><td>{m.email ?? "—"}</td><td>{NOME_CARGO[m.cargo] ?? m.cargo}</td><td>{m.status === "ativo" ? <span className="etiqueta etiqueta-sucesso">Ativo</span> : <span className="etiqueta etiqueta-erro">Bloqueado</span>}</td><td className="texto-pequeno">{m.cargo === "super_admin" ? "todas" : m.permissoes.length}</td></tr>)}</tbody></table></div>
      )}
      {proprietario ? (
        <form className="bloco" onSubmit={(e) => void salvar(e)}>
          <h2>Adicionar ou alterar membro</h2>
          <p className="texto-pequeno texto-suave">Use um e-mail exclusivo para a equipe. Se a conta não existir, ela é criada com senha aleatória e a pessoa define a própria senha por “Esqueci minha senha” em /admin/login. Alterações encerram a sessão da pessoa. Para bloquear, informe o e-mail e escolha “Bloqueado”.</p>
          <div className="grade-campos">
            <label className="campo"><span>E-mail</span><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label className="campo"><span>Nome</span><input required minLength={3} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} /></label>
            <label className="campo"><span>Cargo</span><select value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })}>{CARGOS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></label>
            <label className="campo"><span>Status</span><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "ativo" | "bloqueado" })}><option value="ativo">Ativo</option><option value="bloqueado">Bloqueado</option></select></label>
          </div>
          <p className="texto-pequeno">{CARGOS.find((c) => c.id === form.cargo)?.descricao}</p>
          <button className="btn btn-primario btn-pequeno" disabled={enviando}>{enviando ? "Salvando…" : "Salvar membro"}</button>
        </form>
      ) : <p className="texto-pequeno texto-suave">Somente o proprietário pode adicionar ou alterar membros da equipe.</p>}
    </>
  );
}
