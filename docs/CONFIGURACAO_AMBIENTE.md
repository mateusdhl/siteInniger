# Configuração de ambiente

Este documento lista **todas** as variáveis, onde cada uma é cadastrada e o que acontece se faltar. Os valores reais nunca são versionados.

## 1. Visão geral: onde fica cada coisa

| Onde | O que vai lá | Público? | Arquivo de exemplo |
|---|---|---|---|
| Cloudflare Pages → *Settings → Variables and Secrets* (build) | Variáveis `VITE_*` do frontend | **Sim** (vão para o navegador) | `.env.example` |
| Cloudflare Pages → *Settings → Variables and Secrets* (runtime) | `FIREBASE_PROJECT_ID`, `SITE_URL` do worker de SEO | Não são segredos | `docs/DEPLOY.md` §4 |
| `functions/.env.<id-do-projeto>` (ex.: `functions/.env.inniger-32ce2`) | Configuração não secreta do backend (`INNIGER_*`) | Não (fica no servidor) | `functions/.env.example` |
| Google **Secret Manager** (`firebase functions:secrets:set`) | Tokens e chaves de API | **Segredo** | lista no fim de `functions/.env.example` |
| `functions/.secret.local` (só emulador, ignorado pelo Git) | Segredos falsos para o emulador | — | `functions/.secret.local.example` |

Regras invioláveis:

- Nada de segredo em variável `VITE_*`, em `.env.example`, no código ou em logs.
- O navegador **não tem** privilégio administrativo: todas as operações sensíveis passam pelas Cloud Functions, que verificam autenticação, cargo, permissão e App Check.
- Os testes usam somente o projeto `demo-inniger` (emulador). O prefixo `demo-` impede qualquer acesso a recursos reais.

## 2. Validação central (mensagens claras)

- **Frontend:** `src/config/ambiente.ts` valida tudo ao iniciar. Se algo faltar, a mensagem diz qual variável e o motivo, por exemplo `Configuração inválida (VITE_FIREBASE_PROJECT_ID): variável obrigatória ausente`.
- **Build de produção:** `vite.config.ts` falha **antes de publicar** quando roda no Cloudflare Pages (`CF_PAGES=1`) ou com `npm run build:producao`, listando as variáveis ausentes. Também recusa emuladores e projetos `demo-*` em produção.
- **Backend:** `functions/src/config/ambiente.ts` valida as variáveis `INNIGER_*` na inicialização, e `functions/src/config/firebaseAdmin.ts` impede misturar emulador e produção.

## 3. Frontend (`VITE_*`)

| Variável | Obrigatória em produção | Padrão no desenvolvimento | Onde obter |
|---|---|---|---|
| `VITE_FIREBASE_API_KEY` | Sim | `demo-api-key` | Firebase Console → Configurações do projeto → Seus apps → app Web |
| `VITE_FIREBASE_AUTH_DOMAIN` | Sim | `demo-inniger.firebaseapp.com` | idem |
| `VITE_FIREBASE_PROJECT_ID` | Sim | `demo-inniger` | idem |
| `VITE_FIREBASE_STORAGE_BUCKET` | Sim | `demo-inniger.appspot.com` | idem |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Sim | fictício | idem |
| `VITE_FIREBASE_APP_ID` | Sim | fictício | idem |
| `VITE_FIREBASE_FUNCTIONS_REGION` | Não | `southamerica-east1` | deve coincidir com `INNIGER_FUNCTIONS_REGIAO` |
| `VITE_FIREBASE_RECAPTCHA_SITE_KEY` | Sim | — | Chave de **site** do reCAPTCHA v3, registrada no App Check |
| `VITE_FIREBASE_APP_CHECK_PROVIDER` | Não | `recaptcha_v3` | `recaptcha_v3` ou `recaptcha_enterprise` |
| `VITE_FIREBASE_APP_CHECK_ENABLED` | Não (é `true`; não pode ser `false` em produção) | desligado com emulador | — |
| `VITE_SITE_URL` | Recomendada | `http://localhost:5173` | `https://innigersexshop.com.br` |
| `VITE_WHATSAPP` | Não | — | número com DDI, só dígitos |
| `VITE_API_BASE_URL` | Não | derivada | se informada, precisa bater com projeto + região |
| `VITE_API_TIMEOUT_MS` | Não | `20000` | 1000 a 60000 |
| `VITE_USE_FIREBASE_EMULATORS` | **Proibida** em produção | `true` no `npm run dev` | — |
| `VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN` | Não (só `npm run dev` contra projeto real) | — | App Check → Gerenciar tokens de depuração |

> A chave Web do Firebase (`apiKey`) **não é segredo**, mas deve ser restringida por domínio no Google Cloud Console (APIs e serviços → Credenciais).

## 4. Backend (`functions/.env.<id-do-projeto>`)

Copie `functions/.env.example` para `functions/.env.inniger-32ce2` (ou o ID do seu projeto) e preencha.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `INNIGER_APP_URL` | Sim | Origem pública da loja, sem barra final. Usada em links de e-mail e no retorno do pagamento. |
| `INNIGER_ORIGENS_PERMITIDAS` | Sim | Origens aceitas pelas APIs HTTP antigas (importação, fornecedores). |
| `INNIGER_ORIGEM_PREVIEW` | Não | Regex para previews do Cloudflare Pages. |
| `INNIGER_FUNCTIONS_REGIAO` | Sim | `southamerica-east1` (São Paulo). |
| `INNIGER_SUPER_ADMIN_UID` | Sim | UID do proprietário, impresso por `npm --prefix functions run proprietario`. |
| `INNIGER_APP_CHECK_APP_IDS` | Sim | App ID(s) do app Web aceitos pelo App Check. |
| `INNIGER_APP_CHECK_OBRIGATORIO` | Sim | `true` em produção. |
| `INNIGER_PAGAMENTO_PROVEDORES` | Sim | `pix_manual`, `mercadopago` (separados por vírgula). `simulado` só funciona no emulador. |
| `INNIGER_RESERVA_ESTOQUE_MINUTOS` | Não | Tempo de reserva do estoque aguardando pagamento (padrão 60). |
| `INNIGER_PIX_CHAVE`, `INNIGER_PIX_NOME_RECEBEDOR`, `INNIGER_PIX_CIDADE_RECEBEDOR` | Se usar `pix_manual` | Dados do recebedor do Pix (QR Code estático). |
| `INNIGER_PIX_EXPIRACAO_HORAS` | Não | Validade do pedido Pix (padrão 24). |
| `INNIGER_MP_NOME_FATURA` | Não | Nome discreto na fatura do cartão (até 13 caracteres). |
| `INNIGER_FRETE_PROVEDORES` | Sim | `tabela` e/ou `melhorenvio`. |
| `INNIGER_FRETE_CEP_ORIGEM` | Se usar Melhor Envio | CEP de postagem, 8 dígitos. |
| `INNIGER_MELHORENVIO_AMBIENTE` | Se usar Melhor Envio | `sandbox` ou `producao`. |
| `INNIGER_MELHORENVIO_EMAIL_CONTATO` | Se usar Melhor Envio | E-mail exigido no `User-Agent` da API deles. |
| `INNIGER_MELHORENVIO_SERVICOS` | Não | IDs de serviços (padrão `1,2,3,4,17`). |
| `INNIGER_EMAIL_PROVEDOR` | Sim | `brevo`, `resend` ou `console` (só registra no log). |
| `INNIGER_EMAIL_REMETENTE`, `INNIGER_EMAIL_REMETENTE_NOME` | Sim | Remetente verificado no provedor de e-mail. |
| `INNIGER_EMAIL_RESPOSTA`, `INNIGER_EMAIL_ADMIN` | Não | Endereço de resposta; destino dos alertas internos. |
| `INNIGER_APP_CHECK_SIMULACAO_LOCAL` | Não | **Somente emulador**. Nunca `true` em produção (e mesmo assim só funciona no projeto `demo-inniger`). |

## 5. Segredos (Secret Manager)

Execute na raiz, com o projeto de produção selecionado (`firebase use default`):

```bash
firebase functions:secrets:set MERCADOPAGO_ACCESS_TOKEN
```

```bash
firebase functions:secrets:set MERCADOPAGO_WEBHOOK_SECRET
```

```bash
firebase functions:secrets:set MELHORENVIO_TOKEN
```

```bash
firebase functions:secrets:set EMAIL_API_KEY
```

O comando pede o valor no terminal (não fica no histórico do shell). Para um serviço que **não** for usar, grave o valor `nao_configurado`: o backend entende que ele está desligado.

| Segredo | Onde obter |
|---|---|
| `MERCADOPAGO_ACCESS_TOKEN` | Mercado Pago → Suas integrações → aplicação → Credenciais de produção (Access Token) |
| `MERCADOPAGO_WEBHOOK_SECRET` | Mercado Pago → Suas integrações → Webhooks → "Assinatura secreta" |
| `MELHORENVIO_TOKEN` | Melhor Envio → Integrações → Permissões de acesso → Gerar token |
| `EMAIL_API_KEY` | Brevo → SMTP & API → API Keys, ou Resend → API Keys |

## 6. Desenvolvimento local (sem nenhuma conta)

Requisitos: Node 22+ e Java 25+ (o Firebase CLI 16 usado pelos emuladores recusou versões anteriores do Java no ambiente de testes).

```bash
npm install
```

```bash
npm --prefix functions install
```

```bash
cp functions/.secret.local.example functions/.secret.local
```

Em um terminal:

```bash
npm run emuladores
```

Em outro:

```bash
npm run semear
```

```bash
npm run dev
```

Abra `http://localhost:5173`. Contas locais criadas pelo seed (somente emulador): `proprietario@example.com`, `operador@example.com` e `cliente@example.com`, senha `Inniger#Local2026`. O painel fica em `/admin/login`. A interface dos emuladores fica em `http://127.0.0.1:4000`.

O arquivo `functions/.env.demo-inniger` (versionado, sem segredos) configura o backend local: pagamentos `simulado` e `pix_manual` com chave fictícia, frete por tabela e e-mail no console.

`npm run emuladores` guarda os dados em `.emuladores/` ao encerrar (ignorado pelo Git). Para começar do zero use `npm run emuladores:limpo`.
