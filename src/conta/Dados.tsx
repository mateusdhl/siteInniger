import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../hooks/useAuth";
import { useDocumentoCliente } from "./dados";
import { chamar, mensagemErro } from "../lib/api";
import { mascaraCpf, mascaraTelefone, somenteDigitos } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";

export default function Dados() {
  const { cliente, alterarSenha } = useAuth();
  const doc = useDocumentoCliente();
  const { avisar } = useAvisos();
  const [f, setF] = useState({ nome: "", telefone: "", cpf: "", dataNascimento: "", aceitaMarketing: false });
  const [senha, setSenha] = useState({ senhaAtual: "", novaSenha: "", confirmarNovaSenha: "" });
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (doc === undefined) return;
    const consentimentos = (doc?.consentimentos ?? {}) as { marketing?: boolean };
    setF({
      nome: (doc?.nome as string) ?? cliente?.nome ?? "",
      telefone: mascaraTelefone((doc?.telefone as string) ?? ""),
      cpf: mascaraCpf((doc?.cpf as string) ?? ""),
      dataNascimento: (doc?.dataNascimento as string) ?? "",
      aceitaMarketing: Boolean(consentimentos.marketing),
    });
  }, [doc, cliente]);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      await chamar("contaApi", "salvarPerfil", {
        nome: f.nome, telefone: somenteDigitos(f.telefone) || null, cpf: somenteDigitos(f.cpf) || null,
        dataNascimento: f.dataNascimento || null, aceitaMarketing: f.aceitaMarketing,
      });
      avisar("Dados atualizados.", "sucesso");
    } catch (er) { avisar(mensagemErro(er), "erro"); } finally { setSalvando(false); }
  }

  async function trocarSenha(e: FormEvent) {
    e.preventDefault();
    const r = await alterarSenha(senha);
    if (r.sucesso) { avisar("Senha alterada.", "sucesso"); setSenha({ senhaAtual: "", novaSenha: "", confirmarNovaSenha: "" }); }
    else avisar(r.erro.mensagem, "erro");
  }

  return (
    <>
      <form className="bloco" onSubmit={salvar}>
        <h2>Meus dados</h2>
        <div className="grade-form">
          <label className="campo"><span>Nome completo</span><input required minLength={3} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" /></label>
          <label className="campo"><span>E-mail</span><input value={cliente?.email ?? ""} readOnly /></label>
          <label className="campo"><span>Celular</span><input value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascaraTelefone(e.target.value) })} inputMode="tel" /></label>
          <label className="campo"><span>CPF</span><input value={f.cpf} onChange={(e) => setF({ ...f, cpf: mascaraCpf(e.target.value) })} inputMode="numeric" /></label>
          <label className="campo"><span>Data de nascimento</span><input type="date" value={f.dataNascimento} onChange={(e) => setF({ ...f, dataNascimento: e.target.value })} /></label>
        </div>
        <label className="caixa-marcacao"><input type="checkbox" checked={f.aceitaMarketing} onChange={(e) => setF({ ...f, aceitaMarketing: e.target.checked })} />Quero receber novidades e ofertas por e-mail.</label>
        <button className="btn btn-primario" disabled={salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
      </form>
      <form className="bloco" onSubmit={trocarSenha}>
        <h2>Alterar senha</h2>
        <div className="grade-form">
          <label className="campo inteiro"><span>Senha atual</span><input type="password" required autoComplete="current-password" value={senha.senhaAtual} onChange={(e) => setSenha({ ...senha, senhaAtual: e.target.value })} /></label>
          <label className="campo"><span>Nova senha</span><input type="password" required minLength={8} autoComplete="new-password" value={senha.novaSenha} onChange={(e) => setSenha({ ...senha, novaSenha: e.target.value })} /></label>
          <label className="campo"><span>Confirmar nova senha</span><input type="password" required autoComplete="new-password" value={senha.confirmarNovaSenha} onChange={(e) => setSenha({ ...senha, confirmarNovaSenha: e.target.value })} /></label>
        </div>
        <button className="btn btn-secundario">Alterar senha</button>
      </form>
    </>
  );
}
