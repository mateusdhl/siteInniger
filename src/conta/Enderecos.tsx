import { useEffect, useState, type FormEvent } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../hooks/useAuth";
import { chamar, mensagemErro } from "../lib/api";
import { mascaraCep, somenteDigitos } from "../lib/formato";
import { useAvisos } from "../loja/contexto/contextos";

interface Endereco { id?: string; apelido: string; destinatario: string; cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string; referencia: string; principal: boolean }
const VAZIO: Endereco = { apelido: "Casa", destinatario: "", cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", referencia: "", principal: false };

export default function Enderecos() {
  const { cliente } = useAuth();
  const { avisar } = useAvisos();
  const [lista, setLista] = useState<Endereco[]>([]);
  const [edicao, setEdicao] = useState<Endereco | null>(null);

  useEffect(() => {
    if (!cliente) return;
    return onSnapshot(collection(db, "clientes", cliente.uid, "enderecos"), (s) => setLista(s.docs.map((d) => ({ ...VAZIO, ...(d.data() as Endereco), id: d.id, complemento: d.data().complemento ?? "", referencia: d.data().referencia ?? "" }))));
  }, [cliente]);

  async function buscarCep() {
    if (!edicao || somenteDigitos(edicao.cep).length !== 8) return;
    try {
      const r = await chamar<{ uf: string | null; cidade: string; bairro: string; logradouro: string }>("lojaApi", "consultarCep", { cep: somenteDigitos(edicao.cep) });
      setEdicao((e) => e && ({ ...e, uf: r.uf ?? e.uf, cidade: r.cidade || e.cidade, bairro: r.bairro || e.bairro, logradouro: r.logradouro || e.logradouro }));
    } catch { /* manual */ }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!edicao) return;
    try {
      await chamar("contaApi", "salvarEndereco", { ...edicao, cep: somenteDigitos(edicao.cep), complemento: edicao.complemento || null, referencia: edicao.referencia || null });
      setEdicao(null);
      avisar("Endereço salvo.", "sucesso");
    } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  async function remover(id: string) {
    if (!confirm("Remover este endereço?")) return;
    try { await chamar("contaApi", "removerEndereco", { id }); } catch (er) { avisar(mensagemErro(er), "erro"); }
  }

  const campo = (k: keyof Endereco, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="campo"><span>{rotulo}</span><input value={String(edicao?.[k] ?? "")} onChange={(e) => setEdicao((d) => d && ({ ...d, [k]: k === "cep" ? mascaraCep(e.target.value) : e.target.value }))} {...extra} /></label>
  );

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Endereços</h2>
        {!edicao && lista.length < 10 && <button className="btn btn-primario btn-pequeno" onClick={() => setEdicao({ ...VAZIO, destinatario: cliente?.nome ?? "" })}>Novo endereço</button>}
      </div>
      {edicao && (
        <form className="bloco" onSubmit={salvar}>
          <div className="grade-form">
            {campo("apelido", "Apelido (ex.: Casa)", { required: true, maxLength: 40 })}
            {campo("cep", "CEP", { required: true, inputMode: "numeric", onBlur: () => void buscarCep() })}
            {campo("destinatario", "Destinatário", { required: true })}
            {campo("logradouro", "Rua", { required: true })}
            {campo("numero", "Número", { required: true })}
            {campo("complemento", "Complemento")}
            {campo("bairro", "Bairro", { required: true })}
            {campo("cidade", "Cidade", { required: true })}
            {campo("uf", "UF", { required: true, maxLength: 2 })}
            {campo("referencia", "Referência")}
          </div>
          <label className="caixa-marcacao"><input type="checkbox" checked={edicao.principal} onChange={(e) => setEdicao({ ...edicao, principal: e.target.checked })} />Endereço principal</label>
          <div style={{ display: "flex", gap: 8 }}><button className="btn btn-primario">Salvar</button><button type="button" className="btn btn-secundario" onClick={() => setEdicao(null)}>Cancelar</button></div>
        </form>
      )}
      {lista.length === 0 && !edicao && <p className="texto-suave">Nenhum endereço salvo.</p>}
      <div className="cartoes">
        {lista.map((e) => (
          <div key={e.id} className="cartao">
            <strong>{e.apelido}</strong> {e.principal && <span className="etiqueta etiqueta-ok">Principal</span>}
            <p className="texto-pequeno">{e.destinatario}<br />{e.logradouro}, {e.numero}{e.complemento ? ` — ${e.complemento}` : ""}<br />{e.bairro} · {e.cidade}/{e.uf} · {mascaraCep(e.cep)}</p>
            <div style={{ display: "flex", gap: 12 }}>
              <button className="btn-link" onClick={() => setEdicao(e)}>Editar</button>
              <button className="btn-link" onClick={() => void remover(e.id!)}>Remover</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
