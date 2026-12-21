# Deploy (produção)

Nada foi publicado automaticamente. Todos os passos abaixo são executados pelo proprietário, na ordem. Comandos que geram cobrança ou alteram serviços externos estão sinalizados.

## 0. Antes de tudo (segurança)

1. **Troque as senhas** que tenham sido usadas no backup do emulador que estava no repositório público (ver `docs/AUDITORIA_INNIGER.md` §2.1).
2. Decida se o repositório continua público. Recomendação: **privado** (Cloudflare Pages funciona com repositório privado).
3. Faça o merge de `feature/inniger-ecommerce` na `main` só depois de revisar (pull request).

## 1. Firebase (backend, banco, autenticação, arquivos)

Projeto atual em `.firebaserc`: `inniger-32ce2`.

1. **Plano Blaze** (pago por uso) é obrigatório para Cloud Functions, Secret Manager e para buckets novos do Cloud Storage. ⚠️ *Gera cobrança se ultrapassar as cotas gratuitas.* Ao ativar:
   - crie um **alerta de orçamento** (Google Cloud Console → Faturamento → Orçamentos e alertas), por exemplo R$ 50 com alertas em 50%, 90% e 100%;
   - o alerta **não bloqueia** gastos; ele avisa por e-mail.
2. **Authentication** → Métodos de login: ative **E-mail/senha** e **Anônimo** (o anônimo é usado na compra sem cadastro; se preferir não ativá-lo, desligue "Permitir compra sem cadastro" em Painel → Configurações).
3. **Authentication** → Configurações → Domínios autorizados: adicione `innigersexshop.com.br` e `www.innigersexshop.com.br`.
4. **Firestore**: crie o banco em `southamerica-east1` (modo produção). As regras do repositório substituem as padrão.
5. **Storage**: crie o bucket padrão. Para usar a cota gratuita do Cloud Storage, a região do bucket precisa ser uma das regiões "Always Free" (`us-central1`, `us-east1` ou `us-west1`); em `southamerica-east1` o armazenamento é cobrado desde o primeiro GB (valores baixos para imagens de produtos).
6. **App Check**: registre o app Web com o provedor **reCAPTCHA v3** (crie as chaves em https://www.google.com/recaptcha/admin, tipo v3, domínio `innigersexshop.com.br`). Guarde a chave de **site** para `VITE_FIREBASE_RECAPTCHA_SITE_KEY`. Depois de verificar que a loja funciona, ative a **aplicação obrigatória** (*enforce*) para Firestore, Storage e Functions.
7. Restrinja a chave Web API por referenciador HTTP (Google Cloud Console → Credenciais): `https://innigersexshop.com.br/*`, `https://*.pages.dev/*` (previews).

### Configurar e publicar o backend

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

```bash
firebase use default
```

Copie e preencha a configuração do backend (ver `docs/CONFIGURACAO_AMBIENTE.md` §4):

```bash
cp functions/.env.example functions/.env.inniger-32ce2
```

Grave os segredos (§5 do mesmo documento). Para serviços ainda não contratados, use o valor `nao_configurado`.

Crie a conta do proprietário. Sem `--confirmar` o script só mostra o que faria:

```bash
GOOGLE_CLOUD_PROJECT=inniger-32ce2 npm --prefix functions run proprietario -- --email SEU_EMAIL --nome "SEU NOME"
```

```bash
GOOGLE_CLOUD_PROJECT=inniger-32ce2 npm --prefix functions run proprietario -- --email SEU_EMAIL --nome "SEU NOME" --confirmar
```

O script usa as credenciais de aplicação padrão (rode antes `gcloud auth application-default login`). Ele imprime `INNIGER_SUPER_ADMIN_UID=...`: copie para `functions/.env.inniger-32ce2`. Depois use "Esqueci minha senha" em `/admin/login` para definir a senha.

Publique regras, índices e funções. ⚠️ *Altera o projeto de produção.*

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

```bash
firebase deploy --only functions
```

## 2. Cloudflare Pages (site)

1. Crie uma conta gratuita em https://dash.cloudflare.com e adicione o domínio `innigersexshop.com.br` (o registrador atual deve apontar os **nameservers** para a Cloudflare; isso muda o DNS do domínio).
2. *Workers & Pages* → *Create* → *Pages* → conectar ao GitHub → repositório `siteInniger`.
3. Configuração de build:
   - Branch de produção: `main`
   - Comando: `npm run build`
   - Diretório de saída: `dist`
   - Variável de ambiente de build `NODE_VERSION` = `22`
4. Variáveis (*Settings → Variables and Secrets*), todas do tipo **texto** (não são segredos):
   - todas as `VITE_*` de `docs/CONFIGURACAO_AMBIENTE.md` §3;
   - `FIREBASE_PROJECT_ID` = `inniger-32ce2` (usada pelo `_worker.js` para sitemap e metatags);
   - `SITE_URL` = `https://innigersexshop.com.br`.
5. *Custom domains*: adicione `innigersexshop.com.br` e `www.innigersexshop.com.br` (o worker redireciona `www` para o domínio principal).
6. O build falha com mensagem clara se faltar alguma variável obrigatória (validação em `vite.config.ts`).

Alternativa por linha de comando (sem integração com o GitHub):

```bash
npx wrangler login
```

```bash
npm run deploy:cloudflare
```

O que vai para o Cloudflare: `dist/` com `_worker.js` (SEO na borda, somente leitura de dados públicos), `_headers` (segurança e cache), `_routes.json` e `robots.txt`. O `vercel.json` foi removido.

## 3. Pagamentos

### Pix direto (`pix_manual`) — disponível já

Preencha `INNIGER_PIX_CHAVE`, `INNIGER_PIX_NOME_RECEBEDOR` e `INNIGER_PIX_CIDADE_RECEBEDOR`. O cliente recebe QR Code e copia-e-cola com o código do pedido no identificador. A confirmação é **manual**: no painel, abra o pedido e use "Confirmar pagamento recebido" depois de conferir o extrato. Sem taxa de gateway.

### Mercado Pago (`mercadopago`) — depende de aprovação

1. Confirme com o Mercado Pago, **por escrito**, que a conta pode vender artigos eróticos/sex shop (a política pública não trata o tema de forma explícita; ver `docs/INTEGRACOES.md`).
2. Crie a aplicação (*Checkout Pro*) e grave `MERCADOPAGO_ACCESS_TOKEN`.
3. Webhook: URL `https://southamerica-east1-inniger-32ce2.cloudfunctions.net/webhookMercadoPago`, evento **Pagamentos**. Grave a assinatura secreta em `MERCADOPAGO_WEBHOOK_SECRET`.
4. Inclua `mercadopago` em `INNIGER_PAGAMENTO_PROVEDORES` e publique as funções.
5. Faça um pedido de teste com as **credenciais de teste** antes de usar as de produção.

## 4. Frete

- Comece pela **tabela própria** (Painel → Configurações → Frete): cadastre faixas por UF/CEP, valor base, peso e prazo.
- Melhor Envio (opcional): crie a conta, gere o token, grave `MELHORENVIO_TOKEN`, preencha `INNIGER_FRETE_CEP_ORIGEM` e `INNIGER_MELHORENVIO_EMAIL_CONTATO`, use `INNIGER_MELHORENVIO_AMBIENTE=sandbox` para testar e inclua `melhorenvio` em `INNIGER_FRETE_PROVEDORES`.

## 5. E-mail

Brevo (plano gratuito com limite diário) ou Resend (plano gratuito com limite mensal). Verifique o domínio `innigersexshop.com.br` no provedor (registros SPF, DKIM e DMARC no DNS da Cloudflare), grave `EMAIL_API_KEY` e defina `INNIGER_EMAIL_PROVEDOR`.

## 6. Depois do primeiro deploy (checklist)

- [ ] `https://innigersexshop.com.br` abre, mostra o aviso +18 e o banner de cookies.
- [ ] Console do navegador sem erros de *Content-Security-Policy* (se algum domínio do Firebase for bloqueado, ajuste `public/_headers`).
- [ ] Cadastro de cliente → e-mail de verificação chega.
- [ ] Pedido de teste com Pix → aparece no painel → "Confirmar pagamento recebido" → e-mail de pagamento aprovado.
- [ ] `https://innigersexshop.com.br/sitemap.xml` lista produtos publicados.
- [ ] Ver o código-fonte de uma página de produto: título, `canonical` e JSON-LD preenchidos.
- [ ] Enviar o sitemap no Google Search Console.
- [ ] Ativar o *enforce* do App Check.
- [ ] Conferir o alerta de orçamento do Google Cloud.

## 7. Reverter

- Site: Cloudflare Pages → *Deployments* → implantação anterior → *Rollback*.
- Funções: `git checkout <commit-anterior>` e `firebase deploy --only functions`.
- Regras: idem com `firebase deploy --only firestore:rules,storage`.
