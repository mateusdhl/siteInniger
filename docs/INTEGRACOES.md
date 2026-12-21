# Integrações externas

Todas as integrações ficam **no backend** (Cloud Functions) atrás de interfaces próprias. Trocar de fornecedor significa escrever um novo adaptador, sem mexer em pedidos, estoque ou telas.

| Integração | Arquivo | Estado no código | Depende do proprietário |
|---|---|---|---|
| Pix direto (QR estático) | `functions/src/dominio/pix.ts`, `integracoes/pagamentos/provedores.ts` | Pronto e testado | Chave Pix e dados do recebedor |
| Mercado Pago Checkout Pro | `integracoes/pagamentos/mercadoPago.ts`, `api/webhooks.ts` | Pronto; testado com assinatura simulada | Conta aprovada para o segmento, credenciais, webhook |
| Pagamento simulado | `integracoes/pagamentos/provedores.ts` | Somente emulador | — |
| Frete por tabela | `dominio/frete.ts` | Pronto e testado | Cadastrar faixas no painel |
| Melhor Envio | `integracoes/frete/melhorEnvio.ts` | Pronto; **não testado contra a API real** (sem token) | Conta, token, CEP de origem |
| Consulta de CEP (ViaCEP) | `servicos/carrinho.ts` (`consultarCep`) | Pronto; gratuito, sem chave | — |
| E-mail (Brevo / Resend / console) | `integracoes/email/` | Pronto; testado no modo console | Conta, domínio verificado, chave |
| Importação Miess | `importadores/importadorMiess.ts` | Pronto (existente, mantido) | Conferir termos de uso das imagens do fornecedor |

## 1. Pagamentos

### 1.1 Camada de provedores

`ProvedorPagamento` (`integracoes/pagamentos/tipos.ts`) define: `disponivel()`, `criarCobranca()`, `consultar()`, `reembolsar()`. O pedido guarda `pagamento.provedor`, `metodo`, `status`, `referenciaExterna` e valores. Estados: `pendente`, `em_analise`, `aprovado`, `recusado`, `cancelado`, `expirado`, `reembolsado`, `estornado`.

Regras que valem para todos os provedores:

- o valor cobrado vem do pedido calculado no servidor, nunca do navegador;
- **o retorno do navegador não confirma pagamento**: a página `/pedido/:id?retorno=sucesso` só mostra uma mensagem; o status muda por webhook validado, por consulta ativa ao provedor ou por confirmação manual no painel (Pix direto);
- cada evento recebido é gravado em `eventosPagamento` com chave única (idempotência: o mesmo evento não é aplicado duas vezes);
- dados de cartão e CVV **nunca** passam pela Inniger: o cartão é digitado no ambiente do Mercado Pago.

### 1.2 Pesquisa: gateways e produtos adultos no Brasil

Resultado da pesquisa feita em 21/12/2026 (políticas públicas mudam; confirme antes de contratar):

| Provedor | O que a política pública diz | Conclusão |
|---|---|---|
| Mercado Pago (Brasil) | A página de itens proibidos foca em conteúdo ilegal (menores, sexo não consentido etc.) e propriedade intelectual; **não menciona** brinquedos eróticos de forma explícita. No marketplace Mercado Livre de outros países (AR, CO, MX), artigos eróticos são proibidos. | Possível, mas **confirme por escrito** com o comercial antes de operar. |
| Adyen | Produtos adultos: **restritos** (análise caso a caso); produtos de fetiche: **proibidos**. | Viável só para operação maior, com análise. |
| Wix Payments | Produtos adultos **proibidos**. | Não usar. |
| PagBank, Asaas, Pagar.me | Não foi encontrada política pública específica sobre o segmento. | Perguntar ao comercial; costuma ser decidido caso a caso. |
| PayU | Já atendeu grande sex shop brasileira (caso público de 2015). | Alternativa a consultar. |
| Pix direto (sem gateway) | Transferência para a conta da empresa; sem análise de segmento pelo gateway. | **Padrão adotado** para começar: custo zero de gateway, confirmação manual. |

Fontes consultadas: central de ajuda do Mercado Pago (itens proibidos), lista de produtos restritos e proibidos da Adyen, política do Wix Payments, notícia sobre a parceria Loja do Prazer + PayU (Baguete, 2015) e políticas de plataformas brasileiras (Nuvemshop permite brinquedos e vestuário erótico, proíbe pornografia).

**Decisão:** a loja nasce com **Pix direto** (funciona sem aprovação de terceiros) e com o **Mercado Pago** pronto para ser ligado assim que a conta for aprovada para o segmento. Se o Mercado Pago recusar, outro gateway entra como novo adaptador em `integracoes/pagamentos/`.

### 1.3 Webhook do Mercado Pago

- Endpoint: `webhookMercadoPago` (região `southamerica-east1`).
- Validação: cabeçalho `x-signature` (HMAC-SHA256 com `MERCADOPAGO_WEBHOOK_SECRET`, comparação em tempo constante) e janela de tempo do `ts`.
- Após validar, o backend **consulta o pagamento na API** do Mercado Pago (não confia no corpo da notificação) e aplica a transição de estado em transação.
- A rotina agendada `rotinaLoja` (a cada 30 minutos) expira pedidos não pagos, libera o estoque reservado e limpa registros técnicos vencidos.

## 2. Frete

- **Tabela própria** (padrão): faixas por UF e/ou intervalo de CEP, valor base, peso incluído, valor por kg adicional e prazo. Frete grátis acima de um valor, opcionalmente por UF. Retirada no local opcional.
- **Melhor Envio**: cotação pela API (`/api/v2/me/shipment/calculate`) com as dimensões e o peso dos itens. Se a API falhar, a tabela continua respondendo.
- **Rastreio**: no envio, o painel registra transportadora e código; para Correios o link de rastreio é gerado automaticamente. O cliente vê o rastreio em "Meus pedidos" e na página de acompanhamento.
- **Discrição**: a página de entrega e os e-mails informam embalagem neutra, sem marca nem descrição do conteúdo.

## 3. E-mails transacionais

Eventos enviados ao cliente: pedido recebido (com instruções de pagamento), pagamento confirmado, pedido enviado (com rastreio), pedido entregue, pedido cancelado (inclui pagamento recusado, cancelado ou não feito no prazo), reembolso processado e resposta do atendimento. Recuperação de senha e verificação de e-mail são enviadas pelo Firebase Authentication (modelos editáveis no Console).

Alertas internos para `INNIGER_EMAIL_ADMIN` (sem dados do cliente, só código e link do painel): novo pedido pago, cancelamento solicitado e novo chamado de atendimento. Estoque baixo aparece na visão geral do painel e na tela de estoque (sem e-mail, para não gerar volume).

Discrição: por padrão os e-mails **não listam os nomes dos produtos** (configurável em Painel → Configurações). O assunto nunca cita produtos.

| Provedor | Plano gratuito (verificar no site) | Observação |
|---|---|---|
| Brevo | cerca de 300 e-mails/dia | Recomendado para começar |
| Resend | cerca de 3.000 e-mails/mês, 100/dia | Alternativa |
| console | — | Só registra no log (desenvolvimento) |

## 4. Importação de produtos (Miess)

Fluxo: URL → coleta (cliente HTTP com proteção contra SSRF e limite de tamanho) → extração (JSON-LD, Open Graph, HTML, regras específicas da Miess) → validação → revisão no painel → preço de venda e margem → confirmação → **rascunho**. A publicação é sempre um ato separado do administrador; nada é publicado automaticamente. As imagens aprovadas são copiadas para o Storage da loja.

## 5. Firestore REST no worker do Cloudflare

`public/_worker.js` lê **somente** coleções com leitura pública (`catalogo`, `catalogoIndice`, `publico/vitrine`) para montar o sitemap e as metatags. Não usa chaves nem contas de serviço.
