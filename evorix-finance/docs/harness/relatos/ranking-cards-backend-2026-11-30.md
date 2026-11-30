# Relato backend: vídeos das aulas só com conta (Parte A) e varredura das APIs (Parte B)

Data: 30/11/2026. Branch da missão `ranking-cards-2026-11-30`, a partir de `origin/main` 83856e2 (#63). O worktree é compartilhado com o Pincel, que mexe em `src/`, nos testes de navegador e em `package.json`. Este executor não toca esses arquivos.

## Parte A: vídeos só com conta

### Arquivos alterados
- `server/learning-content.js`: campo `videoEmbedUrl` em cada uma das 7 aulas, logo depois de `title`, com os mesmos valores do catálogo `src/lib/learningCatalog.ts` (linhas 26 a 62). Um comentário sobre o ramo do visitante. `serializeLessons` não mudou.
- `tests/learning.test.mjs`: 3 testes novos e o import de `approvedVideoEmbed`.
- `tests/public-cache.test.mjs`: 1 teste novo, com sessão, e um mock da leitura de sessão.
- Este relato.

Não alterados por este executor: `server/learning.js`, `server/app.js`, `src/`, `scripts/`, `package.json`, `docs/harness/state.json`.

### Decisões
- O visitante continua com a lista explícita de campos de `serializeLessons(false)`. Não foi trocada por lista de campos proibidos. O teste de visitante falha se alguém acrescentar o campo a esse ramo.
- O teste de sessão anterior usava um cookie que não passa no formato de token (43 caracteres). A rota tratava o pedido como visitante e o teste não exercitava sessão. O teste novo usa um token com formato válido e mock apenas da leitura de sessão e de progresso, sem banco. Nenhum outro SQL foi liberado.
- O brief dizia que `approvedVideoEmbed` já estava importado no teste. Não estava. Acrescentei o import. A função não foi alterada.

### Testes novos
1. `visitante nunca recebe vídeo` (`tests/learning.test.mjs`): 7 ids distintos de 11 caracteres; `JSON.stringify(serializeLessons(false))` sem `videoEmbedUrl`, `youtube`, `vimeo`, `embed` e sem nenhum dos 7 ids.
2. `membro recebe as 7 URLs de vídeo, todas aprovadas por approvedVideoEmbed` (`tests/learning.test.mjs`).
3. `URLs de vídeo têm só o formato do YouTube sem nada além do id` (`tests/learning.test.mjs`).
4. `/api/learning com sessão continua no-store e devolve as 7 URLs` (`tests/public-cache.test.mjs`).

### Prova de que o teste de visitante pega regressão
Em uma cópia de rascunho fora do repositório, `videoEmbedUrl` foi acrescentado ao ramo do visitante. Resultado: 2 testes falharam (o teste de visitante novo e o teste de serialização que já existia). O repositório não foi alterado.

### Comandos e resultados
- `git grep -n videoEmbedUrl -- server`: 7 ocorrências, todas em `server/learning-content.js`. Passou.
- `git grep -n "Cache-Control" -- server/learning.js`: sem resultado (a rota não define cabeçalho). Passou.
- Varredura dos 7 ids em `server`, `tests`, `api`, `scripts`, `site-pages.mjs` e `public`: só `server/learning-content.js`. Passou.
- Verificação por Node: 7 ids distintos; visitante sem vazamento; membro com URL em todas as aulas. Passou.
- `node --test tests/learning.test.mjs`: 6 de 6 passaram (3 antigos e 3 novos).
- `node --test tests/public-cache.test.mjs`: 5 de 5 passaram (4 antigos e 1 novo).
- `npm run lint`: saiu com código 0.
- `npx tsc -b --noEmit`: saiu com código 0.
- `npm test`: 337 de 337 passaram, saída 0. A execução incluiu as alterações do Pincel presentes no worktree naquele momento.
- `npm run build`: não executado, conforme o brief.

### Consumidores conferidos (sem mudança necessária)
- `scripts/prerender.mjs:66` usa `serializeLessons(false)`: o HTML pré-renderizado não recebe URL de vídeo. Conferido pelo código, não por build.
- `server/notifications.js:11` e `:152` usam só `lessons`, `id` e `title`.
- `tests/integration.test.mjs:601` a `:630` comparam visitante e membro com `lessons`. Continuam coerentes sem edição. Não executado aqui (precisa de MySQL; roda na CI).
- `tests/browser-experience.mjs` e `tests/accessibility.browser.mjs`: não executados aqui (navegador). Sem edição. Para o Pincel: o mock de visitante de `tests/accessibility.browser.mjs` (linhas 137 a 150) não traz URL de vídeo, então a tela precisa tratar a aula aberta sem vídeo como visitante.

### Não coberto
- `tests/integration.test.mjs` e `tests/*.browser.mjs`: rodam na CI com MySQL e navegador.
- Build e busca nos arquivos gerados de `dist/`: não executados por este executor.

### Limites a registrar
1. Os vídeos são "não listados" no YouTube. Quem tem conta recebe o link e pode compartilhá-lo. Proteção real exige serviço de vídeo protegido (pendência do dono, nota de contexto, seções 7 e 8).
2. O repositório é público. As URLs continuam legíveis no código e no histórico do Git, mesmo fora do pacote do navegador. O bloqueio vale contra o visitante do site, não contra quem lê o repositório.

### Observação para a Parte B
`GET /api/learning` com sessão devolve `question`, `choices`, `answer` (índice da resposta certa) e `explanation` de todas as aulas. É o desenho atual, registrado como observação e não como defeito.

## Parte B: varredura das APIs (só leitura)

A varredura das APIs foi feita. Achados por gravidade: alta 0, média 2, baixa 3. Um achado médio virou a PR #65 (já publicada). O relatório completo está fora do repositório.
