# Relato: site branco, ranking por margem, sem terceiros nas telas e indicadores sem vãos (Pincel, 28/11/2026)

Branch `site-branco-ranking-margem-2026-11-28` (prefixo de usuário omitido), base 7f8b6a0. Sem commit, sem git add, sem produção. Os arquivos do Tijolo (`server/`, `ranking-order.mjs`, `ranking-order.d.mts`, `package.json`, `tests/ranking-order.test.mjs`, `tests/market-fixture.mjs`, `tests/qa-margem.test.mjs`, `tests/ranking-market.test.mjs`, `tests/price-series.test.mjs`, `docs/MARGEM-E-HISTORICO.md`) não foram editados por mim.

## 1. Arquivos alterados

Todos os caminhos são relativos a `evorix-finance/`.

**D1, fundo branco (tema claro)**
- `src/index.css`: `--ediv-canvas` de `#f7f8f6` para `#ffffff`; `--ediv-chrome` para `rgb(255 255 255 / 97%)`. O bloco `data-theme="dark"` não mudou.
- `index.html`: só a linha do `theme-color`, para `#ffffff`.
- `public/theme-init.js`: só a cor clara do `theme-color`, para `#ffffff`.
- `src/components/navigation-chrome.css`: `.ediv-site-header`, `.ediv-account-header` e `.ediv-mobile-navigation` com fundo de fallback `var(--ediv-canvas)` (no bloco normal e no bloco de transparência reduzida). O fundo com `--ediv-chrome` já era branco.
- `src/components/research-section-nav.css`: `.research-section-nav` com `var(--ediv-canvas)` (já tinha borda superior e inferior).
- `src/components/home/public-sections.css`: `.ph-sample` e `.ph-terms` com `var(--ediv-canvas)` (já tinham `border-block`).
- `src/components/home/public-home.css`: `.ph-final` com `var(--ediv-canvas)`.
- `tests/theme.test.mjs`: as 4 ocorrências de `#f7f8f6` viraram `#ffffff`.

**D3, D4 e D6, ordem e posição**
- `src/lib/marketData.ts`: importa `orderByMargin` de `ranking-order.mjs` e exporta `orderByDisplayedMargin(entries, viewFor)`. O auxiliar só chama `orderByMargin`: usa `view.margin.percent`, ou, em carregamento ou sem visão, `researchMarginPercent(entry.dividendAnalysis.safetyMargin)`, que já era usada em `publicationMarket`. Nenhuma conta de margem nova.
- `src/pages/IncomeRanking.tsx`: a ordem padrão no modo com análise de dividendos é `safety`. As opções ficam "Maior margem de segurança" (padrão) e "Nome da empresa"; sai "Ordem da planilha". `?ordem=rank` e valores inválidos abrem no padrão, e o padrão não entra na URL. O modo antigo e a demonstração mantêm `rank`, `potential` e `name`. A ordenação por margem passa pelo auxiliar depois dos filtros. A posição vem de `marginPositions`: um mapa ticker para posição, calculado sobre `sourceEntries` completos, antes de busca e setor.
- `src/components/DividendRankingTable.tsx`: nova prop `positions` (mapa). A célula "Posição" mostra `positions.get(ticker) ?? entry.rank`. `entry.rank` da pesquisa não foi sobrescrito.
- `src/components/RankingHighlights.tsx` (home logada): monta as margens de todas as empresas da publicação, ordena com o mesmo auxiliar e mostra as 3 primeiras. `list_position` continua `index + 1`.
- `src/pages/StockResearch.tsx`: na análise de dividendos, a navegação "Pesquisa anterior" e "Próxima" segue a ordem por margem (usa `useRankingMarket` e `publicationMarket` antes dos retornos antecipados). Nas publicações antigas continua por `rank`.
- Telas públicas (`src/components/home/*`, `src/pages/PublicStock.tsx`, `src/hooks/usePublicRanking.ts`, `src/lib/marketData.ts`): grep de `.sort(` sem resultado, então nada reordena `publication.entries`. "Xº lugar" continua vindo de `entry.rank` do servidor.
- Textos de ordem (passo 8): `src/components/home/ResearchSample.tsx` ("As três empresas de maior margem de segurança da publicação mais recente da Escola do Dividendo."); `src/components/home/PublicQuestions.tsx` ("da maior para a menor margem de segurança"); `src/pages/PublicStock.tsx` ("está entre as três empresas de maior margem de segurança da pesquisa de dividendos da Escola do Dividendo"); `src/pages/Metodologia.tsx` (o ranking ordena pela margem de segurança); `public/llms.txt` linhas 19 e 21.
- `tests/market-ui.test.mjs`: 2 testes novos do auxiliar (ver seção 4).
- `tests/dividend.browser.mjs`: o cabeçalho passa a ser "Posição" mais as 7 colunas de dados; `?ordem=potential` abre em `safety`; o seletor tem as duas opções; a primeira linha ordenada por margem é a do primeiro da lista.

**D7, textos de terceiros**
- `src/components/LiveQuote.tsx`: `sourceShort` removido. O bloco do topo mostra só "defasada" e existe só quando o preço está defasado (sem parágrafo vazio nos outros estados). Textos: "Consultando a cotação de mercado…", "Defasada. Última cotação válida disponível.", "Sem cotação válida agora: este é o preço da pesquisa.", "O preço é a cotação da ação na bolsa. DY e P/L ficam como na data da pesquisa; a margem de segurança acompanha a cotação.".
- `src/components/DividendRankingTable.tsx`: "Preço de mercado de referência da planilha." e a dica do preço de mercado passa a ser "Preço de mercado, em reais (R$). Sem cotação válida, aparece o preço da pesquisa.".
- `src/components/home/PublicQuestions.tsx`, `src/components/home/ResearchSample.tsx`, `src/components/RankingHighlights.tsx`, `src/pages/PublicStock.tsx`, `src/pages/IncomeRanking.tsx`, `src/lib/guidedTourSteps.ts`, `src/lib/indicatorDefinitions.ts`: "a cotação da brapi.dev" vira "a cotação de mercado" ou "a cotação da ação na bolsa", conforme a frase não ficar tautológica.
- `src/lib/marketData.ts`: `marginTitle`, o título de "Consultando", o título do estado sem cotação, `rankingMarketNote` (sem "da brapi.dev" e sem "a consulta mais recente falhou"). `priceCaption` devolve vazio no estado `market`.
- `src/components/stock-make/StockMake.tsx`: a legenda do cartão (`Stat`) ganha altura mínima de uma linha (`min-h-[1lh]`) para o cartão não mudar de altura entre `market` e `stale`. Comentário com "brapi.dev" trocado.
- `src/lib/liveQuotes.ts`: `quoteSourceText` vira "Cotação de mercado." mais, se defasada, " Defasada. Última cotação válida disponível.". Comentário de cabeçalho trocado.
- `src/lib/priceSeries.ts`: `basisDescriptions.adjusted` sem "metodologia da brapi.dev"; `sourceLabels` com `brapi` = "cotações de mercado" e `agf` = "histórico de preço negociado" (a fonte `escola` mantém o rótulo); os quatro `unavailableMessages` do fornecedor viram "O histórico de preços desta ação não está disponível no momento."; a linha "Fonte" do tooltip saiu.
- `src/lib/stockHistory.ts`: `dividendSourceNote()` sem argumento, devolve "Agrupado por data de pagamento."; comentários com AGF e snapshot trocados.
- `src/components/stock-make/HistoryCharts.tsx`: a legenda vira uma linha só. `data-dividend-source` continua; quando há pagamentos agendados, a mesma linha acrescenta "Hachurado: pagamentos já anunciados e ainda não pagos.". Sai a linha separada de hachura. Comentário trocado.
- `src/components/stock-make/Charts.tsx`: comentário "approved AGF endpoint" trocado.
- `src/pages/Metodologia.tsx`: ver D3 (frase da ordem).
- Testes: `tests/live-quotes.test.mjs`, `tests/market-ui.test.mjs`, `tests/price-series-ui.test.mjs`, `tests/stock-history-ui.test.mjs`, `tests/site.test.mjs` (asserções atualizadas para os textos novos, sem apagar cobertura); `tests/dividend.browser.mjs` e `tests/public-rankings.browser.mjs` (asserções de texto e legenda atualizadas; não executados aqui, ver seção 6).

**D8, indicadores sem vãos**
- `src/components/stock-make/StockMake.tsx` (bloco de grupos): `grid gap-x-16 gap-y-12 lg:grid-cols-2` e `lg:row-span-2` saíram. Agora `lg:columns-2 lg:gap-x-16`, com cada grupo em `mb-12 break-inside-avoid last:mb-0`. A ordem do DOM não muda; em 320 e 768 px fica uma coluna.
- `src/components/stock-make/Charts.tsx` (`ResultsCharts`): mesmo método, com cada figura em um wrapper `mb-12 break-inside-avoid last:mb-0`.
- `src/components/stock-make/stock-make.css`: não mudou.

## 2. D7: grep do critério 1

Comando: `grep -rniE "brapi|\bAGF\b|snapshot de" src public index.html`, depois das trocas. Sobrou só o que é identificador, tipo, contrato interno ou binário:

| Ocorrência | Classificação | Razão |
|---|---|---|
| `src/lib/liveQuotes.ts:142` `?? "brapi.dev"` | (b) dado interno | fallback do campo `source` da API; nenhuma tela de texto lê esse campo |
| `src/lib/marketData.ts:389` `source: "brapi.dev"` | (b) dado interno | campo interno do objeto da cotação, contrato da API (fica por decisão do Orquestrador) |
| `src/lib/priceSeries.ts:15, 55` tipo `PriceSource = "brapi" \| "escola" \| "agf"` | (b) tipo | identificador de tipo, contrato interno |
| `src/lib/priceSeries.ts:368, 370` chaves `brapi:` e `agf:` de `sourceLabels` | (b) identificador | chaves; o texto mostrado é "cotações de mercado" e "histórico de preço negociado" |
| `src/lib/stockHistory.ts:7, 42` `name: "AGF"` | (b) contrato | o servidor envia `source.name = "AGF"`; a leitura interna verifica esse valor |
| `public/ediv-logo-clean.webp` | (b) binário | o grep acusa bytes do arquivo de imagem; não é texto visível |

Além disso: nenhuma tela exibe `quote.source`; `priceCaption` do estado `market` é vazio; `grep "snapshot de"` sem resultado; as duas expressões proibidas só aparecem em `src/components/EdivAssistant.tsx:80`, que é uma expressão que reconhece perguntas do usuário, não texto exibido. Sem travessão novo: `git diff -U0 -- evorix-finance/src evorix-finance/public evorix-finance/index.html | grep -E "^\+" | grep -c` com o caractere de travessão longo` deu 0.

Textos de ordem que sobraram (passo 8, "ordem da pesquisa" ou "primeiras"): nenhum sobre o ranking. Ficou `src/components/ResearchEditor.tsx:560` ("Confira a ordem das empresas, as fontes e as datas.", tela administrativa de edição) e o rótulo "Ordem da publicação" da opção do modo antigo (`IncomeRanking.tsx`), que o brief manda manter.

Testes com texto antigo: `grep` nos testes ainda acha comentários com "brapi.dev" em `tests/browser.mjs`, `tests/browser-experience.mjs`, `tests/figma-stock.browser.mjs` e `tests/stock-theme.browser.mjs` (comentários "after the snapshot" e similares). São comentários de teste, não texto de tela; ficaram.

## 3. D1: cor de fundo e contraste

**Faixas que viraram brancas:** cabeçalho do site (`.ediv-site-header`), cabeçalho da conta (`.ediv-account-header`), navegação mobile da conta (`.ediv-mobile-navigation`), faixa de navegação de seções da pesquisa (`.research-section-nav`), `.ph-sample` (amostra de pesquisas na home), `.ph-terms` (termos da home), `.ph-final` (fechamento da home). As faixas com `bg-evo-bgMain` (que aponta para o canvas) já ficam brancas sem mudança de código.

**Cartões:** a maioria dos cartões com `bg-evo-card` (superfície branca) já tinha `border`. Os que não tinham são esqueletos de carregamento. Dois usavam `bg-evo-card` com transparência, que some sobre o branco, e foram trocados por `bg-evo-bgSec` (inset, `#edf1ee` no claro), sem mudar tamanho nem layout: `src/components/PageContent.tsx:23` (`bg-evo-card/40` virou `bg-evo-bgSec`) e `src/pages/Aprender.tsx:118` (`bg-evo-card/50` virou `bg-evo-bgSec`). No tema escuro, `bgSec` aponta para o mesmo token de inset que o tema já usava. Nenhum cartão novo com sombra pesada.

**Varredura de outros esqueletos** (`grep` por `animate-pulse`, `skeleton` e `bg-evo-card/`): `PublicCompanySkeleton.tsx`, `RankingHighlights.tsx:210`, `home/ResearchSample.tsx:56`, `pages/IncomeRanking.tsx:886` usam `bg-evo-border/20` a `/60` ou `bg-evo-bgSec` nos blocos internos. Esses já aparecem sobre branco e não mudaram. `support/ConversationPanel.tsx:60` (`bg-evo-card/45`) não é esqueleto: é o painel de suporte, com borda `border-evo-border`, e ficou como estava.

**Mantidos com tom próprio (cartão, controle ou estado com borda):** `dividend-research.css` (cabeçalho e linha da tabela), `guided-tour.css`, `home/home-area-cards.css`, `home/teaching-journey.css`, `learning-workspace.css` (estados de aula), `privacy-consent.css`, `segmented-control.css`, `index.css` (`.journey-preview`, `.research-insight-visual`, `.research-visual-sheet`, `.research-visual-note`), e os `.tsx` com `bg-evo-bgSec` ou `bg-evo-bgInset` que já têm `border`. Nenhum token do bloco escuro mudou.

**Contrastes medidos** (razão sobre `#ffffff`, cálculo de luminância relativa):

| Token | Cor | Razão | Uso |
|---|---|---|---|
| `--ediv-text` | `#182a26` | 15,02:1 | texto principal |
| `--ediv-muted` | `#4b625a` | 6,58:1 | texto secundário |
| `--ediv-accent` | `#22675c` | 6,64:1 | destaque |
| `--ediv-control-border` | `#667e73` | 4,38:1 | borda de campo |
| `--ediv-border` | `#b6c4bc` | 1,81:1 | borda de cartão |
| `--ediv-line` | `#c9d3cd` | 1,53:1 | divisória fina |

A borda de cartão `--ediv-border` tem 1,81:1 sobre branco. É contorno decorativo de cartão, não controle; ver dúvida 4. O teste `tests/theme.test.mjs` (contraste de texto sobre canvas, surface e inset, e `control-border` ≥ 3:1) passou com as cores novas.

**Cor de fundo medida** (`getComputedStyle(document.body).backgroundColor`, `html` transparente porque o fundo do body se propaga, `meta[name="theme-color"]`):
- `/`, `/ranking`, `/aprender`, `/glossario`, `/ranking/acao/TEST1` (pública) e `/app/ranking`: `rgb(255, 255, 255)`, theme-color `#ffffff`.
- `/app/ranking/acao/TEST1` (logada, com API simulada) em 320, 768, 1024, 1280 e 1440 px: `rgb(255, 255, 255)`, theme-color `#ffffff`.

## 4. D3, D4 e D6: como a posição é calculada e testes

- **Ordem:** `orderByDisplayedMargin` usa `orderByMargin` de `ranking-order.mjs` (margem maior primeiro, ausente no fim, empate pelo menor `rank`). Em carregamento, usa a margem da pesquisa.
- **Posição:** mapa ticker para índice+1, calculado sobre a publicação inteira antes de filtros. Busca, setor e "Nome da empresa" não renumeram.
- **Coluna "Posição" (ponto de atenção):** no código anterior, `DividendRankingTable` tinha a coluna, mas nenhum chamador passava `showRank`, então a coluna não aparecia em `/app/ranking`. Para cumprir o critério 4 ("a coluna Posição vai de 1 a N"), passei `showRank` na tabela de `IncomeRanking`. Isso acrescenta uma coluna visível ao ranking logado. Ver dúvida 1.
- **Verificação no navegador (`/app/ranking` a 1280 px, API simulada, leitura do DOM):** seletor `safety` (padrão); opções "Maior margem de segurança" e "Nome da empresa"; cabeçalho "Posição" seguido das colunas de dados; linhas em ordem: 1 TEST3 (31,01%), 2 TEST1 (24,54%), 3 TEST2 (18,01%).
- **Testes unitários** (`tests/market-ui.test.mjs`, 11 passam): (a) margens 10, null, 25, 10 com ranks 1, 2, 3, 4 dão a ordem 25 (r3), 10 (r1), 10 (r4), null (r2) e não mudam a entrada; (b) em carregamento, a margem da pesquisa (40,00%) entra na ordem; a posição da empresa filtrada continua a da publicação inteira.
- **Testes de navegador atualizados, não executados aqui:** `tests/dividend.browser.mjs` (seletor, cabeçalho com Posição, `?ordem=potential`, ordem por margem, navegação) e `tests/public-rankings.browser.mjs` (texto da margem e legenda). CI.
- **Página logada da empresa:** no ramo de análise de dividendos a tela não mostra "Posição N" (esse texto só existia no ramo de publicação antiga, que continua por `rank`). A navegação anterior e próxima segue a ordem por margem. Ver dúvida 2.
- **Telas públicas:** nenhum `.sort(` em `src/components/home`, `src/pages/PublicStock.tsx`, `src/hooks/usePublicRanking.ts`. A ordem vem do servidor.

## 5. D8: vãos medidos

Método: script no navegador em `/app/ranking/acao/TEST1` logada, com API simulada. Mede o topo do `h3` e a base do `ul` de cada grupo e o topo e a base de cada wrapper de gráfico, por coluna (agrupados pela borda esquerda). Medir a caixa do grupo não serve: a caixa de item de grade é esticada até o fim da linha, o que esconde o vão. Resultado:

| Largura | Antes: maior vão de indicadores | Depois: maior vão de indicadores | Depois: maior vão de gráficos | Colunas (depois) |
|---|---|---|---|---|
| 320 px | 48 px | 48 px | 48 px | 1 |
| 768 px | 48 px | 48 px | 48 px | 1 |
| 1024 px | 48 px | 48 px | 48 px | 1 (era 2, com 1 grupo à esquerda e 4 à direita; ver seção 9) |
| 1280 px | 392 px (entre "Avaliação" e "Endividamento") | 48 px | 48 px | 2 |
| 1440 px | 300 px (mesmo par) | 48 px | 48 px | 2 |

- Ordem dos 20 `[data-field]` no DOM: idêntica antes e depois em 320, 768, 1024, 1280 e 1440 px.
- 1024 px: na primeira versão, sem vão, mas com colunas desbalanceadas (1 grupo à esquerda, 4 à direita). Corrigido na seção 9: uma coluna até 1279 px.
- `PublicStock.tsx`: sem achado. Os cartões usam `sm:grid-cols-3` e `sm:grid-cols-2`, sem o padrão de linhas alinhadas com `lg:grid-cols-2`.
- Gráficos (`ResultsCharts`): 4 figuras, maior vão 48 px em todas as larguras.

## 6. Comandos rodados e resultados

| Comando | Resultado |
|---|---|
| `git branch --show-current`, `git log --oneline -1` | `site-branco-ranking-margem-2026-11-28`, 7f8b6a0 |
| `npm run build` (controle, antes das edições) | passou |
| `npm run build` (versão atual, final) | passou, sem avisos |
| Após a troca dos esqueletos: `npm run lint`, `npx tsc -b --noEmit`, `npm test` (333/333), `npm run build` | todos passaram (saída 0) |
| `npm run lint` | passou |
| `npx tsc -b --noEmit` | passou |
| `npm test` | 333 testes, 333 passam, 0 falham |
| `node --test tests/seo.dist.mjs` | 9 passam |
| `npm run test:public-home` | 10 PASS, 0 FAIL, saída 0 |
| `node --check` em `tests/dividend.browser.mjs`, `tests/public-rankings.browser.mjs` | passou |
| `node --test tests/market-ui.test.mjs` (verificado de novo ao fechar) | 11 passam, 0 falham |
| Travessões em linhas adicionadas de `src`, `public` e `index.html` (`git diff -U0`) | 0 |
| `tests/dividend.browser.mjs`, `tests/public-rankings.browser.mjs`, `tests/browser*.mjs`, `tests/figma-stock.browser.mjs`, `tests/qa-margem.browser.mjs`, `tests/stock-theme.browser.mjs` | não executados (CI, precisam de banco) |

Medidas do script de auditoria (`auditoria-mobile.mjs`, tema claro, 320, 768 e 1280 px, controle na 4201 e versão atual na 4200; axe pulado porque `EDIV_AXE_PATH` não foi definido):

- `rolagemLateral`: falso em 320 e 768 px em todas as páginas, antes e depois. Em 1280 px, `app-empresa` tem rolagem lateral nas duas versões (já existia, não é critério deste brief).
- Erros de console registrados nas 24 capturas: nenhum novo.
- CLS (mediana de uma rodada): home, ranking, empresa, aprender, aprender-testes e glossário idênticos antes e depois. `app-ranking` 1280 px: 0,0544 para 0,0545. `app-empresa` 768 px: 0,9331 para 0,9248 (o problema de entrada da página logada, B7, já conhecido, não tratado aqui). `app-empresa` 320 px: 0,9086 (igual).

## 7. Limites, dúvidas para o Orquestrador e o que o Vigia precisa medir

**Dúvidas (não apliquei, ou apliquei e pergunto):**
1. **Coluna "Posição" em `/app/ranking`:** a coluna existia no componente, mas não era exibida (ninguém passava `showRank`). Liguei para cumprir o critério 4. Confirmar se quer a coluna visível.
2. **"Posição N" na página logada da empresa (análise de dividendos):** o texto não existe nesse ramo. Só a navegação anterior e próxima segue a margem. Se quiser o número na página, é texto novo; não fiz.
3. **Esqueletos sem borda:** resolvida a pedido do Orquestrador. `PageContent.tsx` e `Aprender.tsx` trocaram `bg-evo-card/xx` por `bg-evo-bgSec` (ver D1).
4. **Borda de cartão:** `--ediv-border` tem 1,81:1 sobre branco. Se o critério de borda visível exigir mais, é preciso um token novo (decisão de cor é sua).
5. **1024 px:** resolvida pelo Orquestrador (ver seção 9): indicadores em uma coluna até 1279 px.
6. **Página logada da empresa (análise de dividendos):** agora consulta o mercado (`useRankingMarket`), para a navegação seguir a margem. Usa a mesma loja compartilhada, mas é uma consulta a mais nessa tela.
7. **Tabela de ranking logado:** a coluna Posição acrescenta 72 px de largura; em 320 px a tabela já rola dentro do próprio bloco (como antes).

**Não verificado visualmente:** comparei par a par só `app-empresa` a 1280 px (antes e depois). Home, ranking e empresa foram comparados por métricas (rolagem, erros, CLS, cor de fundo), não pelos prints. Falta o olhar humano nos prints de 320, 768 e 1280 px.

**Limites:** testes de navegador que dependem de banco não rodaram aqui (CI). A medida de axe foi pulada.

**O que o Vigia precisa medir:**
- `/` e `/app/ranking` em 320, 768 e 1280 px: fundo branco, cartões com borda visível, ordem por margem e coluna Posição de 1 a N.
- `/app/ranking/acao/TEST1` (logada) em 320, 768, 1024, 1280 e 1440 px: vãos entre grupos de indicadores (máximo 48 px), ordem dos 20 `[data-field]`, rolagem lateral só fora de 320 e 768 px.
- `/ranking` público e a home sem login: as mesmas 3 empresas na mesma ordem da API (ordem do servidor, sem reordenar na tela).
- Página pública da empresa: "Xº lugar" bate com a posição do servidor.

## 8. Ajustes depois da revisão da Lupa

Relato da Lupa em `site-branco-qa/revisao-lupa.md` (fora do repositório). Cinco itens, na ordem do pedido:

1. **`public/llms.txt`, linhas 12 e 13 (MÉDIO):** "preservando a ordem e os indicadores da fonte" virou "ordenado pela margem de segurança e com os indicadores da pesquisa publicada".
2. **`src/components/home/public-home.css`, `.ph-hero-layout` (tema claro):** o degradê `surface`, `inset`, `graphic-surface` virou `background: var(--ediv-surface)`, branco sólido. Borda e raio não mudaram. O comentário foi atualizado. O tema escuro não mudou: a regra `:root[data-theme="dark"] .ph-hero-layout` continua definindo `--ediv-inset`, e as regras `::before` e `::after` do escuro também não foram tocadas.
3. **`marginSortValue` (`src/lib/marketData.ts`):** a função não tinha uso em `src`. Só dois testes em `tests/market-ui.test.mjs` a usavam (o valor 40,07 e o caso sem preço-teto). Os dois passaram a checar `margin.percent` direto: `Number(view.margin.percent)` igual a 40,07, e `noCeiling.margin.percent` igual a null. Os import e a função foram removidos. A cobertura da ordem não mudou, porque ela está nos testes de `orderByDisplayedMargin`.
4. **Esqueletos com `bg-evo-border/20` (quase somem sobre o branco), trocados por `bg-evo-bgSec` sem mudar tamanho:**
   - `src/components/PageContent.tsx` (1 bloco)
   - `src/components/PublicCompanySkeleton.tsx` (9 blocos, todas as ocorrências de `/20`)
   - `src/components/RankingHighlights.tsx` (1 bloco)
   - `src/components/home/ResearchSample.tsx` (2 blocos)

   Não foram trocados os blocos com `bg-evo-border/30`, `/40` ou `/60`, porque são mais opacos e não estão no critério. No tema escuro, esses esqueletos passam a usar o `--ediv-inset` do escuro, em vez da transparência da borda. Não medi o contraste no escuro.
5. **`docs/RANKING-PUBLICO.md`, linha 19:** agora diz que a rota pública devolve as três empresas de maior margem de segurança, numeradas de 1 a 3 nessa ordem. A frase seguinte, sobre a home mostrar três empresas, continua na linha 20.

**Validações (depois dos ajustes):**
- `npm run lint`: saída 0
- `npx tsc -b --noEmit`: saída 0
- `npm test`: 333 de 333 passam (na primeira rodada, 1 falha por causa da conversão de `margin.percent`, string formatada, corrigida com `Number` e rodada de novo)
- `npm run build`: saída 0
- `node --test tests/seo.dist.mjs`: 9 de 9 passam
- `npm run test:public-home`: saída 0, 10 PASS

## 9. Ressalvas do Vigia (relato em `site-branco-qa/relato-vigia.md`)

**(A) Indicadores da página da empresa em 1024 px.** `src/components/stock-make/StockMake.tsx`: o contêiner dos grupos de indicadores passou de `lg:columns-2 lg:gap-x-16` para `xl:columns-2 xl:gap-x-16`. Assim, de 1024 a 1279 px fica uma coluna, e as duas colunas começam em 1280 px. Mantidos: `break-inside-avoid`, a ordem do DOM e o vão de 48 px.

Diferença de altura entre a coluna mais alta e a mais baixa (medida no navegador, do topo do primeiro grupo à base do último):

| Largura | Antes | Depois |
|---|---|---|
| 1024 px | 2 colunas, diferença 442 px | 1 coluna, diferença 0 |
| 1280 px | 2 colunas, diferença 250 px | 2 colunas, diferença 250 px (sem mudança) |
| 1440 px | 2 colunas, diferença 146 px | 2 colunas, diferença 146 px (sem mudança) |

- Vão entre grupos de indicadores: 48 px em 1024, 1280 e 1440 px, depois da mudança.
- Ordem dos 20 campos `[data-field]`: igual em todas as larguras.
- **Gráficos (`ResultsCharts`): não mudaram.** Medi o mesmo problema em 1024 px: diferença de 96 px entre colunas, igual antes e depois. É bem menor que os 442 px dos indicadores. Não apliquei o critério, como pedido.
- **Ponto em aberto:** em 1280 e 1440 px a diferença continua em 250 e 146 px. O pedido era só 1024 px, então não mexi. Se o dono achar que isso ainda parece espaço em branco, é outra decisão.

**(B) Seletor "Maior margem de segurança" cortado em `/app/ranking`.** `src/pages/IncomeRanking.tsx`: a grade dos filtros (dentro de `MobileDisclosure`) tinha `sm:grid-cols-3`, com colunas iguais que ficavam estreitas demais para o texto da opção mais longa. Agora as trilhas são dimensionadas pelo conteúdo:
- modo de dividendos (setor e ordem): `sm:grid-cols-[minmax(0,1fr)_minmax(max-content,1.4fr)]`;
- demais modos (setor, prazo e ordem): `sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(max-content,1.4fr)]`.

O texto da opção não mudou. A largura mínima da coluna do seletor vem do maior conteúdo dele.

Medido com o filtro aberto; o texto mede 210 px (canvas, com a fonte do seletor):

| Largura | Antes (caixa / largura útil) | Depois (caixa / largura útil) | Cabe o texto | Rolagem lateral |
|---|---|---|---|---|
| 320 px | recolhido (sem medida) | 288 / 286 | sim | não |
| 768 px | 211 / 209 | 376 / 374 | sim | não |
| 1280 px | 221 / 219 | 394 / 392 | sim | não |

Antes, a largura útil (209 e 219 px) menos o padding e a seta nativa ficava abaixo dos 210 px do texto. O corte foi visto pelo Vigia em 1280 px; a conta de largura confirma a mesma causa em 768 px. A medida "depois" é de largura, não de captura visual.

**Validações depois dos ajustes:** `npm run lint` saída 0; `npx tsc -b --noEmit` saída 0; `npm test` 333 de 333; `npm run build` saída 0; `npm run test:public-home` saída 0, 10 PASS.

**Limites:** não rodei Safari ou iPhone, nem testes de navegador com banco (CI). Não gerei captura nova; a medida é de geometria no navegador.

## 10. Grade do filtro revertida fora do modo de dividendos

Motivo: no modo demonstração, "Todos os setores" e "Todos os prazos" passaram a cortar em 640 e 1024 px com a grade por conteúdo. A trilha por conteúdo ficou só no modo de dividendos.

`src/pages/IncomeRanking.tsx`, grade do `MobileDisclosure`. Diff da linha em relação a 7f8b6a0:

```diff
-            contentClassName="grid min-w-0 gap-3 sm:grid-cols-3"
+            contentClassName={`grid min-w-0 gap-3 ${
+              dividendMode
+                ? "sm:grid-cols-[minmax(0,1fr)_minmax(max-content,1.4fr)]"
+                : "sm:grid-cols-3"
+            }`}
```

- Modos antigo e demonstração: a classe gerada é `grid min-w-0 gap-3 sm:grid-cols-3`, igual à de 7f8b6a0 (linha 767 do original).
- Modo de dividendos: mantém a trilha por conteúdo da seção 9 (B).

**Validações:** `npm run lint` saída 0; `npx tsc -b --noEmit` saída 0; `npm test` 333 de 333; `npm run build` saída 0; `npm run test:public-home` saída 0, 10 PASS.

**Não medido:** o corte do modo demonstração em 640 e 1024 px não foi medido de novo nesta rodada. A reversão é a classe original, então o comportamento deve voltar ao de 7f8b6a0. Pede medida do Vigia nessas larguras.

## 11. Testes da CI

Contexto: o check `quality`, passo `test:browser`, da PR #63 falhou no commit bdaa0ef. Só os testes mudaram; nenhum arquivo de produto. Sem commit. Os testes rodaram aqui com o mesmo código da CI, sem banco.

### Arquivos alterados

- `tests/stock-theme.browser.mjs` (linhas 264 a 333): no tema claro, `.figma-stock` é `rgb(255, 255, 255)`. O filtro de brancos foi reescrito: um bloco branco sem borda sobre um pai branco é a falha que faria algo sumir (lista `vanishing` vazia); cada bloco branco com borda precisa de `border-width` >= 1 px e cor diferente do branco. O tema escuro continua exigindo que a folha não seja branca.
- `tests/public-rankings.browser.mjs` (dados do teste, sem mexer em produto nem em fixture compartilhada):
  - Dados sintéticos (linhas 44 e 88): a margem de pesquisa de cada empresa vem de `syntheticResearchMargin`. `entries[3..88]` (87 empresas sem cotação) têm 5,00%; `entries[1]` tem 15,00%; `entries[89]` tem 7,00%; `entries[0]` (cotação 0,80) e `entries[2]` (cotação defasada 0,90) continuam com cotação.
  - Conta à mão, da maior margem para a menor: 20,00% (`entries[0]`, mercado), 15,00% (`entries[1]`, pesquisa), 10,00% (`entries[2]`, defasada), 7,00% (`entries[89]`), 5,00% (`entries[3..88]`, por rank). Top 3: 0, 1 e 2, com um cartão de cada estado.
  - Cartões da home (linhas 393 a 400): `shown = [entries[0], entries[1], entries[2]]`, com `margins.first` (mercado), `margins.research` + "da pesquisa" e `margins.stale` + "defasada".
  - Páginas abertas (linhas 457 a 568): 1º lugar, `entries[0]`, mercado, cotação R$ 0,80; 2º lugar, `entries[1]`, pesquisa, cotação indisponível; 3º lugar, `entries[2]`, defasada; 4º lugar, `entries[89]` (7,00%), fechada (`noindex, nofollow`, sem canonical). Cada página confere o texto "Xº lugar na publicação mais recente" do `entry.rank` (`src/pages/PublicStock.tsx`, linha 207).
  - Lista logada (linhas 754 a 765): primeiro `entries[0]` com 20,00%; a ordem completa é `[0, 1, 2, 89, 3..88]`, conferida contra a ordem por margem.
  - Cálculo de `margins` (linhas 162 a 170): `research` vem de `researchMarginPercent("0.15")` e confere com "15,00%"; a asserção de `margins` falha se a conta mudar.
  - Lista logada da empresa (linha 797): a linha de `entries[1]` mostra `margins.research` (15,00%).
  - 320 px (linha 968 em diante): a página pública testada é `entries[0]` no estado de mercado (quote `market`), então os prints `public-quote-320` e `public-indicators-320` mostram o mercado.
  - 320 px claro (linha 1265): a folha é branca, não mais diferente de branco.
- `tests/dividend.browser.mjs`:
  - Helper `expectedDisplayOrder()` (linha 195), escrito no próprio teste: maior margem exibida primeiro, margem ausente no fim, empate pelo rank da pesquisa. Não importa `ranking-order.mjs`. Usado nos blocos de ordem, de filtros e de "Próxima".
  - Tabela (linhas 422 a 446): a Posição (célula 0) vale 1 a N; as células de dados passam a ser lidas com `position + 1`.
  - Filtros (linhas 623 a 632): ao escolher "safety" de novo, a lista continua com 20 linhas, e a comparação usa `slice(0, 20)`.
  - Publicação anterior (linha 661): a primeira linha é 89,00% (margem = índice/100 nessa versão), não 0,00%.
  - Histórico com busca (linhas 673 a 680, 686 a 690, 1233, 1348, 1394): a TIMS3 fica abaixo das 10 primeiras linhas, então é achada pela busca.
  - "Próxima pesquisa" (linhas 745 a 752): segue a ordem por margem, então o vizinho de TIMS3 é `expectedDisplayOrder()` na posição seguinte.
  - Destaques da home (linhas 1280 a 1335): os três destaques são o top 3 por margem exibida, nessa ordem; a asserção sobre TIMS3 e ALOS3 saiu. O líder da ordem de pesquisa recebe cotação de mercado de R$ 0,01 só nesse bloco (margem ainda no top 3); o card mostra "Preço de mercado" R$ 0,01 e a margem sem "da pesquisa", e os outros dois mostram "da pesquisa". A cotação anterior é devolvida ao fim do bloco.
  - Filtro "safety" (linha 639 em diante): depois de escolher a ordem, a tabela tem 10 linhas (`toHaveCount(10)`), antes do "Ver mais".
  - Texto do título da margem (linha 479): "Preço-teto da pesquisa." (sem "cotação brapi.dev"). Tooltip do preço (linha 1449): `/Cotação de mercado\./`.
- `tests/qa-margem.browser.mjs` (linha 238): busca por PETR4 antes da primeira asserção, porque a tabela ordena por margem.

### Varredura das suposições (todos os `tests/*browser*.mjs`)

| Suposição antiga | Onde (arquivo:linha) | O que foi feito |
|---|---|---|
| Fundo da folha não branco | `stock-theme.browser.mjs:267` a `:287` | reescrito (branco no claro) |
| Fundo da folha não branco | `public-rankings.browser.mjs:1205` | igualdade com branco no claro |
| Top 3 = `entries[0..2]` (expectativa do brief) | `public-rankings.browser.mjs`, dados sintéticos (linhas 44 e 88) | o fixture ganhou margens de pesquisa: top 3 = `entries[0..2]` (mercado, pesquisa, defasada) |
| Página pública de `entries[0]` com cotação de mercado | `public-rankings.browser.mjs:457` a `:568` | mantida: mercado, pesquisa, defasada e fechada (`entries[89]`) |
| Lista logada na ordem de `entries` | `public-rankings.browser.mjs:754` a `:765` | ordem por margem (`expectedOrder`) |
| Primeira linha = `entries[0]` / TIMS3 | `dividend.browser.mjs:673`, `:686`, `:1233`, `:1348`, `:1394`; `qa-margem.browser.mjs:238` | busca pelo ticker |
| Coluna Posição ausente, células em índice 0..6 | `dividend.browser.mjs:422` a `:446` | Posição 1..N; células com `position + 1` |
| Seletor "Ordem da planilha" | `dividend.browser.mjs:633` (comentário) e `:634` a `:636` (asserção das duas opções) | sem troca; o comentário diz que a opção saiu |
| Ordem de "Próxima pesquisa" = `entries[1]` | `dividend.browser.mjs:745` a `:752` | vizinho pela ordem de margem |
| Três destaques = TIMS3 e ALOS3 | `dividend.browser.mjs:1296` a `:1310` | top 3 por margem exibida |
| Texto "Cotação brapi.dev" no título e no tooltip | `dividend.browser.mjs:479`, `:1449` | textos novos |
| Cotação 89% vs 0% (versão anterior) | `dividend.browser.mjs:661` | 89,00% |
| `slice(0, 10)` com 20 linhas visíveis | `dividend.browser.mjs:632` | `slice(0, 20)` |
| Cards públicos com fundo não branco | `public-home.browser.mjs:417` | sem mudança: passa no `test:public-home` (cards mantêm superfície) |
| `brapi.dev` e `AGF` | `qa-margem.browser.mjs:115`; `stock-theme.browser.mjs:129`, `:137`; comentários em `browser.mjs:59`, `browser-experience.mjs:47`, `dividend.browser.mjs` e `public-rankings.browser.mjs:145` | são dados do mock (`source`, nome do evento) e comentários; nenhuma asserção de texto visível |
| "não respondeu" | `browser.mjs:970` | texto do assistente (`EdivAssistant.tsx`), existe no produto; não é desta missão |
| Ordem da tabela ou posição | `browser.mjs`, `browser-experience.mjs`, `notifications.browser.mjs` | sem asserção de ordem do ranking; a tabela "Ativos a publicar" (`browser-experience.mjs:740`) é da equipe e não muda |
| Legenda dos proventos, `priceCaption`, "três primeiras" | nenhum arquivo de navegador | sem ocorrência |

### Resultados (executados aqui)

| Comando | Resultado |
|---|---|
| `node --check` em `stock-theme`, `public-rankings`, `dividend`, `qa-margem` e `figma-stock` | saída 0 |
| `node tests/stock-theme.browser.mjs` | saída 0, 6 PASS (claro e escuro) |
| `node tests/public-rankings.browser.mjs` | saída 0, 10 PASS |
| `node tests/dividend.browser.mjs` | saída 0, 15 PASS |
| `node tests/qa-margem.browser.mjs` | saída 0, 1 PASS |
| `npm run lint` | saída 0 |
| `npx tsc -b --noEmit` | saída 0 |
| `npm test` | 333 de 333 passam |
| `npm run build` | saída 0 |
| `npm run test:public-home` | saída 0, 10 PASS |

**Rodada final (revisão da Lupa, seção 12):** `node --check` em `dividend` e `public-rankings` saída 0; `public-rankings` saída 0, 10 PASS; `dividend` saída 0, 15 PASS; `stock-theme` saída 0, 6 PASS; `qa-margem` saída 0, 1 PASS; `npm test` 333 de 333; `npm run lint`, `npx tsc -b --noEmit` e `npm run build` saída 0.

### Não executados

- `figma-stock.browser.mjs`: `node --check` saída 0. Rodei com Vite em `127.0.0.1:4332` (autorizado pelo Orquestrador) e o teste falhou em `figma-stock.browser.mjs:77`: a tabela do ranking veio com 0 linhas (esperado 10). Causa verificada: o Vite encaminha `/api` para `127.0.0.1:3001`, que está fora (a 4332 responde 502 em `/api/rankings`), e o MySQL está desligado. Não é suposição desta missão, então não alterei o teste. Para rodar aqui, falta a API com banco; a CI tem o banco. Servidor parado depois do teste.
- `browser.mjs`, `browser-experience.mjs` e `notifications.browser.mjs`: precisam de API e MySQL reais. Não executados aqui; a varredura acima foi por leitura e busca de padrões.

### Limites e pontos para decisão

1. **Cobertura pública (resolvida nesta rodada):** os três estados voltam ao top 3 pelos dados do próprio teste. Mercado (`entries[0]`, 20,00%), pesquisa (`entries[1]`, 15,00%) e defasada (`entries[2]`, 10,00%). A fixture compartilhada não mudou; só o `syntheticResearchMargin` do `public-rankings.browser.mjs`.
2. **Limite que sobra:** a lista logada completa passa a ter ordem quase igual à de rank (só `entries[89]` sai do lugar). Ela ainda testa a ordem por margem, mas distingue menos do que a versão anterior.
3. **Dado do teste, não do produto:** as margens de pesquisa do fixture são sintéticas (5,00% a 20,00%). Os números de tela foram conferidos à mão, mas não há comparação com uma publicação real.
4. **Rolagem da CI:** a CI para na primeira asserção falha de cada teste. Por isso rodei os testes localmente até o fim, e a varredura cobre os blocos seguintes.

## 12. Próximo passo

Revisão pelo Lupa do diff completo, depois o Vigia mede a lista da seção 7 (antes e depois). As dúvidas 1 a 6 aguardam decisão do Orquestrador. Sem commit até a revisão.
