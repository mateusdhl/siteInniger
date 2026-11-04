import { FiPackage, FiHeart, FiShield } from "react-icons/fi";
const items = [
  { icon: <FiPackage />, title: "Discrição em cada entrega", text: "Privacidade e cuidado do pedido até a sua porta." },
  { icon: <FiHeart />, title: "Acolhimento sem julgamentos", text: "Um espaço inclusivo para diferentes corpos e histórias." },
  { icon: <FiShield />, title: "Compra com segurança", text: "Uma experiência simples, transparente e protegida." },
];
export default function Benefits() {
  return <section className="benefits-section container-site" aria-label="Benefícios da loja">
    {items.map(item => <article className="benefit-item" key={item.title}><span className="benefit-icon">{item.icon}</span><div><h2>{item.title}</h2><p>{item.text}</p></div></article>)}
  </section>;
}
