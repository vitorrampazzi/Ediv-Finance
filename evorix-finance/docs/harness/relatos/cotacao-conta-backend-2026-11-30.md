# Relato backend: cotação por ação só com conta (fase 2)

Data: 30/11/2026. Branch da missão `cotacao-com-conta-2026-11-30`, a partir de `origin/main` 83856e2 (#63). Worktree separado do de cartões de ranking. Nenhum commit, nenhum build, nenhuma consulta a banco ou à produção.

## Resumo da mudança

As rotas de cotação por ação passam a exigir conta, para proteger o limite diário de consultas ao provedor. `/api/market/quote/:ticker` e `/api/market/history/:ticker` respondem 401 a quem não tem sessão, antes de qualquer contador ou chamada ao provedor. `/api/market/quotes` e `/api/market/assets` seguem públicas, porque só leem a lista geral.

## Arquivos alterados

- `server/market.js`: importa `requireAuthenticatedUser` de `./auth.js` e aplica a guarda antes de `quoteLimiter` nas duas rotas por ação. Comentário das linhas 37 a 43 ajustado.
- `tests/market-hardening.test.mjs`: sessão simulada no stub de banco, cookie de teste fictício, retorno de contadores e consultas do stub, teste novo de visitante, e o teste de limite agora envia o cookie.
- `tests/ranking-market.test.mjs`: o teste de cotação por ação envia sessão; teste novo de visitante (401, sem chamada ao provedor, lista continua 200).
- `tests/qa-margem.test.mjs`: as duas chamadas por ação passam a enviar sessão. A de validação (400) continua 400, o que mostra que a validação roda depois da sessão.
- `tests/market-no-migration.integration.mjs`: a chamada por ação usa a conta `a`. Só roda na CI.
- `docs/COTACOES.md`: a seção "Rotas" registra quais rotas exigem conta.
- `docs/MARGEM-E-HISTORICO.md`: uma frase acrescenta "exige conta" à rota de cotação.
- Este relato.

Nenhum arquivo de `src/`, `scripts/`, `api/`, `server/market/`, `server/auth.js`, `server/app.js` ou migração foi alterado.

## Passo 1: quem chama cada rota e de onde vem a chamada ao provedor

| Rota | Chamada ao provedor | Onde está | Quem chama |
|---|---|---|---|
| `GET /api/market/assets` | lista geral (`catalog`), sem teto por ação | `server/market/quote-service.js:475-476` | nenhum chamador em `src/`; só mocks de teste |
| `GET /api/market/quotes` | lista geral (`catalog`), sem teto por ação | `server/market/quote-service.js:482-491` | nenhum chamador em `src/`; só mocks de teste |
| `GET /api/market/quote/:ticker` | lista geral e, com token e código na lista, uma reserva de teto por ação (`market:quote:<ticker>`) | `server/market/quote-service.js:492-526`, reserva em `:505` | `src/hooks/useLiveQuotes.ts:23`, via `useLiveQuote` em `src/components/stock-make/StockMake.tsx:896` |
| `GET /api/market/history/:ticker` | uma reserva de teto por ação (`market:history:<ticker>:<range>`) | `server/market/quote-service.js:586-617`, reserva em `:604` | nenhum chamador em `src/` |

A busca de chamadores cobriu `src`, `scripts`, `api`, `site-pages.mjs`, `tests`, `docs` e a raiz de `.github`, por caminho literal e por montagem de texto. A raiz de `.github` não tem nenhuma ocorrência.

Regra de parada: nenhuma página pública chama as duas rotas por ação. `PublicStock` (`src/pages/PublicStock.tsx`) usa `MarketQuotePanel` com dados que chegam por props, de `/api/rankings/public`. O único chamador de `useLiveQuote` é `StockMake`, que só aparece em `StockResearch` (`src/App.tsx:186-187`), dentro do layout logado. A pré-renderização e `site-pages.mjs` não citam essas rotas.

A tabela preliminar estava certa. Nenhuma correção foi necessária.

## Decisões

- A guarda vem antes de `quoteLimiter` e `providerLimiter`. Visitante recebe 401 sem gravar no contador do MySQL (`market` e `market-provider`), e o limite por cliente segue igual para quem tem conta.
- O `Cache-Control: no-store` do `router.use` (`server/market.js:50-53`) também cobre o 401.
- Os limites, os corpos de resposta e `/assets` e `/quotes` não mudaram.
- Não houve import circular: `auth.js` não importa `market.js`, e `market.js` só é importado por `app.js` e `portfolio.js`.

## Achados

- Nenhum achado de correção nesta fase. A mudança é a implementação da decisão de produto.
- Impacto ao usuário: visitante que chamar `/api/market/quote/:ticker` ou `/api/market/history/:ticker` passa a receber 401. Nenhuma tela pública chamava essas rotas. A página logada da empresa segue igual para quem tem conta.

## Comandos e resultados

- `node --test tests/market-hardening.test.mjs tests/ranking-market.test.mjs tests/qa-margem.test.mjs`: 40 de 40 passaram, saída 0.
- `npm run lint`: saída 0.
- `npx tsc -b --noEmit`: saída 0.
- `npm test`: 335 de 335 passaram, saída 0.
- Telas com API simulada, um por vez, com conferência de porta antes de cada uma (as portas tinham só conexões em `TIME_WAIT`, sem `LISTEN`):
  - `node tests/stock-theme.browser.mjs` (porta 4193): saída 0, 6 de 6 PASS, 0 FAIL.
  - `node tests/qa-margem.browser.mjs` (porta 4196): saída 0. A saída traz o resumo do teste.
  - `node tests/public-rankings.browser.mjs` (porta 4198): saída 1. Parou na leitura de `dist/index.html` (`tests/public-rankings.browser.mjs:265`), que não existe neste worktree. Não concluído. A falha é a falta do build, não uma checagem de tela que tenha falhado.
  - `npm run test:public-home` (porta 4191): não executado. Lê `dist/index.html` (`tests/public-home.browser.mjs:231`) e sobe o preview de `dist/`. Depende de build, que o brief proíbe neste worktree.
- `git diff --stat`: 7 arquivos, 78 inserções e 8 remoções, nenhum em `src/`.
- Varredura das linhas novas: nenhum travessão, nenhum "tempo real", "com atraso", "brapi", "AGF" ou "snapshot" em texto de tela. As únicas ocorrências são nomes de variável de teste (`brapi.calls`).

## Não executado e por quê

- `test:integration` e `tests/market-no-migration.integration.mjs`: precisam de MySQL descartável. Rodam na CI.
- `npm run test:public-home`, e o trecho de `dist/` de `tests/public-rankings.browser.mjs`: dependem de build, que é proibido neste worktree.
- `tests/stock-theme.browser.mjs` e `tests/qa-margem.browser.mjs` rodam sem build.
- Navegador real com conta: não coberto. Os testes usam API simulada.

## Limite residual

Uma conta gratuita ainda pode gastar o teto diário compartilhado. O limite por cliente é por IP, e o teto diário é global, então a exigência de conta reduz o problema mas não o elimina. O próximo passo seria uma chave por conta, com teto diário por conta.

## Correção da revisão (Lupa)

- Teste novo em `tests/market-hardening.test.mjs`: cookie bem formado sem sessão no banco simulado recebe 401 nas duas rotas por ação, com `no-store`, e não grava nenhum contador no limitador.
- Resultados desta correção: lint saída 0; `npm test` 336 de 336; as três suítes node de mercado 41 de 41.

## Próximo passo

Um build no worktree do Pincel (ou no próprio worktree, quando o Orquestrador autorizar) para rodar `test:public-home` e o trecho de `dist/` de `public-rankings`. Depois, a CI confirma `test:integration`.
