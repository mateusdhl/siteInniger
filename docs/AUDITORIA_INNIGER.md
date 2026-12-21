# Auditoria do repositório Inniger

- **Data da auditoria:** 21/12/2026
- **Branch auditada:** `main` (commit `2382d6a`)
- **Branch de trabalho:** `feature/inniger-ecommerce`
- **Escopo:** todo o repositório `mateusdhl/siteInniger` (frontend, backend, Firebase, configuração, dados versionados e histórico Git)

> Este relatório não reproduz e-mails, senhas, hashes ou outros dados pessoais encontrados no repositório. Os achados são descritos de forma que permitam a correção sem expor as informações.

---

## 1. Resumo executivo

O repositório tinha uma **base técnica bem cuidada em segurança, mas pouca funcionalidade de comércio eletrônico**. Antes desta etapa:

| Área | Situação real encontrada |
|---|---|
| Autenticação de clientes (cadastro, login, verificação de e-mail, recuperação de senha) | **Funcional** (Firebase Auth + telas prontas) |
| Autenticação administrativa (claims + registro `administradores/{uid}` + UID do proprietário) | **Funcional**, com verificação no backend |
| Cadastro manual de produtos (`cadastrarProduto`) | **Parcial**: cria rascunho em `produtos`, sem edição, publicação, imagens ou catálogo público |
| Importação de produtos por URL (genérico + Miess) | **Funcional no backend**, com proteção SSRF; revisão e confirmação geram rascunho |
| Gestão de fornecedores (`functions/functions/src`) | **Não implantável** (código órfão, ver §3.1) |
| Página inicial | **Apenas visual**: categorias e produtos fixos no código, newsletter sem envio, links `#` sem destino |
| Catálogo, busca, página de produto | **Inexistentes** |
| Carrinho, checkout, pedidos, pagamentos, frete, cupons | **Inexistentes** (o ícone do carrinho mostrava a contagem fixa `1`) |
| Área do cliente | **Parcial**: dados básicos e troca de senha; sem endereços, pedidos, favoritos |
| Painel administrativo | **Parcial/visual**: menu e indicadores sem dados reais; rotas "em desenvolvimento" |
| Estoque, financeiro, marketing, clientes no admin | **Inexistentes** |
| Políticas legais (privacidade, termos, trocas, entrega), aviso +18 | **Inexistentes** |
| SEO (título, meta, sitemap, robots, Open Graph, dados estruturados) | **Inexistente** (título da página era `projetos`, favicon inexistente) |
| Testes automatizados | **Nenhum** |
| Documentação | README padrão do template Vite |

Conclusão: o projeto estava **longe de um e-commerce operável**. A fundação de autenticação, autorização e importação foi aproveitada; o domínio de comércio (catálogo público, carrinho, checkout, pedidos, pagamentos, frete, estoque, painel e conta do cliente) foi implementado nesta etapa.

---

## 2. Achados críticos de segurança e privacidade

### 2.1 [CRÍTICO] Backup do emulador com senhas em texto puro e e-mails reais em repositório público

- **Local:** `inniger-emulator-backup/auth_export/accounts.json` (e o restante da pasta `inniger-emulator-backup/`).
- **Origem:** exportação do Firebase Auth Emulator (`firebase emulators:export`), projeto `demo-inniger`, versão 15.37.0 do CLI. Foi incluída no commit `2382d6a` ("chore: estrutura inicial da Inniger").
- **O que foi encontrado:** dois usuários de teste. **Não são dados puramente sintéticos**: os dois registros usam endereços de e-mail com formato de contas reais de provedores públicos (um deles aparenta ser do proprietário do projeto, com perfil administrativo). O campo `passwordHash` **não é um hash real**: o Auth Emulator grava no formato `fakeHash:salt=…:password=…`, ou seja, **a senha usada no emulador está legível em texto puro**.
- **Agravante:** o repositório GitHub é **público** (verificado via API em 21/12/2026).
- **Impacto:** se as senhas usadas no emulador forem reutilizadas em qualquer serviço real (e-mail, Firebase de produção, GitHub, bancos), essas contas estão expostas. Os e-mails também ficam publicamente associados ao projeto.
- **Ações executadas nesta branch:** a pasta foi removida do controle de versão em `feature/inniger-ecommerce` e adicionada ao `.gitignore` (padrões `inniger-emulator-backup/` e `*-emulator-backup/`). **O histórico não foi reescrito** e nada foi removido remotamente, conforme as regras do projeto.
- **Ações que dependem do proprietário (urgente):**
  1. Trocar imediatamente, em qualquer serviço real, as senhas que tenham sido usadas no emulador.
  2. Decidir sobre a limpeza do histórico (ex.: `git filter-repo --path inniger-emulator-backup --invert-paths` seguido de push forçado) **ou** tornar o repositório privado. Ambas são operações que exigem autorização expressa. Considere que clones e caches públicos já podem ter copiado o conteúdo; por isso a troca de senha é a medida efetiva.
  3. Nos próximos testes locais, usar somente e-mails fictícios (ex.: `@example.com`); o seed criado nesta etapa já segue essa regra.

### 2.2 [ALTO] Validações de ambiente local comentadas no Admin SDK

- **Local:** `functions/src/config/firebaseAdmin.ts`, função `validarAmbienteLocal()`.
- As verificações que impediam configuração de emulador em produção e conflito de `projectId` estavam **comentadas** (com comentários `/*` aninhados sem fechamento correto, o que torna o código difícil de ler e manter).
- **Impacto:** uma variável de emulador definida por engano poderia levar o backend a operar em modo local sem alerta.
- **Correção:** validação reescrita e reativada, com mensagens claras.

### 2.3 [MÉDIO] Chave de API Firebase de outro projeto no histórico

- Commits antigos (anteriores a `2382d6a`) contêm `src/firebase.ts` com configuração fixa do projeto `inniger-web`, incluindo a chave Web API.
- Chaves Web do Firebase **não são segredos** (ficam públicas em qualquer site), mas devem ser **restritas por domínio** no Google Cloud Console. Se o projeto `inniger-web` não for mais usado, recomenda-se excluí-lo ou restringir a chave.
- Nenhum segredo privado (service account, tokens de pagamento, chaves privadas) foi encontrado no histórico ou nos ZIPs versionados.

### 2.4 [MÉDIO] Vercel Hobby incompatível com uso comercial

- `vercel.json` indicava hospedagem na Vercel. O plano gratuito (Hobby) da Vercel é restrito a **uso pessoal e não comercial** pelos termos do serviço. Uma loja virtual é uso comercial, o que exigiria o plano Pro (pago, mensal).
- **Decisão:** hospedagem migrada para **Cloudflare Pages** (gratuito, permite uso comercial, banda ilimitada). Ver `docs/CUSTOS_E_INFRAESTRUTURA.md`.

### 2.5 [MÉDIO] App Check com reCAPTCHA Enterprise

- O frontend usava `ReCaptchaEnterpriseProvider`. O reCAPTCHA Enterprise tem cota gratuita mensal e cobra acima dela.
- **Decisão:** provedor configurável; padrão **reCAPTCHA v3** (sem cobrança no uso do App Check), com Enterprise disponível por variável.

### 2.6 [BAIXO] Dependências

- `npm audit` apontou vulnerabilidade **alta** em `websocket-driver` (dependência transitiva, frontend e functions). Corrigida com `npm audit fix`.
- `react-router@8` instalado em paralelo a `react-router-dom@7` (duas versões do roteador no bundle). Unificado.
- `react-firebase-hooks`, `react-toastify` não eram utilizados: removidos.
- `functions` usava ESLint 9 (fora de suporte) e dois arquivos de configuração (`.eslintrc.js` legado + `eslint.config.mjs`). O legado foi removido.

### 2.7 Regras do Firestore e Storage

- **Firestore:** regras existentes negavam tudo por padrão e só permitiam leitura de `catalogo` publicado, dados próprios e admin — **postura correta**, mas insuficiente para a loja (sem categorias, banners, favoritos, endereços, pedidos do cliente por consulta, etc.). Havia também um defeito: `allow read: if resource.data.publicado == true` em `catalogo` impede **consultas de listagem** que não filtrem explicitamente por `publicado`. As regras foram reescritas e cobertas por testes automatizados.
- **Storage:** negava tudo. Não havia caminho para imagens de produto. Agora há leitura pública somente em `produtos/` e `banners/`, e escrita somente por administradores com validação de tipo e tamanho.

---

## 3. Achados estruturais

### 3.1 [ALTO] Duplicação `functions/src` × `functions/functions/src`

- `firebase.json` aponta `source: "functions"`; `functions/tsconfig.json` compila **apenas** `functions/src` (`rootDir: src`).
- `functions/functions/src` contém um `index.ts` que exporta 6 endpoints de fornecedores e uma versão **diferente** de `fornecedorService.ts`. Esses arquivos importam `../../utils/...`, `../../types/...` — caminhos que **não existem** dentro de `functions/functions/src`. O código **não compila isoladamente e nunca foi implantado**. Era uma tentativa de evolução não integrada.
- `functions/srcback.zip` e `src.zip` são cópias compactadas antigas do código (sem segredos).
- **Decisão:** nenhum dado foi perdido — o conteúdo útil (gestão de fornecedores) foi incorporado a `functions/src` e os artefatos duplicados foram removidos do controle de versão nesta branch (continuam no histórico do Git).

### 3.2 Configuração do Firebase e ambientes

- `.firebaserc` → projeto padrão `inniger-32ce2` (produção).
- `demo-inniger` era usado como projeto de emulador (prefixo `demo-` garante que o emulador nunca acessa recursos reais). Confirmado em `firebase.ts`, `firebaseAdmin.ts`, scripts de migração e no backup.
- Valores estavam **fixos no código** (`inniger-32ce2`, URL da API, região, portas), espalhados entre `src/firebase.ts`, `functions/src/config/*` e scripts. Centralizado em `src/config/ambiente.ts` (frontend) e `functions/src/config/ambiente.ts` (backend), com validação e mensagens claras.
- Não havia `.env.example`: era impossível reproduzir o ambiente sem conhecer o código. Criado.
- `firebase.json` não tinha alias para `demo-inniger` nem configuração de hospedagem. Ajustado.

### 3.3 Frontend

- Estilo dividido entre CSS tradicional (`home.css`, 925 linhas) e Tailwind; tokens de cor em `styles/tokens.css`. A loja e o painel passaram a usar folhas próprias (`src/loja/loja.css`, `src/painel/painel.css`) com a mesma paleta; Tailwind continua nas telas de autenticação existentes.
- O rodapé e o cabeçalho usavam o texto "inniger" e o símbolo ✳ em vez da **logo oficial** `public/inniger-logo.png`. Corrigido: logo oficial usada sem alteração.
- `index.html`: dois `meta viewport`, favicon inexistente (`/favicon.svg`), título `projetos`, Google Fonts sem `preconnect`. Corrigido.
- Componentes de autenticação muito extensos (ex.: botão com 356 linhas), mas funcionais. Mantidos.
- Sem divisão de código por rota (`lazy`). Implementado.

### 3.4 Backend

- Infraestrutura de endpoint HTTP própria (`criarEndpoint`, middlewares de autenticação, autorização, App Check, rate limit e auditoria) — sólida e preservada para os endpoints existentes.
- Rate limit usa documentos do Firestore por requisição (1 leitura + 1 escrita por chamada). Aceitável para operações administrativas; para a loja pública usamos limites mais econômicos (ver `docs/SEGURANCA.md`).
- Não havia gravação de imagens no Storage: importações guardavam somente URLs externas do fornecedor (risco de hotlink e de quebra). A importação agora copia as imagens aprovadas para o Storage.

### 3.5 Banco de dados

- `firestore.indexes.json` vazio. Preenchido com os índices compostos usados pelas consultas.
- Coleções existentes preservadas: `produtos`, `catalogo`, `clientes`, `administradores`, `importacoes`, `fornecedores`, `reservasSku`, `reservasSlug`, `logsAuditoria`, `logsSeguranca`, `controleRequisicoes`, `configuracoes`, `indicadores`.

### 3.6 Arquivos sem relação com o produto

- `.agents/skills/*` e `skills-lock.json`: instruções de ferramentas de IA (inclui setup Xcode/Swift). Não afetam o build. Mantidos, mas fora do pacote de deploy.
- `estrutura-projeto.txt`: listagem em UTF-16 desatualizada. Removido do controle de versão.

---

## 4. Tabela de problemas, gravidade e solução

| # | Problema | Gravidade | Impacto | Solução |
|---|---|---|---|---|
| 1 | Senhas em texto puro + e-mails reais em backup do emulador, repositório público | Crítica | Comprometimento de contas reais | Removido da branch; trocar senhas; decidir limpeza de histórico (proprietário) |
| 2 | Loja sem catálogo, carrinho, checkout, pedidos, pagamentos | Crítica (negócio) | Impossível vender | Implementado |
| 3 | Preço/estoque não validados no backend (não existia pedido) | Crítica | Fraude de preço | Pedido criado só no backend com recálculo integral |
| 4 | `functions/functions/src` órfão | Alta | Confusão, código morto | Incorporado e removido |
| 5 | Validações de ambiente comentadas | Alta | Configuração incorreta silenciosa | Reativadas |
| 6 | Vercel Hobby para uso comercial | Média | Violação de termos / custo mensal | Cloudflare Pages |
| 7 | Regra de `catalogo` impedia listagem | Média | Catálogo não carregaria | Regras reescritas e testadas |
| 8 | Sem SEO técnico | Média | Loja não indexável | Meta, sitemap, robots, JSON-LD, worker de SEO |
| 9 | Sem testes | Média | Regressões | Testes unitários, de regras, integração e E2E |
| 10 | Configuração fixa no código | Média | Deploy frágil | Configuração centralizada e validada |
| 11 | Dependência vulnerável / duplicada | Baixa | Segurança/peso do bundle | Atualizadas |
| 12 | Logo oficial não usada no cabeçalho/rodapé | Baixa | Identidade | Corrigido |
| 13 | Políticas legais e aviso +18 ausentes | Alta (legal) | LGPD/CDC | Páginas e consentimentos criados |

---

## 5. Plano de execução

O plano detalhado está em [`docs/PLANO_IMPLEMENTACAO.md`](./PLANO_IMPLEMENTACAO.md). Em resumo:

1. Fundação: limpeza estrutural, dependências, configuração centralizada, regras.
2. Backend: serviços de catálogo, carrinho/cotação, pedidos, estoque, cupons, frete, pagamentos (camada de provedores), e-mails, área do cliente e administração.
3. Frontend: loja pública, conta, carrinho, checkout, painel.
4. Qualidade: testes e correções.
5. Lançamento: SEO, hospedagem Cloudflare Pages, documentação e variáveis.
