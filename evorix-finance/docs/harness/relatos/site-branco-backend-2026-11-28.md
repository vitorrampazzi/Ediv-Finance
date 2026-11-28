# Relato: backend do site branco (ordem por margem, top 3 pública e textos sem terceiros)

Data: 2026-11-28
Papel: Backend (Tijolo)
Worktree: `site-branco-2026-11-28`, a partir de `7f8b6a0`. Nome completo da branch omitido, por ser repositório público. Caminhos abaixo são relativos a `evorix-finance/`.
Sem commit, sem `git add`, sem push, sem deploy, sem banco de produção, sem `harness claim`, sem edição de `docs/harness/state.json`. Pasta principal não tocada.

## 1. Arquivos alterados e contrato de `ranking-order.mjs`

Arquivos deste papel:

- `ranking-order.mjs` (novo): comparador da ordem do ranking.
- `ranking-order.d.mts` (novo): tipos do comparador.
- `tests/ranking-order.test.mjs` (novo): 11 testes com dados fictícios.
- `package.json`: só acrescentado `tests/ranking-order.test.mjs` ao script `test`.
- `server/public-ranking.js`: seleção das 3 de maior margem exibida, ordem e renumeração `rank` 1, 2, 3. Formas de `publicRanking(row, quotes?)` e `publicRankingWithMarket(row, { quotes, market })` mantidas. O `quotes` de `publicRanking` é opcional, com `Map` vazio por padrão.
- `server/rankings.js`: só a rota `GET /public`. Cotações de todas as empresas da publicação em uma chamada `quoteService.canonicalQuotes(tickers)`. O `try/catch` continua.
- `server/market/price-series.js`: só as 3 frases de `notes`.
- `tests/market-fixture.mjs`: só a função `publicWithMarket`, que agora ordena e escolhe as 3 pela margem exibida. Import de `orderByMargin`.
- `tests/ranking-market.test.mjs`: expectativas da rota pública trocadas (ordem por margem e `rank` 1, 2, 3) e 2 testes novos: ausente vai para o fim e publicação com menos de 3 empresas; cotação defasada que falha depois.
- `tests/qa-margem.test.mjs`: expectativas do teste "A pelas rotas" trocadas para a ordem por margem.
- `tests/price-series.test.mjs`: duas frases antigas trocadas pelas novas (linhas 434 e 687).
- `docs/MARGEM-E-HISTORICO.md`: bloco de `GET /api/rankings/public` atualizado.

Não tocados, como pedido: `safety-margin.mjs` e `.d.mts` (diff vazio), `server/market/ranking-market.js`, `quote-service.js`, `brapi-provider.js`, `server/market.js`, `server/market-service.js`, rotas logadas, `server/migrations/`, `server/data/`, `src/`, `public/`, `index.html`, `tests/*.browser.mjs`, `tests/fixture.mjs`.

Os demais arquivos que aparecem em `git status` (`src/`, `public/llms.txt`, `tests/market-ui.test.mjs`, `tests/live-quotes.test.mjs`, `tests/site.test.mjs` e outros) são do Pincel. Não os editei.

Contrato final de `ranking-order.mjs`:

```
compareRankingOrder(a: { margin, rank }, b: { margin, rank }): number
  negativo se a vem antes de b; 0 se empatam por margem e rank.
orderByMargin<T>(items: T[], read?: (item: T) => { margin, rank }): T[]
  devolve array novo; read padrão é o próprio item; não altera o original; estável.
margin: string | number | null | undefined
  ausente = null, undefined, NaN, Infinity, texto vazio ou só espaços, texto que não
  seja decimal simples (ex.: "abc", "1e3", "R$ 5", "5,00"), objeto ou array.
  Texto decimal ("10.00", "-20.00") e número são comparados pelo valor.
rank: number finito é válido; qualquer outro valor vai depois dos válidos.
```

Ordem: maior margem primeiro; negativa abaixo de zero; ausente no fim (depois das negativas); empate de margem pelo menor `rank`; ausentes também se desempatam por `rank`. O módulo não importa `safety-margin.mjs`, não contém as palavras "ceiling" nem "teto" (verificado por teste que lê o arquivo) e não arredonda.

## 2. Como a rota pública escolhe e ordena

1. A rota lê a última publicação e pede as cotações de todas as empresas dela em uma só leitura da lista geral (`canonicalQuotes`).
2. Para cada empresa, a margem exibida é `market.safetyMargin.percent`: cotação válida; senão a última cotação válida (defasada, `basis: "stale"`); senão a margem da pesquisa; senão `null`.
3. `orderByMargin` ordena pela margem exibida, com o `rank` da pesquisa como desempate. As 3 primeiras ficam, com `rank` 1, 2, 3.
4. Sem cotação e sem lista: a ordem e as margens são as da pesquisa. Com cotação defasada: a ordem segue o último valor válido. Com a leitura da lista falhando: a rota responde 200 pela margem da pesquisa, como antes.
5. Empresa sem margem nenhuma vai para o fim; se nenhuma tiver margem, devolve as 3 primeiras pela ordem da pesquisa, sem erro.

Forma do corpo: `id`, `title`, `updatedAt`, `totalEntries`, `entries` e `market` (mesmas chaves de antes). Cada entrada: `rank`, `ticker`, `companyName`, `dividendAnalysis` (mesmas 3 chaves), `market` (só `quote` e `safetyMargin`). Não saem `ceilingPrice`, `referencePrice`, `researchPrice` nem `updatedOn`; teste confere com `JSON.stringify`. Nenhuma empresa fora das 3 aparece.

Cenário do brief (5 empresas, cotações 5, 8, 10, 12, 4, teto 10,00): a rota devolve BBSE3 (60.00, rank 1), PETR4 (50.00, rank 2) e VALE3 (20.00, rank 3), com uma única leitura da lista geral (`listCalls() === 1`). Coberto por "A pelas rotas" em `tests/qa-margem.test.mjs`.

## 3. Ocorrências de brapi e AGF no servidor

Busca: `grep -rniE "brapi|\bAGF\b" server api --include=*.js --include=*.mjs`. Antes: 84 linhas. Depois: 81 linhas. A pasta `api` tem só `handler.js`, sem ocorrências.

(a) Mantidas, com a razão. Código, identificador, URL, comentário, log ou contrato interno:

- `server/config.js`: nomes de variáveis de ambiente (`BRAPI_API_KEY`, `BRAPI_PLAN`, `BRAPI_DAILY_BUDGET`) e funções de plano. Não chegam à tela.
- `server/market/brapi-provider.js`: módulo do adaptador, URLs da API, nome de evento de log `brapi_call`, `name: "brapi.dev"` do provedor. Contrato interno.
- `server/market/plans.js`: nomes de planos e comentários.
- `server/market/daily-closes.js`: `closesSource = "brapi_list"`, valor de origem gravado no banco. Contrato interno.
- `server/market/quote-service.js`: `const source = "brapi.dev"` (contrato, D7), chave de cooldown `brapi:cooldown`, chave de uso `brapi:usage:<dia>`, comentários.
- `server/market/price-series.js`: imports, comentários, nomes de variáveis, valores `source: "brapi"` e `"agf"` de pontos e segmentos (contrato interno), evento de log `price_source_conflict`. Os valores de `source` saem no corpo da rota logada de série de preços; ver dúvida 1.
- `server/market/validation.js`, `server/market/market-session.js`: comentários.
- `server/market-service.js`: criação do provedor, chave de cache, comentários.
- `server/market.js:111`: `source: "brapi.dev"` (contrato, D7).

(b) Trocadas, com a frase antiga e a nova. Estavam no campo `notes` do histórico de preços (chega à tela):

1. Antiga: "Preços ajustados por proventos e eventos pela brapi, sem ajuste próprio da Escola."
   Nova: "Preços ajustados por proventos e por eventos (desdobramento, grupamento e bonificação)."
2. Antiga: "O histórico mais antigo da AGF foi ajustado por um método não documentado e não é usado."
   Nova: "O trecho mais antigo do histórico mistura bases de preço e não é usado."
3. Antiga: "A brapi não respondeu agora; o histórico dela vem da última consulta válida."
   Nova: "O histórico de preços vem da última consulta válida."

Nenhuma outra frase de texto de tela com brapi ou AGF foi achada no servidor. Não mudei `source`, nomes de evento, `brapiPaths`, chaves de cache nem comentários. Frases antigas que ainda aparecem: nenhuma em `server/` ou `tests/`, exceto as novas.

Os textos novos não contêm "tempo real", "com atraso", travessão nem nome de empresa.

## 4. Testes e comandos (cada um com o resultado)

Rodados nesta máquina:

- `node --test tests/ranking-order.test.mjs`: 11 de 11 passaram.
- `node --test tests/public-ranking.test.mjs tests/qa-margem.test.mjs tests/ranking-market.test.mjs tests/api-resilience.test.mjs tests/price-series.test.mjs tests/backend-evolucao.test.mjs`: 65 de 65 passaram.
- `node --test tests/ranking-market.test.mjs` (depois dos testes novos): 11 de 11 passaram.
- `npm run lint`: saída 0.
- `npx tsc -b --noEmit`: saída 0.
- `npm test`: 331 de 331 passaram, saída 0. Nenhum teste do Pincel falhou nesta rodada.
- `npm run build`: saída 0.
- `node --test tests/seo.dist.mjs`: 9 de 9 passaram.

Durante o trabalho, os testes de `ranking-market.test.mjs` que quebraram foram os da rota pública com a ordem antiga. Eles foram atualizados pela nova regra. Os demais falhos eram cascata: o teste da rota com a lista falhando não restaurava `brapi.failList` antes de falhar. Depois da atualização, nada falhou.

Não executados aqui (sem MySQL; rodam na CI):

- `tests/dividend.integration.mjs` (linhas 59, 198, 308, 369): conferido por leitura. Os asserts de `rank` [1, 2, 3] e `totalEntries` continuam válidos. Não precisou de mudança. Não executado (CI).
- `tests/market-no-migration.integration.mjs` (linhas 129 a 135 e 209): a publicação tem uma só empresa; a ordem não muda o resultado. Não precisou de mudança. Não executado (CI).
- `tests/public-rankings.browser.mjs` e demais `*.browser.mjs`: de navegador, do Pincel e da CI. Não executados.
- `tests/production-smoke.mjs`: não foi tocado nem executado; aponta para produção.

## 5. Limites, dúvidas e o que o Pincel e o Vigia precisam saber

- `rank` público agora é 1, 2, 3 pela margem exibida, não pela ordem da pesquisa. Quem mostra a ordem da pesquisa no site deve usar o `rank` do corpo público, não o da publicação.
- As 3 páginas de empresa podem mudar durante o dia: a margem exibida muda com a cotação, e a empresa do 3º lugar pode trocar entre duas consultas. A troca fica dentro da janela de cache de 60 segundos da rota.
- Empresa sem cotação na lista usa a margem da pesquisa e pode entrar no top 3 (ex.: caso do teste com VIVT3, margem de pesquisa 20.00 acima de empresas com cotação de margem menor).
- `tests/market-fixture.mjs` (`publicWithMarket`) mudou de comportamento: agora calcula e ordena as 3 a partir de todas as empresas da publicação. Não encontrei nenhum chamador desta função nos testes. O Pincel deve confirmar se usa.
- O teste de cotação defasada confere a ordem e a margem (50.00), mas não confere explicitamente `basis: "stale"`. Fica como ponto de atenção para o Vigia.

Dúvidas para o Orquestrador:

1. `source: "brapi.dev"`: pelo código (`server/market/quote-service.js`, linhas 79 e 403), o objeto de cotação resumida carrega esse campo, e ele vai em `market.quote` do corpo público. Não confirmei por teste. Mantive porque o brief pede (D7). Se a tela mostrar esse campo, é frase que chega à tela e precisa de decisão.
2. Valores `source` "brapi" e "agf" em pontos e segmentos da série de preços (rota logada) continuam: são contrato interno. Se o Pincel os exibir como texto, é outra decisão.
3. `public/llms.txt` aparece modificado no worktree, mas não é meu. Não verifiquei se contém brapi ou AGF, porque o brief limita a varredura a `server` e `api`.

## 6. Próximo passo

1. Orquestrador: decidir as dúvidas 1 e 2 (campo `source` na tela).
2. Pincel: confirmar que a tela usa `rank` e `market` do corpo público e que o fixture novo não quebra nada da tela; ele já tem `public/llms.txt` no diff.
3. Vigia: rodar a CI (`dividend.integration.mjs`, `market-no-migration.integration.mjs`, browsers) e checar o caso de cotação defasada com o `basis` explícito.
4. Chave: a publicação só depois dessa rodada e da revisão. Este papel não fez commit.
