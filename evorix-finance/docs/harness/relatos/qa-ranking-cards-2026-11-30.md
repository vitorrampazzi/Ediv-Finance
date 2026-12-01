# QA: ranking em cartões, menos texto e vídeos só com conta (PR 1) e cotação por ação só com conta (PR 2)

Data: 30/11/2026. Ambiente: Windows, Git Bash, Node 24.20.0, Chrome do sistema (Playwright), somente 127.0.0.1. Nenhum banco, nenhuma produção, nenhum commit, nenhum build fora dos worktrees das PRs.

## Veredito

- **PR 1 (`vitorrampazzi/ranking-cards-2026-11-30`): apto com ressalvas.** Todos os portões e suítes locais passaram. Ressalvas listadas abaixo: nem todas as conferências visuais pedidas foram feitas por captura própria.
- **PR 2 (`vitorrampazzi/cotacao-com-conta-2026-11-30`): apto.** Todos os portões e suítes locais passaram. Não há conferência visual nesta PR porque ela não muda tela; a prova é de API e de telas públicas por teste automatizado.

## Ordem de execução

Tudo em série, um servidor de teste de tela por vez. Antes de cada teste de tela, `netstat -ano` confirmou a porta livre (4191, 4193, 4196, 4198). A prova D4 usou a 4204, também livre antes do uso.

## PR 1: resultados

| comando | resultado |
|---|---|
| `npm run lint` | exit 0 |
| `npx tsc -b --noEmit` | exit 0 |
| `npm test` | 344 de 344 passam |
| `npm run build` | exit 0 |
| `node --test tests/seo.dist.mjs` | 10 de 10 |
| `npm run test:public-home` | exit 0, 10 de 10 PASS (inclui mobile-reduced) |
| `node tests/stock-theme.browser.mjs` | exit 0, 6 PASS |
| `node tests/qa-margem.browser.mjs` | exit 0, 1 PASS |
| `EDIV_DIVIDEND_OUTPUT=... node tests/dividend.browser.mjs` | exit 0, 16 PASS (inclui "Cartões: Expandir/Resumir troca a visão pela URL; valores e posição iguais à linha; ⓘ igual; Limpar filtros mantém a visão") |
| `node tests/public-rankings.browser.mjs` | exit 0, 10 PASS |
| Prova D4 (`prova-d4.mjs`, API simulada, 127.0.0.1:4204, 320 e 1280 px) | exit 0 (ver abaixo) |

## PR 1: varreduras

- `git grep -l -E "youtube|vimeo" -- src`: `src/components/LearningVideo.tsx` e `src/lib/learningCatalog.ts` (esperado pelo critério D4).
- Os 7 ids de vídeo em `src`, `tests`, `server` e `scripts`: só em `server/learning-content.js`.
- `dist/` depois do build: 0 arquivos com qualquer um dos 7 ids.
- Frases antigas (`Como ler o ranking`, `Compare com o mercado`, `Entenda o preço teto`, `Abra a empresa`, `Resumo do ranking`) em `src` e `tests`: só `src/lib/indicatorDefinitions.ts:682` (texto do tooltip, permitido pelo brief) e a regex de verificação em `tests/dividend.browser.mjs:554`.
- Linhas novas do diff com travessão, "tempo real", "com atraso", brapi, AGF, snapshot ou menção a IA: nenhuma, exceto a regex de verificação citada acima.

## PR 1: API e catálogo (script `api-learning.mjs`, sem sessão)

Script importa `server/app.js` e faz `GET /api/learning` em porta efêmera de 127.0.0.1. Variáveis de banco foram preenchidas com valores fictícios apontando para 127.0.0.1:1 (sem serviço), só para o app iniciar.

- Visitante (sem cookie): 200, `Cache-Control: no-store`, 5.139 bytes, `youtube` false, `vimeo` false, nenhum dos 7 ids, sem `videoEmbedUrl`.
- Catálogo com membro (`serializeLessons(true)`): 7 aulas, 7 com URL, todas com id válido.
- Catálogo visitante (`serializeLessons(false)`): 0 URLs de vídeo, 0 ids.

Não exercitado: a resposta de `/api/learning` com sessão de membro pela rede. Exige banco para a sessão; o conteúdo com membro foi conferido direto no serializador.

## PR 1: conferências visuais

Capturas do teste de cartões (`dividend-cartoes/`), vistas pelo QA:
- `cartoes-cartoes-320-light.png`: uma coluna, cartão com borda sobre fundo branco, posição, logo, código, "Teste", nome, preço de mercado, preço teto, margem de segurança, dividendo projetado. Valores: SYN89 margem 89,00%, preço de mercado R$ 19,37, preço teto R$ 32,74, dividendo R$ 2,23. Sem texto cortado.
- `cartoes-cartoes-768-dark.png`: duas colunas, cartões com borda no fundo escuro, sem vão entre cartões. A barra fixa de navegação e o cabeçalho aparecem no meio da página só porque a captura é de página inteira; não é defeito de layout.
- `cartoes-cartoes-1280-light.png`: três colunas (3, 3, 3, 1 cartões na última linha). Sem rolagem horizontal visível.
- `cartoes-linhas-320-light.png`: visão em linhas com posição 1 a 10 e código; a tabela tem rolagem contida dentro dela.
- Números de cartão e linha: a asserção do teste ("valores e posição iguais à linha") passou nos 16 casos. Não refiz a comparação lado a lado de 3 empresas por inspeção própria; a asserção automatizada é a evidência.
- Captura da prova D4 (`d4-visitante-320.png`): o card "Crie sua conta para assistir à aula" aparece no lugar do vídeo; o texto da aula continua visível abaixo ("A parte escrita desta aula continua aberta logo abaixo"). 0 iframes, 0 botões "Carregar vídeo", 0 requisições para youtube ou vimeo, sem "Vídeo em preparação" na aula com vídeo, sem rolagem horizontal. Mesmo resultado em 1280 px.
- Captura da prova D4 do membro (`d4-membro-320.png`): mostra a página inicial do curso, não a aula. A presença do botão "Carregar vídeo" (1 botão, 0 iframes antes do clique, 0 requisições de vídeo) foi confirmada pela contagem no DOM, não pela imagem.

## PR 1: ressalvas

1. **"Expandir" a 320 px não confirmado por imagem.** A captura `cartoes-linhas-320-light.png` não mostra a linha da contagem com o botão. O comportamento do botão está confirmado pelo teste automatizado (troca de visão pela URL), não visualmente em 320 px.
2. **Membro: botão do vídeo confirmado só pelo DOM**, ver acima.
3. **Capturas não vistas por mim**: `cartoes-cartoes-320-dark.png`, `cartoes-cartoes-1280-dark.png`, `cartoes-cartoes-768-light.png`, `cartoes-linhas-320-dark.png` existem, mas não foram lidas por imagem nesta rodada.
4. **Rolagem horizontal de página**: não medi `scrollWidth` diretamente nas páginas de ranking. A evidência é a ausência de rolagem nas capturas e a asserção "rolagem contida da tabela" do teste de navegador.
5. **Nota de contexto**: a seção "Contexto Escola" (seções 3, 5 e 10) não foi encontrada como nota numerada. `docs/harness/CONTEXTO.md` existe, mas é de rodadas antigas e não tem essas seções. Usei os critérios do brief e do plano do Orquestrador.

## PR 2: resultados

| comando | resultado |
|---|---|
| `npm run lint` | exit 0 |
| `npx tsc -b --noEmit` | exit 0 |
| `npm test` | 335 de 335 passam |
| `node --test tests/market-hardening.test.mjs tests/ranking-market.test.mjs tests/qa-margem.test.mjs` | 40 de 40 passam |
| `npm run build` | exit 0 (autorizado neste worktree) |
| `node --test tests/seo.dist.mjs` | 9 de 9 |
| `npm run test:public-home` | exit 0, 10 de 10 PASS |
| `node tests/stock-theme.browser.mjs` | exit 0, 6 PASS |
| `node tests/qa-margem.browser.mjs` | exit 0, 1 PASS |
| `node tests/public-rankings.browser.mjs` | exit 0, 10 PASS |

PR 2 não tem `dividend.browser.mjs` na lista pedida. O worktree de PR 2 ainda contém os 7 ids de vídeo em `src/lib/learningCatalog.ts`; isso é esperado, porque a PR 2 parte de `origin/main` sem a mudança de vídeo da PR 1.

## Não executado

- Suítes com banco MySQL (rodam na CI): `tests/integration.test.mjs`, `tests/browser.mjs`, `tests/browser-experience.mjs`, `tests/accessibility.browser.mjs`.
- Safari e iPhone reais.
- Medição de CLS da aba do ranking com a frase de estado degradado (não pedida nesta rodada).
- Sessão de membro pela rede em `/api/learning` (exige banco).

## Arquivos de apoio (fora do repositório)

- `pasta de QA fora do repositório`: `roteiro.sh`, `status.txt`, `api-learning.mjs`, `api-learning.json`, `prova-d4.mjs`, `d4-*.png`, `PR1-*.log`, `PR2-*.log`.

## Revalidação da PR 1 (depois das correções do Pincel)

Worktree: `ranking-cards-2026-11-30`, branch `vitorrampazzi/ranking-cards-2026-11-30`, base `83856e2`. 28 arquivos alterados, sem commit. Nenhum arquivo de código de produto alterado pelo QA.

### Resultados em série (portas checadas com `netstat` antes de cada teste)

| comando | resultado |
|---|---|
| `npm run lint` | exit 0 |
| `npx tsc -b --noEmit` | exit 0 |
| `npm test` | 344 de 344 passam |
| `npm run build` | exit 0 |
| `node --test tests/seo.dist.mjs` | 10 de 10 |
| `npm run test:public-home` | exit 0, 10 de 10 PASS |
| `node tests/stock-theme.browser.mjs` | exit 0, 6 PASS |
| `node tests/qa-margem.browser.mjs` | exit 0, 1 PASS |
| `node tests/dividend.browser.mjs` (1ª execução oficial) | **exit 1**: falha no caso Cartões, ver abaixo |
| `node tests/public-rankings.browser.mjs` | exit 0, 10 PASS |

### Falha intermitente no caso Cartões de `tests/dividend.browser.mjs`

- Execuções do mesmo arquivo, sem mudança de código entre elas:
  1. oficial: exit 1 (2 PASS antes da falha);
  2. oficial, repetida isolada: exit 1 (2 PASS antes da falha);
  3. cópia temporária com medições extras (ver abaixo): exit 0, 16 PASS;
  4. oficial, terceira vez: exit 0, 16 PASS.
- Ponto da falha (as duas que falharam): `sameAsRow("SYN10")`, em `tests/dividend.browser.mjs:658` (`readRow`, linha 629). O teste espera 30 s pela célula `td[data-column="ceilingPrice"]` da linha SYN10 na tabela e ela não aparece. A linha existe (a contagem de 1 passou antes).
- Causa não identificada. Hipóteses não verificadas: (a) race entre o preenchimento do filtro e a renderização da tabela após o clique no botão; (b) sobreposição com outra execução do mesmo teste na mesma porta 4198, porque a revisão da Lupa rodou em paralelo no mesmo worktree durante a minha primeira rodada. Não consegui confirmar nenhuma das duas.
- Classificação: **instável**. Não é regressão de layout nem de dados, mas o teste oficial não passa de forma confiável nesta árvore. Recomendo que o Pincel ou o Orquestrador rodem o caso Cartões de novo em série, sem outra execução na porta 4198, e investiguem o race antes do PR.

### Fechamento das ressalvas da rodada anterior

1. **Botão "Expandir" a 320 px (visão em linhas): confirmado.** Captura própria (cópia temporária, `vigia-expandir-linhas-320.png`) com o botão visível logo abaixo de "Filtros e ordenação" e de "10 exibidas de 90 filtradas", com 123 × 44 px em (16, 388). `elementFromPoint` no centro do botão retorna o próprio botão (não coberto). A captura anterior não mostrava o botão porque a barra fixa de navegação inferior cobria essa área na página inteira.
2. **`document.documentElement.scrollWidth <= clientWidth` em 320 px: confirmado nas duas visões.** A medição da cópia temporária mostra `scrollW 320`, `clientW 320` na visão em linhas; a asserção de overflow do próprio teste (`overflow <= 0`) passou nas visões em linhas e em cartões, em 320, 768 e 1280 px.
3. **Capturas novas de cartões lidas (claro e escuro, 320, 768 e 1280 px):**
   - 320 claro e escuro: uma coluna; cartões com borda visível; posição, código, selo "Teste", nome, preço de mercado, preço teto, margem de segurança com o texto "da pesquisa", dividendo projetado. Sem texto cortado.
   - 768 claro e escuro: duas colunas; sem vão entre cartões; a barra fixa aparece no meio da captura de página inteira, efeito da captura.
   - 1280 claro e escuro: três colunas, 3, 3, 3 e 1 na última linha; sem rolagem horizontal visível.
   - As bordas dos cartões escuros são discretas, mas visíveis nas capturas.
4. **CLS da aba do ranking com a cotação falhando: medido, com ressalva.** Carregamento em 1366 px, 2,5 s depois do carregamento: CLS 0,0693 com cotação normal e 0,0693 com a cotação falhando (mesmo valor). A medição foi feita com `market.failRanking = true` antes do carregamento, mas não confirmei que a página mostrou a frase "defasada" nesse carregamento específico. Por isso, registro como medido com ressalva.

### Testes com banco e restante

- `npm run build` e `npx tsc` continuam verdes depois das correções do Pincel.
- Não executados: `tests/integration.test.mjs`, `tests/browser.mjs`, `tests/browser-experience.mjs`, `tests/accessibility.browser.mjs` (precisam de MySQL; rodam na CI).

### Cópia temporária de medição

Criada em `tests/vigia-medidas-temp.browser.mjs` só durante a execução (com o conteúdo de `tests/dividend.browser.mjs` mais as medições desta seção), e removida logo depois. Estado final do worktree: 28 entradas em `git status`, como antes da revalidação. Os arquivos de medição ficam em `pasta de QA fora do repositório`

### Portas

4191, 4193, 4196, 4198 e 4204 livres ao final. Só 127.0.0.1. Sem produção, sem banco, sem commit.

## Instabilidade do caso Cartões em `tests/dividend.browser.mjs` (análise, 30/11)

### Horários (cruzados com os logs)
- Lupa (revisão, `ranking-cards-qa/lupa-delta-pr1-dividend.log`): 17:42:25 a 17:45:41, 16 PASS, 0 FAIL.
- Falha 1 (oficial): início 17:48:43, falha no caso Cartões.
- Falha 2 (oficial, repetida): início 17:53:45, falha no mesmo ponto.
- Falhas 3, 4 e 5 (série de 3, cronometradas):
  - rodada 1: 17:58:53 a 17:59:35, 42 s, exit 1, PASS=2;
  - rodada 2: 17:59:35 a 18:00:18, 43 s, exit 1, PASS=2;
  - rodada 3: 18:00:18 a 18:00:59, 41 s, exit 1, PASS=2.
- Passagem 1 (oficial, após a 2ª falha): 16 PASS, 17:54:58 a 17:57:40.
- Porta 4198: 0 LISTENING antes e depois de cada rodada.

Conclusão sobre a sobreposição: **não confirmada**. Nenhuma falha coincide com a execução da Lupa (ela terminou às 17:45:41 e a primeira falha começou às 17:48:43). Não consegui verificar horário de execuções do Pincel; ele parou antes desta série, segundo o Orquestrador. A hipótese de porta compartilhada não se sustenta para as falhas 1 a 5.

### Sequência alternada (cópia de diagnóstico e teste oficial, serial, sem outros processos)
- diagnóstico 1: 18:04:39, 169 s, exit 0, 16 PASS.
- oficial 2: 18:07:29, 176 s, exit 0, 16 PASS.
- diagnóstico 2: 18:10:25, 173 s, exit 0, 16 PASS.

### Análise de causa raiz (o que se sabe)
- Ponto da falha nas rodadas que falharam: `sameAsRow("SYN10")` em `tests/dividend.browser.mjs:658`, dentro de `readRow` (linha 629). A asserção `rowOf("SYN10")` com contagem 1 passa. Depois, `td[data-column="ceilingPrice"]` dessa linha não aparece em 30 s (timeout).
- As falhas acontecem cerca de 40 s após o início, no começo do caso Cartões. As passagens levam cerca de 170 s, com o caso Cartões completo.
- Captura, estado do filtro e URL no momento do timeout: **não disponíveis**. A cópia de diagnóstico (que registra URL, valor do filtro, linhas da tabela, cartões na tela, botão e linha alvo, além de captura) só foi executada depois, e passou nas três vezes. Não há evidência direta do estado da tela nas falhas.
- Hipótese não verificada: no instante da falha, a linha SYN10 estava renderizada sem a célula `ceilingPrice` (por exemplo, durante uma nova renderização da tabela após o clique no botão de visão ou após a resposta do mock de mercado). Não consegui confirmar nem descartar.

### Classificação
- Instável e não reproduzida na janela de 17:58 a 18:00 quando se repetiu o teste com o mesmo código (3 de 3 falharam na janela e 3 de 3 passaram na janela seguinte).
- Sem mudança de código entre as rodadas; `tests/dividend.browser.mjs` com mtime 17:36 e `src` sem mudança depois das 17:31.
- Recomendação: rodar o caso Cartões em loop (por exemplo, 10 vezes) com a cópia de diagnóstico, para capturar o estado da tela na próxima falha. Não corrigi código.

### Limpeza
- Cópias temporárias (`tests/vigia-medidas-temp.browser.mjs` e `tests/vigia-diag-temp.browser.mjs`) removidas do repositório ao fim de cada execução.

## Causa raiz do caso Cartões (laço de diagnóstico, 30/11)

### Execuções
- Laço serial de até 10, parando após 2 falhas. Porta 4198 livre antes de cada uma. Hash do `tests/dividend.browser.mjs` igual em todas (0ec3f2c0f56e).
- run 1: 18:16:13, 174 s, PASSOU 16/16.
- run 2: 18:19:07, 179 s, PASSOU 16/16.
- run 3: 18:22:07, 191 s, PASSOU 16/16.
- run 4: 18:25:19, 188 s, PASSOU 16/16.
- run 5: 18:28:27, 175 s, PASSOU 16/16.
- run 6: 18:31:22, 102 s, FALHOU (exit 1, PASS=2).
- run 7: 18:33:05, 101 s, FALHOU (exit 1, PASS=2). Laço parado.
- Porta 4198 livre ao fim.
- Commit d18d8d8 foi feito às 18:26:15, no meio do laço (fora do Vigia). Nenhum arquivo de src, server ou tests foi alterado durante o laço; o commit registra o mesmo conteúdo testado.

### Estado no momento da falha (runs 6 e 7, idêntico)
- URL: `/app/ranking?busca=SYN1SYN1`.
- Campo de busca e chip: "SYN1SYN1".
- Tela: "Nenhuma ação corresponde à busca", "0 exibidas de 0 filtradas · 90 ações no total".
- 0 linhas na tabela, 0 cartões, sem botão Expandir/Resumir visível.
- Últimas chamadas /api: `/api/rankings` e `/api/rankings/market` às 21:31:33 (antes do filtro); depois só `/api/notifications`. O filtro é local, então não há requisição nova.
- Captura: `laco/run-6/falha-2026-11-30T21-32-04-371Z-SYN10.png` e `laco/run-7/falha-2026-11-30T21-33-45-802Z-SYN10.png`.
- Ressalva do diagnóstico: o campo `filtro` veio null porque o seletor `input[aria-label=...]` não casa (o rótulo é um span sr-only). A captura mostra o valor. As chamadas `rowOf` e `table` em `outerHTML` deram timeout de 30 s cada, por isso as falhas duram cerca de 100 s.

### Mecanismo provável (não provado)
- Cartões faz `fill("SYN1")` na linha 614 e, logo depois, `sameAsRow("SYN10", "SYN1")` faz `fill(search)` na linha 653, com o mesmo valor.
- O campo é controlado pela URL: `changeFilter("busca", ...)` usa `setSearchParams` com `replace` (`src/pages/IncomeRanking.tsx`, linhas 757 a 760, `value={search}`).
- O segundo `fill` acontece antes de o valor da URL voltar ao campo, e o texto é acrescentado em vez de substituído: "SYN1" + "SYN1".
- As passagens não geraram o diagnóstico, então não há comparação direta com o estado delas. A hipótese explica a URL e a tela das duas falhas, mas não foi reproduzida de forma controlada.

### Classificação e correção mínima proposta (não aplicada)
- Defeito combinado: teste e produto.
- Teste: `tests/dividend.browser.mjs` linha 614 repete o `fill("SYN1")` que a linha 653 faz logo depois. Correção mínima: remover o `fill` da linha 614 ou esperar `toHaveValue("SYN1")` antes de seguir.
- Produto: campo de busca controlado pela URL, sem valor local, em `src/pages/IncomeRanking.tsx` linhas 757 a 760. Correção mínima: manter o valor do campo em estado local e sincronizar com a URL.
- Nenhum código foi alterado por mim. Cópias de diagnóstico removidas de `tests/`.

## Revalidação da busca (PR 66, 30/11)

Escopo: correção do campo de busca (`draftSearch` com fila `pendingSearch` em `src/pages/IncomeRanking.tsx`) e ajuste do caso Cartões e do caso "Busca controlada pela URL" em `tests/dividend.browser.mjs`. Sem commit e sem alteração de código por este QA.

### Comandos e resultados (em série, primeiro plano, porta 4198 livre antes de cada um; 0 LISTENING antes e depois)
- `npm run lint`: passou (exit 0, sem erros).
- `npx tsc -b --noEmit`: passou (exit 0).
- `npm test`: passou, 344 de 344 (exit 0).
- `npm run build`: passou (exit 0).
- `node --test tests/seo.dist.mjs`: passou (exit 0).
- `node tests/dividend.browser.mjs`, cinco rodadas seguidas, todas passaram (17 de 17 em cada):
  - rodada 1: 21:39:35, 181 s;
  - rodada 2: 21:42:36, 179 s;
  - rodada 3: 21:45:35, 178 s;
  - rodada 4: 21:48:33, 176 s;
  - rodada 5: 21:51:29, 176 s.
- `node tests/public-rankings.browser.mjs`: passou, 10 de 10 (exit 0, 44 s).
- `node tests/stock-theme.browser.mjs`: passou, 6 de 6 (exit 0, 29 s).
- `node tests/qa-margem.browser.mjs`: passou (exit 0, 7 s).
- `node tests/browser-experience.mjs`: não executado. O script precisa do certificado `.aiven/ca.pem` (ausente neste ambiente) e de um banco Aiven, então depende de banco e roda na CI. Falhou ao abrir o certificado (ENOENT), antes de qualquer teste.

### Conferência manual em 320 px e 1280 px
Feita com um roteiro Playwright temporário, fora do teste oficial. A cópia de teste temporária foi removida logo depois. Não foi uma inspeção visual à mão.
- Digitação rápida ("SYN10" com `pressSequentially`, sem atraso): o campo ficou "SYN10" nos dois tamanhos, sem perda de letra.
- Cursor no meio: com o cursor movido uma posição para a esquerda e a letra "X" digitada, o campo ficou "SYN1X0" e o cursor parou na posição 5 (logo depois do X), nos dois tamanhos. O cursor não pulou.
- Expandir e Resumir mantêm o texto da busca: "SYN10" antes e depois de cada alternância, nos dois tamanhos.
- Limpar filtros esvazia o campo ("" nos dois tamanhos).
- Sem rolagem horizontal: `scrollWidth` igual a `clientWidth` (320 e 320 em 320 px; 1280 e 1280 em 1280 px).
- Captura salva na pasta de QA fora do repositório (`busca-manual/busca-320.png` e `busca-1280.png`).

### Medição de CLS
Não medido nesta rodada, como solicitado.

### Resumo
- Passou: lint, tsc, npm test (344/344), build, seo.dist (exit 0), dividend 5 de 5 rodadas (17/17 cada), public-rankings (10/10), stock-theme (6/6), qa-margem (exit 0), conferência manual em 320 e 1280 px.
- Falhou: nada.
- Não executado: browser-experience (depende de banco Aiven e certificado; roda na CI).
