import { useState, type FormEvent } from "react";
export default function Newsletter() {
  const [email, setEmail] = useState(""); const [sent, setSent] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (email.trim()) setSent(true); }
  return <section className="newsletter-section" id="newsletter"><div className="newsletter-inner container-site">
    <div><span className="eyebrow">FICA PERTO</span><h2>Novidades e descobertas, com carinho.</h2><p>Receba conteúdos e novidades da INNIGER.</p></div>
    <form className="newsletter-form" onSubmit={submit}><label className="sr-only" htmlFor="newsletter-email">Seu e-mail</label>
      <input id="newsletter-email" type="email" placeholder="Seu melhor e-mail" value={email} onChange={e => { setEmail(e.target.value); setSent(false); }} required />
      <button className="button button-primary" type="submit">Quero receber</button>
      {sent && <span className="newsletter-feedback" role="status">Obrigado! Formulário pronto para integração.</span>}
    </form>
  </div></section>;
}
