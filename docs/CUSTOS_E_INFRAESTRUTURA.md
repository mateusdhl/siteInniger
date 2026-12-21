# Custos e infraestrutura

Objetivo: **custo operacional próximo de zero** para uma loja pequena/média. Não existe custo zero garantido: alguns serviços cobram por uso acima das cotas gratuitas, e o domínio e os meios de pagamento têm custo próprio.

> Valores e cotas abaixo são **estimativas** baseadas nas páginas públicas dos fornecedores em dezembro de 2026. Confirme nas páginas oficiais antes de contratar; preços em dólar variam com o câmbio.

## 1. Arquitetura escolhida e por quê

| Camada | Serviço | Plano | Motivo |
|---|---|---|---|
| Site (HTML/JS/CSS) e SEO na borda | Cloudflare Pages + Worker | Gratuito | Permite uso comercial, banda sem cobrança, CDN global, HTTPS, domínio próprio. A Vercel Hobby **não permite** uso comercial. |
| DNS, HTTPS, proteção DDoS | Cloudflare | Gratuito | Já incluído. |
| Banco de dados | Firestore | Blaze (cota gratuita diária) | Já usado pelo projeto; regras de segurança no servidor. |
| Autenticação | Firebase Authentication | Gratuito para e-mail/senha e anônimo (até dezenas de milhares de usuários ativos/mês) | Já usado pelo projeto. |
| Backend | Cloud Functions 2ª geração | Blaze (cota gratuita mensal) | Validação de preços, estoque, pagamentos e permissões fora do navegador. |
| Arquivos (imagens) | Cloud Storage for Firebase | Blaze | Buckets novos exigem o plano Blaze. |
| Segredos | Secret Manager | Blaze (algumas versões grátis) | Tokens fora do código. |
| Tarefa agendada | Cloud Scheduler (1 tarefa: `rotinaLoja`) | Até 3 tarefas grátis por conta de faturamento | Expira reservas de estoque. |
| E-mail | Brevo ou Resend | Gratuito | Volume inicial cabe na cota. |
| Frete | Tabela própria / Melhor Envio | Gratuito (paga-se só a etiqueta) | Melhor Envio não cobra mensalidade. |
| Pagamento | Pix direto / Mercado Pago | Sem mensalidade; taxa por venda | Ver §3. |

## 2. Estimativa mensal

Cenário de referência: até ~5.000 visitas/mês, ~150 pedidos/mês, ~300 produtos.

| Item | Uso estimado | Cota gratuita (aprox.) | Custo estimado |
|---|---|---|---|
| Cloudflare Pages + Worker | ~20 mil requisições/dia no pico | 100 mil requisições/dia (Workers Free); builds: 500/mês | R$ 0 |
| Firestore leituras | catálogo lido por índice compacto (poucas leituras por visita, com cache no navegador e na borda) | 50 mil leituras/dia | R$ 0 |
| Firestore escritas | pedidos, estoque, logs, limites de uso | 20 mil escritas/dia | R$ 0 |
| Firestore armazenamento | < 1 GiB | 1 GiB | R$ 0 |
| Cloud Functions | < 100 mil invocações/mês | 2 milhões de invocações/mês + tempo de CPU | R$ 0 |
| Artifact Registry (imagens das funções após deploy) | ~0,5–1 GB | 0,5 GB | R$ 0 a ~R$ 1 |
| Cloud Storage (imagens) | ~1–3 GB | 5 GB só em `us-central1`/`us-east1`/`us-west1`; o bucket padrão antigo `*.appspot.com` mantém a cota anterior | R$ 0 (região gratuita) ou poucos reais (São Paulo) |
| Secret Manager | 4 segredos | 6 versões ativas | R$ 0 |
| Cloud Scheduler | 1 tarefa | 3 tarefas | R$ 0 |
| E-mail | ~600 e-mails/mês | Brevo ~300/dia | R$ 0 |
| **Total de infraestrutura** | | | **R$ 0 a ~R$ 10/mês** |

Custos fora da infraestrutura:

| Item | Custo estimado |
|---|---|
| Domínio `.com.br` (registro.br) | cerca de R$ 40/ano |
| Pix direto | taxa do seu banco (muitos bancos PJ não cobram Pix recebido) |
| Mercado Pago | percentual por venda (Pix, cartão e boleto têm taxas diferentes e dependem do prazo de recebimento; consulte a tabela vigente) |
| Etiquetas de frete | pagas por envio (repassadas ao cliente no frete) |
| reCAPTCHA v3 (App Check) | sem custo no uso com App Check; reCAPTCHA Enterprise cobra acima da cota |

## 3. Como evitar surpresas

1. **Alerta de orçamento** no Google Cloud (Faturamento → Orçamentos): o alerta avisa, mas **não bloqueia** gastos.
2. App Check com *enforce* e limites de uso por IP/usuário nas funções reduzem abuso (que é a principal fonte de custo inesperado).
3. O catálogo público é lido por um **índice compacto** (`catalogoIndice`, poucas leituras para listar tudo) com cache de 5 minutos no navegador e 10 minutos na borda.
4. A rotina agendada apaga registros técnicos vencidos (`limitesUso`, `idempotencia`, `eventosPagamento` antigos).
5. Funções sem instâncias mínimas (nenhum servidor ligado sem uso) e com limite de instâncias simultâneas (10 para a API da loja, 1 a 5 para as demais), o que limita o gasto em picos ou ataques. O primeiro acesso após inatividade pode levar alguns segundos (*cold start*).
6. Imagens: envie arquivos otimizados (WebP/AVIF, até ~300 KB). O limite técnico é 5 MB por imagem.

## 4. Quando o custo começa a subir

- Acima de ~50 mil leituras/dia no Firestore (muito tráfego ou robôs): considere aumentar o cache da borda.
- Muitas imagens grandes no bucket de São Paulo.
- Uso do Melhor Envio/Mercado Pago não muda o custo de infraestrutura; muda a taxa por venda.

## 5. Serviços que exigem contratação ou aprovação

| Serviço | Exige | Observação |
|---|---|---|
| Firebase Blaze | Cartão de crédito no Google Cloud | Obrigatório para Functions e Storage |
| Domínio | Já registrado (`innigersexshop.com.br`) | Apontar nameservers para a Cloudflare |
| Mercado Pago | Conta PJ/PF e aprovação do segmento | Confirmar por escrito que aceita sex shop |
| Melhor Envio | Cadastro gratuito | Opcional |
| Brevo/Resend | Cadastro gratuito + domínio verificado | SPF/DKIM no DNS |
| Conta bancária com Pix | Chave Pix da empresa | Para o Pix direto |

## 6. Gastos cadastrados (controle do proprietário)

Registro dos serviços com cobrança recorrente. **Não anote aqui número de cartão, validade, CVV nem senhas:** só o nome do cartão usado.

| Serviço | Para que serve | Cartão | Valor | Cobrança | Desde | Observação |
|---|---|---|---|---|---|---|
| Claude (assinatura) | Desenvolvimento e manutenção do site | PicPay | R$ 110/mês | Mensal | _preencher_ | Valor fixo do plano contratado |
| Firebase (plano Blaze) | Banco de dados, login, imagens e servidor da loja | PicPay | R$ 0 a ~R$ 10/mês (estimado) | Mensal, por uso | 21/12/2026 | Ativo. Paga só o que passar da cota gratuita; pode haver crédito promocional do Google Cloud (conferir os termos e a validade em Faturamento > Créditos). Alerta de orçamento sugerido: R$ 20. O alerta avisa, mas não bloqueia gastos. Imagens de containers das funções guardadas por 1 dia, para não gerar custo de armazenamento |
| Cloudflare Pages | Hospedagem do site | — | R$ 0 | — | — | Plano gratuito, sem cartão |
| Domínio `innigersexshop.com.br` | Endereço da loja | _preencher_ | ~R$ 40/ano | Anual | _preencher_ | Registro.br |

**Revisão mensal:** confira a fatura do PicPay e o painel de faturamento do Google Cloud (Faturamento > Relatórios). Se o Firebase passar do esperado, veja a seção 3.
