# Modelo de dados (Firestore e Storage)

Banco: Cloud Firestore (modo nativo). Valores monetários sempre em **centavos inteiros** (`...Centavos`). Datas em `Timestamp`. Tipos completos em `functions/src/types/loja.ts`.

Legenda de acesso: **P** = leitura pública; **C** = o próprio cliente; **A** = administradores com a permissão correspondente; **B** = somente backend (Admin SDK). Toda escrita sensível é **B**.

## 1. Catálogo

### `produtos/{produtoId}` — interno (A leitura, B escrita)

| Campo | Tipo | Observação |
|---|---|---|
| `status` | `rascunho` \| `publicado` \| `arquivado` | Só `publicado` aparece na loja |
| `nome`, `slug`, `sku`, `gtin`, `marca`, `fabricante`, `fornecedorId` | texto | `slug` e `sku` únicos (reservas em `reservasSlug`/`reservasSku`) |
| `categoriaIds`, `tags` | lista | |
| `descricaoCurta`, `descricaoCompleta`, `caracteristicas[]`, `beneficios[]`, `modoDeUso`, `composicao`, `precaucoes[]` | texto | Sem alegações médicas (validado no painel por orientação) |
| `precoCentavos`, `precoPromocionalCentavos`, `promocaoInicio`, `promocaoFim` | número/data | Promoção com período opcional |
| `custoCentavos` | número | **Nunca** sai para o público (margem no painel) |
| `estoque` | `{controlar, fisico, reservado, minimo}` | Disponível = `fisico − reservado` |
| `opcoes[]`, `variacoes[]` | — | Cada variação: `id, sku, gtin, nome, atributos{Cor:…}, preco*, custo, estoque, pesoGramas, ativo` |
| `imagens[]` | `{id, url, caminhoStorage, alt, ordem}` | Arquivos em `produtos/{id}/…` no Storage |
| `dimensoes` | `{pesoGramas, alturaCm, larguraCm, comprimentoCm}` | Usadas no frete |
| `seoTitulo`, `seoDescricao` | texto | |
| `classificacaoAdulta` | booleano | Produto para maiores de 18 |
| `destaque`, `novidade`, `vendas`, `avaliacaoMedia`, `totalAvaliacoes` | — | Vitrine e ordenação |
| `origem` | `{tipo: manual \| importacao_url, importacaoId}` | Rastreabilidade da importação Miess |
| `versao` | número | Controle de concorrência otimista na edição |
| `criadoEm/Por`, `atualizadoEm/Por`, `publicadoEm` | auditoria | |

### `catalogo/{produtoId}` — projeção pública (P)

Gerada pelo backend a cada alteração de produto publicado. Contém só o que a loja exibe: nome, slug, marca, categorias, descrições, **preço efetivo** (`precoCentavos`) e preço "de" (`precoOriginalCentavos`), variações (sem custo, com `disponivel` e `ultimasUnidades`), imagens, SEO e avaliações. **Não** contém custo, estoque exato nem fornecedor.

### `catalogoIndice/parte-N` — índice compacto (P)

Um documento com até centenas de produtos em `itens{id: entrada}`, para listar o catálogo inteiro com poucas leituras. Entrada: `id, s (slug), n (nome), m (marca), c (categorias), p (preço), po (preço original), i (imagem), d (disponível), dq (destaque), nv (novidade), v (vendas), a (avaliação), t (tags), cr (criado em)`.

### `publico/vitrine` — dados da loja (P)

Categorias ativas, banners vigentes, dados públicos da loja (nome, e-mail, WhatsApp, CNPJ, endereço), regras públicas de frete, pedido mínimo e se a compra como visitante está ativa. Reconstruído pelo backend quando algo muda.

### Outras coleções do catálogo

| Coleção | Acesso | Conteúdo |
|---|---|---|
| `categorias/{id}` | P leitura (ativas), B escrita | `nome, slug, descricao, paiId (subcategoria), imagemUrl, ordem, ativa, seoTitulo, seoDescricao` |
| `banners/{id}` | A | `titulo, subtitulo, imagemUrl, imagemMobileUrl, link, textoBotao, posicao (hero/faixa/promocional), ordem, ativo, inicio, fim` |
| `avaliacoes/{produtoId_uid}` | P leitura se `aprovada`; C cria via backend | `produtoId, usuarioId, pedidoId, nota 1–5, titulo, comentario, nomeExibicao, status (pendente/aprovada/rejeitada)`; só quem recebeu o produto avalia |
| `reservasSku/{sku}`, `reservasSlug/{slug}` | B | Garantem unicidade |
| `importacoes/{id}` | A | Coleta e revisão de produtos por URL (Miess) |
| `fornecedores/{id}` | A | Cadastro de fornecedores |

## 2. Estoque

### `movimentacoesEstoque/{id}` (A leitura, B escrita)

`produtoId, variacaoId, tipo (entrada | saida | ajuste | reserva | liberacao | baixa | devolucao), quantidade, fisicoAntes/Depois, reservadoAntes/Depois, motivo, referencia (ex.: pedido:INN-…), responsavel, criadoEm`.

Ciclo: pedido criado → **reserva**; pagamento aprovado → **baixa** (sai do físico e da reserva); expiração/cancelamento antes do pagamento → **liberação**; reembolso de pedido já baixado → **devolução**. Toda mudança é feita em transação junto com o pedido.

## 3. Pedidos e pagamentos

### `pedidos/{INN-XXXXXXXX}` (C lê os próprios; A; B escreve)

| Campo | Observação |
|---|---|
| `codigo` | Igual ao ID do documento |
| `usuarioId`, `visitante` | Visitante usa conta anônima do Firebase |
| `cliente` | `{nome, email, telefone, cpf}` |
| `endereco` | `{destinatario, cep, logradouro, numero, complemento, bairro, cidade, uf, referencia}` |
| `itens[]` | `{produtoId, variacaoId, sku, nome, variacaoNome, imagem, quantidade, precoUnitarioCentavos, totalCentavos, pesoGramas}` (cópia do momento da compra) |
| `valores` | `{subtotalCentavos, descontoCentavos, freteCentavos, totalCentavos}` calculados **no servidor** |
| `cupom`, `frete` | Cupom aplicado e opção de frete escolhida |
| `pagamento` | `{provedor, metodo, status, referenciaExterna, urlPagamento, pixCopiaECola, expiraEm, aprovadoEm, taxaCentavos, valorLiquidoCentavos, reembolsadoCentavos}` |
| `status` | `aguardando_pagamento → pago → em_separacao → enviado → entregue`; também `cancelado`, `reembolsado` |
| `cancelamentoSolicitado` | Cliente pediu cancelamento de pedido já pago |
| `envio` | `{codigoRastreio, transportadora, urlRastreio, enviadoEm, entregueEm}` |
| `estoque` | `{reservado, baixado, reservaExpiraEm}` |
| `historico[]` | `{status, em, por, nota}` |
| `observacaoCliente`, `observacaoInterna` | A interna nunca aparece ao cliente |
| `chaveIdempotencia` | Impede pedido duplicado no reenvio |

| Coleção auxiliar | Acesso | Função |
|---|---|---|
| `idempotencia/{uid_chave}` | B | Mapeia tentativa de checkout → pedido (expira) |
| `eventosPagamento/{provedor_id_ts}` | B | Registro de cada notificação de pagamento recebida (idempotência e auditoria) |
| `cupons/{CODIGO}` | A | `tipo (percentual em pontos-base, valor_fixo, frete_gratis), valor, minimoCentavos, maximoDescontoCentavos, inicio, fim, limiteUsos, usos, limitePorCliente, categoriaIds, ativo` |
| `cupons/{CODIGO}/usos/{uid}` | B | Controle de uso por cliente |
| `indicadores/{AAAA-MM-DD}` | A (`dashboard:visualizar`) | Totais diários (faturamento, pedidos, cancelamentos, reembolsos) para o painel sem varrer pedidos |

## 4. Clientes

| Caminho | Acesso | Conteúdo |
|---|---|---|
| `clientes/{uid}` | C lê; B escreve campos sensíveis | `nome, email, telefone, cpf, dataNascimento, aceiteTermos, aceiteMarketing, status (ativo/bloqueado), motivoBloqueio, totalPedidos, criadoEm` |
| `clientes/{uid}/enderecos/{id}` | C | Endereços salvos (`apelido` + campos do endereço) |
| `clientes/{uid}/favoritos/{produtoId}` | C | `adicionadoEm` |
| `clientes/{uid}/carrinho/atual` | C | Itens do carrinho para sincronizar entre dispositivos (preços são recalculados no servidor) |
| `chamados/{id}` | C lê os próprios; A | `assunto, pedidoId, status (aberto/respondido/resolvido), mensagens[{autor, texto, em}], nomeContato, emailContato` |
| `newsletter/{email}` | B | Inscrição com registro de consentimento |
| `notificacoes/{id}` | A | Avisos internos do painel |

Exclusão de conta (LGPD): o backend apaga perfil, endereços, favoritos, carrinho e a conta de autenticação; pedidos são **anonimizados** (nome, e-mail, telefone, CPF e endereço substituídos) e mantidos pelo prazo legal fiscal.

## 5. Administração e segurança

| Coleção | Acesso | Conteúdo |
|---|---|---|
| `administradores/{uid}` | A (`administradores:visualizar`); B escreve | `uid, nome, email, cargo, permissoes[], status, versaoPermissoes` (deve coincidir com as *custom claims*) |
| `configuracoes/loja` | A | Regras de frete, pedido mínimo, compra como visitante, dados da loja, discrição nos e-mails |
| `logsAuditoria`, `logsSeguranca` | A (auditor) | Quem fez o quê; tentativas negadas |
| `limitesUso/{chave}`, `controleRequisicoes/{chave}` | B | Limites de requisição (expiram e são limpos pela rotina) |

## 6. Storage

| Caminho | Leitura | Escrita |
|---|---|---|
| `produtos/{produtoId}/{arquivo}` | Pública | Administrador com permissão de produtos; imagem até 5 MB (JPEG, PNG, WebP, AVIF) |
| `banners/{bannerId}/{arquivo}` | Pública | Administrador com permissão de marketing; mesmo limite |
| Qualquer outro caminho | Negada | Negada |

## 7. Índices

`firestore.indexes.json` contém os 11 índices compostos usados pelas consultas: pedidos por usuário/status/data, pedidos com cancelamento solicitado, produtos por status/data e estoque, avaliações por produto/status, chamados por usuário/status e movimentações por produto/data. Publique com `firebase deploy --only firestore:indexes`.
