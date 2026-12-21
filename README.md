# Inniger — loja virtual

Loja virtual da **Inniger** (produtos adultos, venda para maiores de 18 anos), em `https://innigersexshop.com.br`.

Inclui:
- loja com catálogo, busca, filtros, carrinho e checkout (login ou visitante);
- Pix direto e Mercado Pago opcional;
- frete por tabela e Melhor Envio opcional;
- área do cliente;
- painel administrativo com permissões por cargo;
- importação de produtos da Miess com revisão;
- e-mails transacionais, SEO e conformidade com a LGPD.

O custo de operação é baixo e cresce com o uso, mas não é zero (ver [`docs/CUSTOS_E_INFRAESTRUTURA.md`](docs/CUSTOS_E_INFRAESTRUTURA.md)).

## Tecnologias

- **Site:** React 19, TypeScript, Vite, React Router. Hospedagem no Cloudflare Pages, com worker de borda para SEO.
- **Backend:** Firebase (Auth, Firestore, Storage, Cloud Functions v2 em `southamerica-east1`, Node 22).
- **Testes:** Vitest, `@firebase/rules-unit-testing` e Playwright, todos nos emuladores do Firebase.

## Começando (local, sem nenhuma conta)

Requisitos: Node 22+ e Java 25+ (para os emuladores).

```bash
npm install && npm --prefix functions install
```

```bash
npm run emuladores
```

Em outro terminal, popule os dados fictícios. Isso cria produtos, categorias e as contas de teste.

```bash
npm run semear
```

```bash
npm run dev
```

- Loja: http://localhost:5173
- Painel: http://localhost:5173/admin
- Interface dos emuladores: http://localhost:4000

As contas de teste estão em [`docs/CONFIGURACAO_AMBIENTE.md`](docs/CONFIGURACAO_AMBIENTE.md). Usam apenas e-mails `@example.com` e só existem no emulador.

## Comandos

| Comando | Uso |
|---|---|
| `npm run dev` | Site em modo de desenvolvimento (usa os emuladores) |
| `npm run emuladores` / `npm run emuladores:limpo` | Emuladores com ou sem os dados salvos em `.emuladores/` |
| `npm run semear` | Popula o emulador com dados fictícios |
| `npm run verificar` | Lint, tipos, testes unitários e build |
| `npm test` / `npm run test:integracao` / `npm run test:e2e` | Testes unitários, de integração/regras e E2E |
| `npm run build:producao` | Build com validação das variáveis de produção |
| `npm run preview:cloudflare` | Simula o Cloudflare Pages (worker e cabeçalhos) localmente |
| `npm run deploy:cloudflare` | Publica o site (exige login no Wrangler; **somente após aprovação**) |

## Estrutura

```
src/
  loja/        loja pública (páginas, componentes, carrinho, contexto)
  conta/       área do cliente
  painel/      painel administrativo
  componentes/ telas de autenticação
  lib/         APIs, catálogo, SEO, formatação
  config/      variáveis do frontend validadas
  routers/     rotas
functions/
  src/api/          lojaApi, contaApi, adminApi, webhooks
  src/dominio/      regras puras (preços, cupons, frete, pedido, Pix)
  src/servicos/     catálogo, pedidos, estoque, carrinho, configuração
  src/integracoes/  pagamentos, frete, e-mail
  src/importadores/ importação por URL (Miess)
  src/scripts/      seed e criação do proprietário
  test/             unitários e integração
e2e/           testes Playwright
public/        estáticos, logo, _worker.js, _headers, robots.txt
assets-originais/  cópias originais da logo e imagens (não editar)
docs/          documentação
firestore.rules, firestore.indexes.json, storage.rules, firebase.json
```

## Documentação

| Documento | Conteúdo |
|---|---|
| [AUDITORIA_INNIGER.md](docs/AUDITORIA_INNIGER.md) | Estado inicial do repositório e problemas encontrados |
| [ARQUITETURA.md](docs/ARQUITETURA.md) | Como o sistema funciona e decisões técnicas |
| [MODELO_DADOS.md](docs/MODELO_DADOS.md) | Coleções, campos, acesso e índices |
| [SEGURANCA.md](docs/SEGURANCA.md) | Autorização, proteções, LGPD e pendências de segurança |
| [INTEGRACOES.md](docs/INTEGRACOES.md) | Pagamentos (pesquisa de gateways), frete, e-mail, importação |
| [CUSTOS_E_INFRAESTRUTURA.md](docs/CUSTOS_E_INFRAESTRUTURA.md) | Serviços usados e estimativa de custo |
| [CONFIGURACAO_AMBIENTE.md](docs/CONFIGURACAO_AMBIENTE.md) | Todas as variáveis e segredos |
| [DEPLOY.md](docs/DEPLOY.md) | Passo a passo de publicação e checklist |
| [TESTES.md](docs/TESTES.md) | Como testar e último relatório |
| [PLANO_IMPLEMENTACAO.md](docs/PLANO_IMPLEMENTACAO.md) | Fases e o que depende do proprietário |

## Identidade visual

A logo oficial é `public/inniger-logo.png`. Não altere, redesenhe ou substitua. A versão `inniger-logo.webp` e os ícones foram gerados a partir dela, sem mudar as proporções. O original está preservado em `assets-originais/`.
