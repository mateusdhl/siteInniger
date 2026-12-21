import { useEffect, useState } from "react";

/* Confirmação de maioridade exibida na primeira visita.
   É uma barreira declaratória: a verificação efetiva ocorre
   na compra (declaração obrigatória + CPF no pedido). */

const CHAVE = "inniger:maioridade";

export default function AvisoIdade() {
  const [confirmado, setConfirmado] = useState(() => {
    try { return localStorage.getItem(CHAVE) === "sim"; } catch { return false; }
  });
  const [saiu, setSaiu] = useState(false);

  useEffect(() => {
    if (confirmado) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = anterior; };
  }, [confirmado]);

  if (confirmado) return null;
  return (
    <div className="modal-fundo" role="dialog" aria-modal="true" aria-labelledby="titulo-idade">
      <div className="modal">
        <img src="/inniger-logo.webp" alt="Inniger" width={138} height={44} />
        {saiu ? (
          <>
            <h2 id="titulo-idade">Conteúdo restrito</h2>
            <p className="texto-suave">Esta loja é destinada exclusivamente a maiores de 18 anos.</p>
            <div className="modal-acoes"><button className="btn btn-secundario" onClick={() => setSaiu(false)}>Voltar</button></div>
          </>
        ) : (
          <>
            <h2 id="titulo-idade">Você tem 18 anos ou mais?</h2>
            <p className="texto-suave">A Inniger vende produtos de bem-estar íntimo para adultos. Para continuar, confirme sua maioridade.</p>
            <div className="modal-acoes">
              <button className="btn btn-primario" autoFocus onClick={() => { try { localStorage.setItem(CHAVE, "sim"); } catch { /* ignorado */ } setConfirmado(true); }}>Sim, tenho 18 anos ou mais</button>
              <button className="btn btn-secundario" onClick={() => setSaiu(true)}>Não</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
