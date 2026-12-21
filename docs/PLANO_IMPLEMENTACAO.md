# Plano de implementação

Plano criado após a auditoria (`AUDITORIA_INNIGER.md`) e executado na branch `feature/inniger-ecommerce`. A `main` não foi alterada.

## Fases e situação

| Fase | Entregas | Situação |
|---|---|---|
| **1. Fundação** | Limpeza de código órfão e duplicado, dependências atualizadas, configuração centralizada e validada (frontend e backend), regras do Firestore/Storage reescritas (negar por padrão), emuladores no projeto `demo-inniger` | ✅ Concluída |
| **2. Backend** | Domínio puro (preços, cupons, frete, pedido, Pix); catálogo com projeções públicas; cotação; pedidos com idempotência; estoque com reserva/baixa/liberação/devolução; camada de pagamentos (Pix direto, Mercado Pago, simulado); webhook assinado; rotina agendada; e-mails; área do cliente; APIs do painel com permissão por ação; importação Miess com revisão; seed e script do proprietário | ✅ Concluída |
| **3. Frontend** | Loja (home, catálogo, busca, filtros, produto, carrinho, checkout, pedido, acompanhamento, atendimento, páginas legais, +18, cookies); área do cliente; painel completo; SEO por página; logo oficial preservada | ✅ Concluída |
| **4. Qualidade** | Testes unitários, de integração, de regras e E2E (desktop e celular); correções encontradas pelos testes | ✅ Concluída |
| **5. Lançamento** | Worker de borda (SEO, sitemap, cabeçalhos), `_headers`, `robots.txt`, `.env.example`, documentação completa, scripts de deploy | ✅ Pronto. Publicação depende do proprietário (ver `DEPLOY.md`) |

## O que depende do proprietário

1. **Segurança imediata:** trocar as senhas expostas no backup antigo do emulador (auditoria §2.1); decidir sobre limpeza do histórico do Git ou tornar o repositório privado.
2. **Firebase:**
   - plano Blaze com alerta de orçamento;
   - Auth por e-mail e anônimo;
   - domínios autorizados;
   - App Check (reCAPTCHA v3);
   - restrição da chave;
   - segredos;
   - deploy de regras, índices e functions;
   - criação do proprietário com o script.
3. **Cloudflare:** conta, projeto Pages, variáveis, domínio `innigersexshop.com.br` (nameservers no Cloudflare).
4. **Pagamentos:**
   - chave Pix e dados do recebedor;
   - para cartão, conta Mercado Pago com **confirmação por escrito** de que aceitam a categoria, credenciais e webhook.
5. **Frete:** tabela de frete no painel e, opcionalmente, token do Melhor Envio e endereço de origem.
6. **E-mail:** conta Brevo ou Resend, domínio verificado (SPF/DKIM), remetente.
7. **Jurídico:** revisão das políticas (privacidade, termos, trocas, entrega, cookies), CNPJ e dados da empresa no painel.
8. **Catálogo:** cadastrar ou importar produtos reais, fotos, preços e estoque.
9. **Publicação:** revisar e aprovar o *merge* da branch na `main` e o primeiro deploy.

## Próximas melhorias (não essenciais)

- Pix automático via PSP (ex.: Efí ou o próprio Mercado Pago) se o volume justificar.
- Avise-me quando chegar (alerta de reposição por e-mail).
- Painel com gráficos de série temporal.
- Testes E2E em WebKit (Safari).
- Busca no servidor se o catálogo passar de alguns milhares de produtos.
