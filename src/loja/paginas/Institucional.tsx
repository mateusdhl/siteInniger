import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useLoja } from "../contexto/contextos";
import { useSeo } from "../../lib/seo";
import { reais } from "../../lib/formato";
import { abrirPreferenciasCookies } from "../componentes/BannerCookies";

/* Textos-base institucionais e legais. Devem ser revisados
   pelo proprietário (de preferência com assessoria jurídica)
   antes da publicação — ver docs/SEGURANCA.md (LGPD). */

export type PaginaInstitucional = "privacidade" | "termos" | "cookies" | "trocas" | "entrega" | "sobre";

const ATUALIZADO_EM = "21/12/2026";

function Controlador() {
  const { vitrine } = useLoja();
  const l = vitrine?.loja;
  return (
    <p>
      Controladora dos dados: <strong>{l?.razaoSocial ?? "Inniger"}</strong>{l?.cnpj ? `, CNPJ ${l.cnpj}` : ""}{l?.endereco ? `, ${l.endereco}` : ""}.
      {" "}Contato para assuntos de privacidade e do encarregado (DPO): {l?.emailAtendimento ? <a className="btn-link" href={`mailto:${l.emailAtendimento}`}>{l.emailAtendimento}</a> : "pelo canal de atendimento da loja"}.
    </p>
  );
}

function Privacidade() {
  return (
    <>
      <p>Esta política explica como tratamos dados pessoais conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018 — LGPD). Sabemos que a compra de produtos íntimos exige cuidado especial e adotamos a discrição como padrão.</p>
      <Controlador />
      <h2>Dados que coletamos</h2>
      <ul>
        <li><strong>Cadastro e compra:</strong> nome, e-mail, telefone, CPF, data de nascimento (opcional), endereço de entrega.</li>
        <li><strong>Pedido:</strong> itens comprados, valores, forma de pagamento escolhida, status, rastreio e histórico de atendimento.</li>
        <li><strong>Pagamento:</strong> não recebemos nem armazenamos número de cartão ou código de segurança. Esses dados são informados diretamente ao intermediador de pagamento.</li>
        <li><strong>Técnicos e de segurança:</strong> identificadores de sessão, endereço IP (guardado de forma resumida/criptografada para prevenção de fraude e limite de tentativas) e verificações anti-robô.</li>
      </ul>
      <h2>Para que usamos (finalidades e bases legais)</h2>
      <ul>
        <li>Processar e entregar pedidos, emitir documentos fiscais e prestar atendimento — <em>execução de contrato</em> e <em>cumprimento de obrigação legal</em>.</li>
        <li>Prevenir fraudes e proteger a loja e você — <em>legítimo interesse</em> e <em>proteção do crédito</em>.</li>
        <li>Enviar novidades e ofertas por e-mail — somente com seu <em>consentimento</em>, que pode ser retirado a qualquer momento.</li>
        <li>Confirmar maioridade — exigência para a venda de produtos adultos.</li>
      </ul>
      <h2>Discrição</h2>
      <p>Os e-mails transacionais usam assuntos neutros e, por padrão, não listam os itens do pedido. A embalagem é neutra. Ainda assim, nenhuma loja consegue garantir anonimato absoluto: transportadoras, bancos e intermediadores de pagamento recebem as informações necessárias para prestar seus serviços.</p>
      <h2>Com quem compartilhamos</h2>
      <ul>
        <li>Infraestrutura em nuvem (Google Firebase/Google Cloud) para hospedagem e banco de dados.</li>
        <li>Intermediadores de pagamento (por exemplo, Mercado Pago) e instituições financeiras, quando você escolhe esses meios.</li>
        <li>Transportadoras e plataformas de frete, apenas com os dados necessários para a entrega.</li>
        <li>Provedor de envio de e-mails transacionais.</li>
        <li>Autoridades, quando exigido por lei ou ordem judicial.</li>
      </ul>
      <p>Não vendemos seus dados. Alguns desses fornecedores podem processar dados fora do Brasil, com salvaguardas contratuais previstas na LGPD.</p>
      <h2>Por quanto tempo guardamos</h2>
      <p>Dados de pedidos e fiscais são mantidos pelo prazo exigido pela legislação fiscal e de defesa do consumidor (em geral, 5 anos). Dados de conta ficam enquanto ela existir. Registros técnicos temporários são apagados automaticamente.</p>
      <h2>Seus direitos</h2>
      <p>Você pode confirmar a existência de tratamento, acessar, corrigir, solicitar portabilidade, revogar consentimentos e pedir a exclusão. Na sua conta há opções para <strong>baixar seus dados</strong> e <strong>excluir a conta</strong>. Pedidos já realizados são mantidos de forma anonimizada quando a lei exigir a guarda.</p>
      <h2>Segurança</h2>
      <p>Usamos conexão criptografada (HTTPS), controle de acesso por perfil para a equipe, registros de auditoria e regras de segurança no banco de dados. Comunicaremos incidentes relevantes conforme a LGPD.</p>
      <h2>Menores de idade</h2>
      <p>A loja é destinada exclusivamente a maiores de 18 anos. Não coletamos intencionalmente dados de menores.</p>
      <h2>Cookies</h2>
      <p>Veja a <Link className="btn-link" to="/cookies">Política de cookies</Link>.</p>
    </>
  );
}

function Termos() {
  const { vitrine } = useLoja();
  return (
    <>
      <p>Ao usar a loja Inniger você concorda com estes termos. Leia também a <Link className="btn-link" to="/privacidade">Política de Privacidade</Link>.</p>
      <Controlador />
      <h2>Público</h2>
      <p>O site e os produtos são destinados exclusivamente a maiores de 18 anos. Ao comprar, você declara ter 18 anos ou mais. Podemos cancelar pedidos com indícios de compra por menores.</p>
      <h2>Produtos e informações</h2>
      <p>As descrições são fornecidas pelos fabricantes. Imagens são ilustrativas. Os produtos não substituem orientação médica e não fazemos promessas de efeitos terapêuticos. Siga as instruções e precauções de cada produto.</p>
      <h2>Preços, estoque e pedido</h2>
      <p>Os preços e a disponibilidade são confirmados no momento do pedido. O estoque fica reservado por tempo limitado enquanto aguardamos o pagamento; após esse prazo, pedidos não pagos são cancelados automaticamente.{vitrine?.pedidoMinimoCentavos ? ` Pedido mínimo: ${reais(vitrine.pedidoMinimoCentavos)}.` : ""}</p>
      <h2>Pagamento</h2>
      <p>O pedido é confirmado somente após a aprovação do pagamento pelo meio escolhido. Não armazenamos dados de cartão.</p>
      <h2>Cancelamento</h2>
      <p>Você pode solicitar o cancelamento pela sua conta enquanto o pedido não for enviado. Pagamentos aprovados de pedidos cancelados são estornados pelo mesmo meio.</p>
      <h2>Conta</h2>
      <p>Você é responsável pela confidencialidade da sua senha. Podemos bloquear contas usadas para fraude, mediante registro do motivo.</p>
      <h2>Foro</h2>
      <p>Aplica-se a legislação brasileira, em especial o Código de Defesa do Consumidor.</p>
    </>
  );
}

function Cookies() {
  return (
    <>
      <p>Cookies e tecnologias semelhantes (como o armazenamento local do navegador) são pequenos arquivos usados para o funcionamento do site.</p>
      <h2>O que usamos hoje</h2>
      <ul>
        <li><strong>Essenciais:</strong> manter a sessão de login, guardar o carrinho e suas preferências (inclusive a confirmação de maioridade e esta escolha de cookies).</li>
        <li><strong>Segurança:</strong> verificação anti-robô (Google reCAPTCHA via Firebase App Check), que pode usar cookies próprios do Google para distinguir pessoas de robôs.</li>
      </ul>
      <p>Não usamos cookies de publicidade nem compartilhamos sua navegação com redes de anúncios. Caso passemos a medir audiência, isso dependerá do seu consentimento.</p>
      <p><button type="button" className="btn btn-secundario" onClick={abrirPreferenciasCookies}>Alterar preferências de cookies</button></p>
    </>
  );
}

function Trocas() {
  return (
    <>
      <h2>Direito de arrependimento</h2>
      <p>Compras feitas pela internet podem ser desistidas em até <strong>7 dias corridos</strong> a partir do recebimento (art. 49 do Código de Defesa do Consumidor). Solicite pela sua conta (“Atendimento”) informando o código do pedido. Por se tratar de produtos de uso íntimo, pedimos que o item seja devolvido sem uso, na embalagem original, para que possamos avaliar o caso com segurança e higiene.</p>
      <h2>Produto com defeito</h2>
      <p>Se o produto apresentar defeito, você tem até 30 dias (não duráveis) ou 90 dias (duráveis) para reclamar, conforme o art. 26 do CDC. Analisamos e oferecemos reparo, troca ou reembolso, conforme a lei.</p>
      <h2>Como devolver</h2>
      <ol>
        <li>Abra um chamado na sua conta ou fale com o atendimento.</li>
        <li>Enviaremos as instruções de postagem. Nos casos de arrependimento ou defeito, o frete de devolução é por nossa conta.</li>
        <li>Após o recebimento e a conferência, o reembolso é feito pelo mesmo meio de pagamento.</li>
      </ol>
    </>
  );
}

function Entrega() {
  const { vitrine } = useLoja();
  return (
    <>
      <h2>Embalagem discreta</h2>
      <p>Todos os pedidos saem em embalagem neutra, sem logotipo e sem descrição do conteúdo. O remetente aparece de forma discreta.</p>
      <h2>Prazos e valores</h2>
      <p>O valor e o prazo do frete são calculados no carrinho a partir do CEP. O prazo começa a contar após a confirmação do pagamento e a postagem.{vitrine?.frete.freteGratisAcimaCentavos ? ` Frete grátis acima de ${reais(vitrine.frete.freteGratisAcimaCentavos)} nas regiões participantes.` : ""}</p>
      {vitrine?.frete.retirada && <p>Também é possível combinar a retirada, quando disponível para o seu CEP.</p>}
      <h2>Rastreamento</h2>
      <p>Quando o pedido é enviado, você recebe o código de rastreio por e-mail e ele aparece em “Meus pedidos”.</p>
      <h2>Ausência no endereço</h2>
      <p>Se a entrega não for concluída, siga as orientações da transportadora. Caso o pedido retorne para a loja, entraremos em contato para combinar um novo envio.</p>
    </>
  );
}

function Sobre() {
  return (
    <>
      <p>A Inniger nasceu para tornar o bem-estar íntimo mais acessível, informado e livre de julgamentos. Selecionamos produtos de fornecedores conhecidos, com informações claras e entrega discreta.</p>
      <p>Acreditamos que cuidar de si também é um ato de liberdade — e que privacidade é parte do respeito com quem compra.</p>
      <p><Link className="btn btn-primario" to="/produtos">Conheça os produtos</Link></p>
    </>
  );
}

const PAGINAS: Record<PaginaInstitucional, { titulo: string; descricao: string; conteudo: () => ReactNode; legal: boolean }> = {
  privacidade: { titulo: "Política de privacidade", descricao: "Como a Inniger trata seus dados pessoais conforme a LGPD.", conteudo: Privacidade, legal: true },
  termos: { titulo: "Termos de uso", descricao: "Condições de uso e de compra na loja Inniger.", conteudo: Termos, legal: true },
  cookies: { titulo: "Política de cookies", descricao: "Quais cookies a Inniger usa e como alterar suas preferências.", conteudo: Cookies, legal: true },
  trocas: { titulo: "Trocas e devoluções", descricao: "Arrependimento, defeitos e como devolver um produto.", conteudo: Trocas, legal: true },
  entrega: { titulo: "Entrega e embalagem discreta", descricao: "Prazos, frete, rastreio e embalagem neutra.", conteudo: Entrega, legal: false },
  sobre: { titulo: "Sobre a Inniger", descricao: "Bem-estar íntimo com respeito, informação e discrição.", conteudo: Sobre, legal: false },
};

export default function Institucional({ pagina }: { pagina: PaginaInstitucional }) {
  const dados = PAGINAS[pagina];
  const Conteudo = dados.conteudo;
  useSeo({ titulo: dados.titulo, descricao: dados.descricao });
  return (
    <article className="pagina-estreita texto-legal">
      <h1>{dados.titulo}</h1>
      {dados.legal && <p className="texto-pequeno texto-suave">Última atualização: {ATUALIZADO_EM}</p>}
      <Conteudo />
    </article>
  );
}
