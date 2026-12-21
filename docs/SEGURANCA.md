# Segurança e privacidade

## 1. Princípios

1. **O navegador não é confiável.** Preço, estoque, desconto, frete, total e status de pagamento são calculados e decididos **no backend**. O frontend envia apenas IDs e quantidades.
2. **O frontend não tem privilégio administrativo nem segredos.** Variáveis `VITE_*` são públicas. Segredos ficam no Secret Manager e só são lidos pelas Cloud Functions.
3. **Negar por padrão.** Regras do Firestore e do Storage começam negando tudo e liberam caminho a caminho.
4. **Pagamento confirmado só no servidor.** Webhook validado, consulta ao provedor ou conferência manual do Pix no painel. O retorno do navegador apenas mostra uma mensagem.
5. **Nenhum dado de cartão** passa pela Inniger (nem número, nem CVV).
6. **Mínimo de dados e discrição:** e-mails sem nomes de produtos por padrão, fatura com nome discreto, embalagem neutra.

## 2. Autenticação e autorização

| Perfil | Como é identificado | O que pode |
|---|---|---|
| Visitante | Sem login; na compra, conta **anônima** do Firebase | Navegar, cotar, comprar e acompanhar o pedido pelo código + e-mail |
| Cliente | E-mail/senha (Firebase Auth) | Área do cliente, pedidos próprios, endereços, favoritos, chamados, exclusão de conta |
| Equipe | *Custom claims* `{admin, cargo, versaoPermissoes}` **e** documento `administradores/{uid}` ativo com a mesma versão | Conforme o cargo |
| Proprietário | UID configurado em `INNIGER_SUPER_ADMIN_UID` + cargo `super_admin` | Tudo, inclusive gerenciar a equipe |

Cargos (`functions/src/config/permissoes.ts`): **Proprietário**, **Administrador** (tudo menos equipe), **Gerente** (produtos, pedidos, estoque, marketing, clientes, relatórios), **Operador** (separação, envio, estoque), **Financeiro** (relatórios, pagamentos, reembolsos), **Atendimento** (chamados, consulta de pedidos e clientes), **Auditor** (somente leitura).

Toda ação administrativa no backend verifica: autenticação → claims → documento do administrador (status e versão das permissões) → permissão específica da ação. O menu do painel esconde o que o cargo não pode usar, mas **a proteção real é no backend e nas regras**. Alterar o cargo de alguém incrementa a versão e revoga os tokens da pessoa (precisa entrar de novo).

Ações exclusivas do proprietário: criar/alterar membros da equipe. O proprietário não pode rebaixar a si mesmo.

## 3. Proteções na API

| Proteção | Onde |
|---|---|
| Validação de entrada com esquemas (zod), mensagens em português, campos desconhecidos descartados | `functions/src/api/*` |
| **App Check** obrigatório em produção (callables e endpoints HTTP antigos) | `nucleo/api.ts`, `middlewares/appCheck.ts` |
| **Limites de uso** por ação, por usuário e por IP: em memória para ações baratas e persistentes (Firestore, `limitesUso`) para ações sensíveis (criar pedido, cadastro, newsletter, exclusão de conta, exportação financeira) | `nucleo/api.ts` |
| **Idempotência** no checkout (chave por tentativa) e nos eventos de pagamento | `servicos/pedidos.ts`, `api/webhooks.ts` |
| Transações do Firestore para estoque, pedido e cupom (sem venda acima do estoque, sem uso duplo de cupom) | `servicos/estoque.ts`, `servicos/pedidos.ts` |
| Webhook com HMAC-SHA256, comparação em tempo constante e janela de tempo | `integracoes/pagamentos/mercadoPago.ts` |
| Proteção **SSRF** na importação por URL (bloqueio de IPs privados, redirecionamentos e tamanho) | `importadores/clienteHttpSeguro.ts`, `utils/validacaoUrl.ts` |
| CORS restrito às origens configuradas | `INNIGER_ORIGENS_PERMITIDAS` |
| Erros sem detalhes internos ao cliente; logs sem segredos e com dados pessoais mascarados | `utils/sanitizarAuditoria.ts` |
| Auditoria de ações administrativas (`logsAuditoria`) e de negações (`logsSeguranca`) | `services/auditoriaService.ts` |
| Limite de instâncias simultâneas por função (10 na loja, 1 a 5 nas demais), o que limita o custo em ataques | `index.ts`, `nucleo/api.ts`, `api/webhooks.ts` |
| Acompanhamento de pedido sem login responde igual para "não existe" e "e-mail errado" (não revela pedidos) | `lojaApi.acompanharPedido` |

## 4. Regras do Firestore e Storage

Resumo em `docs/MODELO_DADOS.md` (coluna "Acesso"). Pontos principais:

- `produtos` (com custo e estoque exato) **não** é público; a loja lê a projeção `catalogo`.
- O cliente só lê os próprios pedidos e chamados e só escreve em `enderecos`, `favoritos` e `carrinho` dentro de `clientes/{uid}`, com validação de formato e tamanho.
- Pedidos, pagamentos, cupons, estoque, configurações e equipe só mudam pelo backend.
- Storage: leitura pública só de imagens de produtos e banners; escrita só por administradores com a permissão certa, tipo de imagem e até 5 MB.
- As regras são cobertas por testes automatizados (`functions/test/integracao/regras.test.ts`).

## 5. Frontend e borda

- Cabeçalhos (`public/_headers`): `Content-Security-Policy` restritiva, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- Rotas privadas (`/admin`, `/minha-conta`, `/checkout`, `/carrinho`, `/pedido`) recebem `X-Robots-Tag: noindex` e `Cache-Control: no-store` no worker, e o painel insere `noindex`.
- Redirecionamento após login aceita só caminhos internos (evita *open redirect*).
- Nenhum `dangerouslySetInnerHTML` com dados de usuário; JSON-LD escapado.

## 6. Privacidade (LGPD) e conteúdo adulto

- **Aviso +18** na primeira visita, com opção de sair; declaração de maioridade obrigatória no checkout.
- **Cookies:** apenas essenciais (sessão, carrinho, segurança). Não há cookies de publicidade nem rastreamento. Banner com preferências e link permanente no rodapé.
- **Política de privacidade, termos, trocas, entrega e cookies** publicadas (`src/loja/paginas/Institucional.tsx`). ⚠️ São modelos: **revise com um advogado** antes de publicar (dados da empresa, CNPJ, encarregado/DPO, prazos).
- **Direitos do titular:** exportação dos dados em JSON e exclusão da conta pela área do cliente. Pedidos são anonimizados e mantidos pelo prazo fiscal.
- **Discrição:** não prometemos anonimato absoluto. Informamos o que é feito: embalagem neutra, e-mails sem nomes de produtos (configurável), nome discreto na fatura quando o meio de pagamento permite.
- **Sem alegações médicas** nos textos da loja; descrições de produtos são responsabilidade do cadastro e devem seguir essa regra.
- Newsletter só com consentimento explícito (caixa desmarcada por padrão), com registro de data.

## 7. Ambientes e testes

- Desenvolvimento e testes usam **somente** o projeto `demo-inniger` nos emuladores. O backend recusa iniciar com variáveis de emulador misturadas a um projeto real.
- O seed usa apenas e-mails `@example.com` e dados fictícios.
- O token simulado de App Check só é aceito com `FUNCTIONS_EMULATOR=true`, projeto `demo-inniger` e emuladores locais.
- O provedor de pagamento `simulado` só funciona no emulador.

## 8. Pendências que dependem do proprietário

1. **Trocar as senhas** expostas no backup do emulador e decidir sobre o histórico do Git (auditoria §2.1).
2. Tornar o repositório privado (recomendado).
3. Restringir a chave Web API do Firebase por domínio; excluir ou restringir o projeto antigo `inniger-web`.
4. Ativar o *enforce* do App Check após validar a produção.
5. Revisão jurídica das políticas.
6. Ativar autenticação em duas etapas nas contas Google, Cloudflare, GitHub e Mercado Pago.

## 9. Como reportar uma falha

Escreva para o e-mail de atendimento da loja com o assunto "Segurança". Não publique detalhes antes da correção.
