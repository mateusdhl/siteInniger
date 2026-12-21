# Arquitetura

## 1. Visão geral

```
Navegador (React SPA)
   │  leitura pública direta (catálogo, vitrine)  ──────────────►  Firestore (regras: só leitura pública)
   │  ações (cotar, pedir, conta, painel)  ── App Check ──►  Cloud Functions (southamerica-east1)
   │                                                              │  Admin SDK (único que escreve dados sensíveis)
   │                                                              ├──► Firestore / Storage / Auth
   │                                                              ├──► Mercado Pago (opcional) ◄── webhook assinado
   │                                                              ├──► Melhor Envio (opcional)
   │                                                              └──► Brevo / Resend (e-mail)
   ▼
Cloudflare Pages (arquivos estáticos + _worker.js: SEO das páginas de produto/categoria, sitemap, cabeçalhos)
```

- **Hospedagem:** Cloudflare Pages (plano gratuito, uso comercial permitido, CDN e TLS incluídos).
- **Backend:** Firebase (Auth, Firestore, Storage, Cloud Functions v2 em `southamerica-east1`, Node 22).
- **Sem servidor próprio.** Escala a zero; o custo cresce com o uso (ver `CUSTOS_E_INFRAESTRUTURA.md`).

## 2. Frontend (`src/`)

| Pasta | Conteúdo |
|---|---|
| `routers/Router.tsx` | Todas as rotas, com carregamento sob demanda (`lazy`) e proteção por login/permissão |
| `loja/` | Loja pública: layout, cabeçalho, rodapé, aviso +18, cookies, carrinho (gaveta e página), catálogo, produto, checkout, pedido, acompanhamento, atendimento, páginas institucionais |
| `loja/contexto/` | Provedores: dados da vitrine, carrinho (persistido no `localStorage` e sincronizado com a conta), avisos |
| `conta/` | Área do cliente: resumo, pedidos, endereços, favoritos, chamados, dados, privacidade (exportar e excluir conta) |
| `painel/` | Painel administrativo: visão geral, produtos (editor e importação), pedidos, clientes, atendimento, categorias, estoque, avaliações, marketing, financeiro, configurações, equipe |
| `componentes/auth/` | Telas de login, cadastro, recuperação e verificação de e-mail (cliente e administrador) |
| `contexts/` | Sessão do Firebase Auth e claims |
| `lib/` | Chamadas às APIs (`api.ts`), leitura do catálogo (`catalogo.ts`), formatação, SEO por página e Storage sob demanda |
| `services/` | Cliente HTTP dos endpoints legados (importação e fornecedores) |
| `config/` | Leitura e validação das variáveis `VITE_*` |

Estilos: `loja/loja.css` e `painel/painel.css` (CSS próprio, leve). Tailwind só nas telas de autenticação herdadas.

Divisão do bundle (Vite/rolldown): `react` (vendor), `firebase` (vendor), `firebase-storage` (só no painel) e um *chunk* por página.

## 3. Backend (`functions/src/`)

| Pasta | Conteúdo |
|---|---|
| `api/lojaApi.ts` | Ações públicas: cotar carrinho, consultar CEP, formas de pagamento, criar e pagar pedido, acompanhar pedido, simular pagamento (só no emulador), newsletter, avaliações |
| `api/contaApi.ts` | Ações do cliente logado: perfil, pedidos, cancelamento, endereços, chamados, exportar dados, excluir conta |
| `api/adminApi.ts` | Ações do painel, cada uma com a permissão exigida |
| `api/webhooks.ts` | `webhookMercadoPago` e a rotina agendada `rotinaLoja` (a cada 30 min) |
| `nucleo/api.ts` | Fábrica das APIs agrupadas: validação, App Check, CORS, limites de uso, autorização e erros |
| `dominio/` | Regras puras e testáveis: preços, cupons, frete por tabela, máquina de estados do pedido, Pix (BR Code), texto |
| `servicos/` | Casos de uso com Firestore: catálogo (projeções públicas), carrinho/cotação, pedidos, estoque, produtos, configuração da loja |
| `integracoes/` | Pagamentos (camada de provedores: `pix_manual`, `mercadopago`, `simulado`), frete (Melhor Envio) e e-mail (Brevo, Resend ou registro em log) |
| `importadores/` | Importação por URL (genérico e Miess), com cliente HTTP protegido contra SSRF |
| `endpoints/`, `middlewares/`, `services/` | Endpoints HTTP herdados (verificação de administrador, importação, fornecedores), mantidos e protegidos |
| `config/` | Variáveis de ambiente validadas, Firebase Admin e matriz de permissões |
| `scripts/` | Seed do emulador e criação do proprietário |

### APIs agrupadas

O frontend chama três *callables* (`lojaApi`, `contaApi`, `adminApi`) com `{acao, dados}`. Agrupar reduz o número de funções implantadas, o tempo de *cold start* e o custo. Cada ação declara:

- esquema zod de entrada;
- se exige login, conta completa ou permissão administrativa;
- limite de uso.

### Projeções do catálogo

`produtos` é interno (custo, margem, fornecedor, estoque exato). Ao publicar, o backend grava:

- `catalogo/{id}`: dados públicos e disponibilidade;
- `catalogoIndice/parte-N`: índice compacto para busca, filtros e ordenação no navegador com poucas leituras;
- `publico/vitrine`: categorias, banners e configurações públicas.

Assim, a listagem da loja custa **1 a 3 leituras** em vez de uma por produto.

### Fluxo de compra

1. O carrinho guarda apenas `{produtoId, variacaoId, quantidade}`.
2. `cotar` recalcula preços, promoções, estoque, cupom e frete no servidor.
3. `criarPedido` repete a cotação dentro de uma transação, reserva o estoque, consome o cupom e grava o pedido. A chave de idempotência impede duplicidade.
4. O provedor de pagamento cria a cobrança: Pix copia-e-cola ou link do Mercado Pago.
5. A confirmação chega pelo webhook (validado e com consulta à API do provedor) ou pela confirmação manual do Pix no painel. O estoque é baixado e os e-mails são enviados.
6. A rotina agendada expira pedidos não pagos e libera as reservas.

## 4. Borda (`public/_worker.js`)

Worker do Cloudflare Pages:

- `/produto/:slug` e `/categoria/:slug`: lê o Firestore público pela API REST e injeta título, descrição, Open Graph, `canonical` e JSON-LD no HTML. Responde 404 com `noindex` quando o produto não existe.
- `/sitemap.xml`: gerado a partir do índice do catálogo.
- `www` → domínio principal (301); `noindex` e `no-store` nas rotas privadas.
- Cache de borda de 10 minutos. Em qualquer erro, serve a SPA normal.

## 5. Decisões

| Decisão | Motivo |
|---|---|
| Manter Firebase | Já usado no projeto, plano gratuito generoso, Auth/Firestore/Functions integrados |
| Cloudflare Pages em vez de Vercel | Plano gratuito permite uso comercial; *worker* para SEO sem custo |
| Pix direto como meio padrão | Sem intermediador (não depende de aprovação de gateway para produtos adultos) e sem taxa; conferência manual no painel |
| Mercado Pago opcional | Cartão e Pix automático, mas depende de confirmação da política para produtos adultos |
| Frete por tabela + Melhor Envio opcional | Funciona sem contrato; cotação real quando houver token |
| Índice compacto do catálogo | Menos leituras do Firestore = custo perto de zero |
| Sem Algolia ou busca paga | Busca no navegador sobre o índice cobre catálogos de alguns milhares de itens |
