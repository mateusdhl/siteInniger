# Testes

Todos os testes rodam **somente** nos emuladores do Firebase, no projeto fictício `demo-inniger`. Nenhum teste acessa um banco real, faz cobrança ou usa dados reais de clientes.

Requisitos: Node 22+, Java 25+ (para os emuladores; ver `CONFIGURACAO_AMBIENTE.md`) e, para o E2E, Chromium do Playwright (`npx playwright install chromium`, ou o binário indicado em `PLAYWRIGHT_CHROMIUM_EXECUTABLE`).

## 1. Como rodar

| Comando | O que faz |
|---|---|
| `npm run verificar` | Lint (site e functions), checagem de tipos (site e functions), testes unitários e build de produção |
| `npm test` | Testes unitários das regras de negócio (`functions/test/dominio.test.ts`) |
| `npm run test:integracao` | Sobe Auth, Firestore e Storage emulados e roda os testes de integração e de regras de segurança |
| `npm run test:e2e` | Build do site no modo `e2e`, sobe todos os emuladores, popula dados fictícios e roda o Playwright (desktop e celular) |
| `npm run build:producao` | Build com validação obrigatória das variáveis de produção (falha com a lista do que falta) |

## 2. O que é coberto

### Unitários (27)
- **Pix:** CRC16 do exemplo oficial do Banco Central, copia-e-cola com valor e txid, rejeição de valores inválidos.
- **Preços e estoque:**
  - promoção só dentro do período;
  - promoção maior ou igual ao preço é ignorada;
  - disponível = físico − reservado;
  - limite pela disponibilidade;
  - variação obrigatória;
  - itens repetidos consolidados.
- **Cupons:** percentual, valor fixo limitado, mínimo, limites global e por cliente, categoria, frete grátis, período.
- **Frete por tabela:** kg adicional, UF, dias de manuseio, frete grátis na opção mais barata, CEP → UF.
- **Pedido:** transições inválidas bloqueadas, pagamento não regride, formato dos códigos.
- **Mercado Pago:** assinatura válida aceita; adulterada, antiga ou ausente recusada; mapeamento de status.
- **Texto:** slug, busca, CPF, idade, escape de HTML.

### Integração com emulador (17)
- **Catálogo:** publicação gera a projeção pública sem custos e a entrada no índice; SKU duplicado é recusado.
- **Pedido e estoque:**
  - reserva no pedido, baixa na aprovação e notificação repetida ignorada (idempotência do webhook);
  - valor pago menor que o total não aprova o pedido;
  - mesma chave de idempotência não duplica o pedido;
  - **pedidos simultâneos não vendem acima do estoque**;
  - expiração de reservas e pagamento após a expiração;
  - frete grátis e limite de cupom por cliente;
  - cancelamento pelo cliente e máquina de estados logística;
  - Pix direto com o total correto;
  - entradas, saídas e ajustes manuais respeitam as reservas.
- **APIs:**
  - preço enviado pelo navegador é ignorado;
  - dados inválidos são recusados;
  - pedido exige login e declarações de maioridade e termos;
  - visitante anônimo não usa ações de conta;
  - claim sem registro ativo é recusada;
  - permissão verificada por ação;
  - cargo de proprietário só vale para o UID configurado.

### Regras de segurança do Firestore (11)
- Catálogo público é só leitura; `produtos` (com custos) não é público; avaliações pendentes não são públicas.
- **IDOR:**
  - o cliente só lê os próprios pedidos;
  - não cria nem altera pedidos;
  - não lê o perfil de outros;
  - favoritos e carrinho só em formato válido.
- **Administração:**
  - a permissão vem do registro ativo, não só da claim;
  - configurações e cupons são inacessíveis a clientes;
  - um cliente não se promove a administrador.

### E2E com Playwright (18 = 11 desktop + 7 celular)
- **Loja:**
  - aviso +18 bloqueia até a confirmação;
  - logo original e produtos do banco na home;
  - busca, filtro por categoria, página do produto com JSON-LD e `canonical`;
  - produto esgotado não pode ser comprado;
  - 404 amigável;
  - páginas legais.
- **Compra:**
  - carrinho recalculado no servidor, com mínimo do cupom e aplicação do desconto;
  - compra como visitante:
    - termos obrigatórios;
    - pedido criado;
    - pagamento simulado aprovado e status "Pago";
    - carrinho esvaziado.
- **Painel:**
  - rotas exigem login;
  - o proprietário vê dados reais, pedidos, produtos e equipe;
  - o operador não vê Financeiro nem Equipe.
- **Responsividade (Pixel 7):** sem rolagem horizontal em 6 rotas; menu móvel navega.

### Verificações manuais feitas
- Capturas de tela em desktop e 390 px (home, catálogo, produto, carrinho, checkout) sem erros no console.
- Worker de borda com `wrangler pages dev` contra o emulador:
  - sitemap com produtos e categorias;
  - meta tags, `canonical` e JSON-LD no HTML do produto;
  - 404 para produto inexistente;
  - `noindex` em `/minha-conta`;
  - CSP e demais cabeçalhos;
  - redirecionamento `www` → domínio.
- Todas as consultas compostas conferidas contra `firestore.indexes.json` (o emulador **não** exige índices, então isso foi revisado manualmente).

## 3. Último resultado

| Etapa | Resultado |
|---|---|
| Lint do site | 0 erros (avisos de estilo apenas) |
| Lint das functions | 0 erros (avisos de estilo apenas) |
| Tipos (site e functions) | OK |
| Unitários | 27/27 |
| Integração + regras | 28/28 |
| E2E | 18/18 |
| Build de produção | OK; sem variáveis, `build:producao` falha listando o que falta (esperado) |

## 4. O que não é testado automaticamente

Esses pontos precisam de conferência manual após o deploy (lista em `DEPLOY.md`):

- **Mercado Pago, Melhor Envio, Brevo e Resend com as APIs reais.** Os contratos estão implementados conforme a documentação oficial, mas exigem credenciais. Teste no **sandbox** do Mercado Pago antes de ativar.
- **App Check com reCAPTCHA v3 real** e **CSP** contra os domínios reais do Firebase.
- **Índices compostos em produção:** são criados pelo `firebase deploy --only firestore:indexes`; na primeira consulta, se faltar algum, o erro do Firestore traz o link para criá-lo.
- **Entrega de e-mails** (SPF/DKIM do domínio).
- **Navegadores além do Chromium** (Safari/iOS): recomenda-se um teste manual de compra.
