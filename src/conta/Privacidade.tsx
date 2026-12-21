import { useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { auth } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { chamar, mensagemErro } from "../lib/api";
import { useAvisos } from "../loja/contexto/contextos";

export default function Privacidade() {
  const { cliente, logout } = useAuth();
  const { avisar } = useAvisos();
  const [exportando, setExportando] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [excluindo, setExcluindo] = useState(false);

  async function exportar() {
    setExportando(true);
    try {
      const dados = await chamar("contaApi", "exportarDados", {});
      const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `inniger-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { avisar(mensagemErro(e), "erro"); } finally { setExportando(false); }
  }

  async function excluir() {
    if (!auth.currentUser || !cliente?.email) return;
    setExcluindo(true);
    try {
      // Exige autenticação recente (o backend recusa sessões com mais de 10 minutos).
      await reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(cliente.email, senha));
      await chamar("contaApi", "excluirConta", { confirmacao: "EXCLUIR" });
      await logout();
      localStorage.removeItem("inniger:carrinho");
      location.assign("/");
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? "";
      avisar(codigo.startsWith("auth/") ? "Senha incorreta." : mensagemErro(e), "erro");
    } finally { setExcluindo(false); }
  }

  return (
    <>
      <section className="bloco">
        <h2>Baixar meus dados</h2>
        <p className="texto-suave">Gera um arquivo com seus dados de cadastro, endereços, pedidos e chamados (portabilidade, art. 18 da LGPD).</p>
        <button className="btn btn-secundario" onClick={() => void exportar()} disabled={exportando}>{exportando ? "Gerando…" : "Baixar arquivo"}</button>
      </section>
      <section className="bloco">
        <h2>Excluir minha conta</h2>
        <p className="texto-suave">Seus dados de cadastro, endereços, favoritos e carrinho serão apagados e o acesso será encerrado. Pedidos já realizados são mantidos de forma anonimizada pelo prazo exigido pela legislação fiscal. Esta ação não pode ser desfeita.</p>
        <div className="grade-form">
          <label className="campo"><span>Senha atual</span><input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
          <label className="campo"><span>Digite EXCLUIR para confirmar</span><input value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} /></label>
        </div>
        <button className="btn btn-perigo" disabled={excluindo || confirmacao !== "EXCLUIR" || !senha} onClick={() => void excluir()}>{excluindo ? "Excluindo…" : "Excluir conta definitivamente"}</button>
      </section>
    </>
  );
}
