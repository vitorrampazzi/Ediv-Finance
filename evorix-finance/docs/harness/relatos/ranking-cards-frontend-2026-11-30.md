# Relato do Pincel: ranking em cartões, menos texto e vídeos só com conta (interface)

Data: 30/11/2026. Branch `vitorrampazzi/ranking-cards-2026-11-30`, base `83856e2` (#63). Sem commit, sem push, sem banco. Trabalho dividido no mesmo worktree com o Tijolo (que cuida de `server/`).

## Arquivos alterados

**D1, remover "Como ler o ranking"**
- `src/pages/IncomeRanking.tsx`: bloco `MobileDisclosure` removido (42 linhas). O import de `MobileDisclosure` continua, porque ainda é usado nas linhas de publicação. O link "Entender preço-teto e margem" fica.

**D2, parágrafo "Resumo do ranking"**
- `src/lib/marketData.ts`: `rankingMarketNote` devolve `""` no carregamento e na cotação válida. Nos estados degradados devolve só a frase do estado. `publicationMarket` não devolve mais `noteSizer`.
- `src/components/DividendRankingTable.tsx`: o parágrafo só aparece quando há texto. `aria-describedby` só existe junto do parágrafo. Sai o `dividend-table-hint-sizer`. O modo `complete` mantém o texto da planilha.
- `src/components/dividend-research.css`: sai a reserva de altura (`dividend-table-hint-frame`, `-sizer`).
- `src/pages/IncomeRanking.tsx`: repasse de `note` sem `noteSizer`.
- `tests/market-ui.test.mjs`: estado normal e carregamento devolvem `""`; "falhou" devolve a frase exata e não contém a fórmula nem o texto do teto; a asserção de `noteSizer` saiu.
- `tests/dividend.browser.mjs`: no estado normal não há `.dividend-table-hint` e a página não contém as frases removidas.

**D3, botão Expandir/Resumir e visão em cartões**
- `src/lib/dividendColumnHelp.ts` (novo): `tableLabels` e `columnHelp(column, hasMarket)`, com a mesma expressão do texto do ⓘ do cabeçalho.
- `src/components/DividendRankingTable.tsx`: passa a usar o módulo comum. O texto dos tooltips da tabela não mudou.
- `src/components/DividendRankingCards.tsx` (novo): um cartão por empresa, com posição, logo, código, setor, nome (link que cobre o cartão), e as quatro linhas Preço de mercado, Preço teto, Margem de segurança e Dividendo projetado, com ⓘ.
- `src/components/dividend-ranking-cards.css` (novo): grade `repeat(auto-fill, minmax(min(16rem, 100%), 1fr))`, borda com `--ediv-border`, fundo `--ediv-surface`, alvos de 44 px.
- `src/pages/IncomeRanking.tsx`: parâmetro `visao` (só `cartoes` muda a visão; ausente ou qualquer outro valor é linhas). Botão "Expandir"/"Resumir" na linha da contagem, com `action-secondary`, `aria-controls="ranking-results"` e sem `aria-pressed`. Alterna com `replace` e `preventScrollReset`. `visao` não entra em `rankingFilterKeys`.
- `tests/dividend-column-help.test.mjs` (novo): textos esperados das 7 colunas do ranking, com e sem cotação, e rótulos.
- `tests/dividend.browser.mjs`: novo caso "Cartões", com 3 empresas comparadas lado a lado (posição, preço, teto, margem e dividendo), ⓘ, troca de volta, `?visao=xyz`, "Limpar filtros", voltar da empresa, overflow em 320 px e capturas.

**D4, vídeos só com conta (interface)**
- `src/lib/learningCatalog.ts`: `videoEmbedUrl` virou `hasVideo: boolean` (7 `true`). As URLs saíram do bundle. `approvedVideoEmbed` ficou igual.
- `src/pages/Aprender.tsx`: tipo `Lesson.videoEmbedUrl?` (vem da API). A lista usa a URL da API (só membro a recebe). Visitante na aula aberta vê "Crie sua conta para assistir à aula" no lugar do player, com a parte escrita abaixo. Membro: `LearningVideo` com a URL da API.
- `src/components/LearningPlaylist.tsx`: campo `videoNeedsAccount`; visitante vê "Vídeo com conta gratuita" com cadeado.
- `src/components/LearningCourseCarousel.tsx`: usa `hasVideo`. Visitante: "1 vídeo com conta gratuita" ou "N vídeos com conta gratuita". Membro: texto anterior. Sem vídeo: "Vídeos em preparação...".
- `tests/learning-video-gate.test.mjs` (novo): cada aula tem `hasVideo` igual à existência do vídeo no servidor; o catálogo não tem `videoEmbedUrl`; nenhum id de vídeo em `src/`; `youtube-nocookie` só em `learningCatalog.ts` e `LearningVideo.tsx`. Os ids vêm de `server/learning-content.js`, não são escritos no teste.
- `tests/seo.dist.mjs`: novo teste "o site publicado não carrega nenhum id de vídeo" (varre `dist/`).
- `tests/browser-experience.mjs`: asserções do visitante (convite, 0 iframe, 0 "Carregar vídeo", `/api/learning` sem `videoEmbedUrl`) e do membro (botão visível, 0 iframe antes do clique). Não executado aqui (precisa de banco).
- `docs/VIDEOS-CURSO.md` e `docs/GUIA-DESENVOLVEDOR.md`: dizem que as URLs ficam em `server/learning-content.js`.

**Comum**
- `package.json`: só a lista do script `test` (dois arquivos novos).

## Decisões e desvios do brief

- Ordem executada: D1, D2, D4, D3, como pediu o Orquestrador.
- Botão sem `aria-pressed` (decisão do Orquestrador). Texto visível alterna e `aria-controls` aponta para `ranking-results`.
- Rótulos de visitante aprovados: "Vídeo com conta gratuita", "1 vídeo com conta gratuita" e "N vídeos com conta gratuita".
- Nenhum conteúdo novo na aula preco-teto.
- O teste `learning-video-gate` foi escrito e rodado após o aviso de que a Parte A do Tijolo estava pronta.
- No cartão, o ⓘ tem `aria-label` "Explicação: <rótulo>". Não usei `aria-pressed`.
- Estilo do sub-rótulo: no cartão o `.market-cell-sub` pode quebrar linha (regra própria no CSS do cartão), em vez do recuo negativo da tabela. O cartão não precisa do recuo porque os valores ficam alinhados à direita da própria linha.
- `visao` atravessa a página da empresa e volta pelo "Voltar ao ranking", porque `researchLink` já copia os parâmetros da URL.

## Resultados

| Comando | Resultado |
|---|---|
| `npm run lint` | exit 0 |
| `npx tsc -b --noEmit` | exit 0 |
| `npm test` | 344 de 344 passaram |
| `node --test tests/market-ui.test.mjs tests/dividend-column-help.test.mjs tests/learning-video-gate.test.mjs` | 18 de 18 |
| `npm run build` | exit 0 (só eu rodei) |
| `node --test tests/seo.dist.mjs` (depois do build) | 10 de 10 |
| `npm run test:public-home` | passou (8 variações) |
| `node tests/stock-theme.browser.mjs` | exit 0, 6 PASS |
| `node tests/qa-margem.browser.mjs` | exit 0, 1 PASS |
| `node tests/dividend.browser.mjs` (com cartões) | exit 0, 16 PASS |
| `node tests/public-rankings.browser.mjs` | exit 0, 10 PASS |
| Prova D4 sem banco (API simulada, 127.0.0.1:4204, 320 e 1280 px) | passou |
| `node --check tests/browser-experience.mjs` | ok (não executado: precisa de banco) |

Prova D4 (roteiro fora do repositório, em `.test-artifacts/`, ignorado pelo Git):
- Visitante, `/aprender#acoes`, 320 e 1280 px: convite "Crie sua conta para assistir à aula" visível, 0 iframe, 0 "Carregar vídeo", 0 requisição para youtube/vimeo, sem "Vídeo em preparação" na aula com vídeo, sem rolagem horizontal.
- Membro, `/app/aprender`, 320 e 1280 px: "Carregar vídeo" visível, 0 iframe antes do clique, 0 requisição de vídeo, sem rolagem horizontal.

Varreduras:
- `git grep` de youtube/vimeo em `src/`: só `LearningVideo.tsx` e `learningCatalog.ts`.
- Nenhum dos 7 ids em `src/` nem em `dist/` (contagem 0 em ambos).
- Textos proibidos ("tempo real", "com atraso", brapi, AGF, snapshot) nas linhas adicionadas: nenhum no código de tela. A única ocorrência é a regex de verificação em `tests/dividend.browser.mjs`.
- Em `src/lib/indicatorDefinitions.ts:682`, "Abra a empresa para consultar a pesquisa completa." continua, dentro do tooltip (como pede o brief).

Capturas (pasta fora do repositório, `ranking-cards-qa/`):
- `ranking-cards-qa/dividend-cartoes/`: `cartoes-linhas-320-light.png`, `cartoes-linhas-320-dark.png`, `cartoes-cartoes-320-light.png`, `cartoes-cartoes-320-dark.png`, `cartoes-cartoes-768-light.png`, `cartoes-cartoes-768-dark.png`, `cartoes-cartoes-1280-light.png`, `cartoes-cartoes-1280-dark.png`, `broker-examples.png`.
- `ranking-cards-qa/`: `d4-visitante-320.png`, `d4-visitante-1280.png`, `d4-membro-320.png`, `d4-membro-1280.png`.

## Não executado ou não medido

- **CLS da aba do ranking com a frase de estado degradado: não medido.** Não rodei a medição. Não há valor de CLS neste relato.
- Testes com banco (`browser.mjs`, `browser-experience.mjs`, `figma-stock`, `company-center`): não executados aqui. Rodam na CI da PR, que tem MySQL.
- Safari e iPhone reais: não testados.
- Tooltip do ⓘ de cada cartão foi conferido pelo texto no teste de navegador, não por leitura de leitor de tela.

## Achados

- `src/pages/IncomeRanking.tsx`: a contagem de resultados ficou com `min-h-11` em toda a linha, para o botão não mudar a altura. Isso pode aumentar a altura da linha em todos os estados; não medi a diferença.
- `tests/learning-video-gate.test.mjs`: importa `src/lib/learningCatalog.ts` direto (padrão já usado em `tests/liveQuotes`).

## Dúvidas para o Orquestrador

1. A linha da contagem ganhou `min-h-11` em todos os estados (exigência do brief, para o botão não mudar a altura). Confirma que está bem?
2. A frase do visitante na aula aberta ("Os vídeos são para quem tem conta gratuita. A parte escrita desta aula continua aberta logo abaixo.") segue o texto do brief. Quer outro texto?
3. O ⓘ do cartão usa `aria-label` "Explicação: <rótulo>". Quer outro texto para leitor de tela?

## Correções da revisão (Lupa)

1. **Cartões comparados com a linha em todos os estados.** `tests/dividend.browser.mjs`, caso "Cartões": além de SYN10 a SYN12, cada um com valores e sub-rótulos iguais aos da linha, ALOS3 (sub-rótulo "da pesquisa" na margem), SYN16 (margem "Não informado") e TIMS3 depois de uma falha da cotação (sub-rótulo "defasada" no preço e na margem). A falha usa o mesmo caminho de atualização do caso de defasada (aba oculta, 16 min, volta).
2. **Alvos de 44 px do ⓘ sem sobreposição.** `src/components/dividend-ranking-cards.css`: a margem vertical negativa saiu. Cada linha tem 44 px de altura, com um alvo por linha; os alvos não se sobrepõem.
3. **Leitor de tela na troca de visão.** `src/pages/IncomeRanking.tsx`: o `role="status"` que já existia passa a anunciar "Ranking em cartões" ou "Ranking em linhas" junto da contagem, só no modo de dividendos. Sem evento de analytics novo.
4. **Convite da aula.** `src/pages/Aprender.tsx`: "logo abaixo" virou "mais abaixo nesta página".
5. **Docs.** `docs/ACESSO-GRATUITO.md` e `docs/ATUALIZACAO-EDIV.md`: dizem que os vídeos pedem conta gratuita e que a parte escrita da aula aberta continua aberta. `site-pages.mjs` não foi tocado.
6. **Layout do cartão.** `src/components/dividend-ranking-cards.css`: rótulo e ⓘ à esquerda, valor à direita na mesma linha (alinhados pela base do texto), sub-rótulo logo abaixo do valor, alinhado à direita. Quebra de linha só quando não cabe (320 px). As quatro linhas têm a mesma altura. A marcação não mudou.

Capturas regeradas (pasta fora do repositório, `ranking-cards-qa/dividend-cartoes/`): `cartoes-linhas-320-light.png`, `cartoes-linhas-320-dark.png`, `cartoes-cartoes-320-light.png`, `cartoes-cartoes-320-dark.png`, `cartoes-cartoes-768-light.png`, `cartoes-cartoes-768-dark.png`, `cartoes-cartoes-1280-light.png`, `cartoes-cartoes-1280-dark.png`.

Resultados depois das correções: lint 0, tsc 0, `npm test` 344 de 344, `npm run build` 0, `seo.dist` 10 de 10, `tests/dividend.browser.mjs` exit 0 com 16 PASS. CLS continua não medido.

## Busca controlada pela URL

**Causa.** O campo de busca de `/app/ranking` tinha como valor só `searchParams.get("busca")`. Cada tecla gravava a URL com `setSearchParams`. O roteador grava a URL na hora, mas o React aplica a nova location dentro de uma transição. Se a digitação seguinte ou uma navegação de volta chegava antes de o React renderizar o valor anterior, o campo podia mostrar texto antigo ou duplicado. Em testes automatizados, dois `fill` seguidos ou uma digitação rápida produziam `SYN1SYN1`.

**Correção** (`src/pages/IncomeRanking.tsx`).
- O campo tem valor local (`draftSearch`), atualizado na hora da digitação.
- Uma ref (`pendingSearch`) guarda os valores escritos pelo campo que ainda não voltaram da URL. Um valor que chega da URL e está na fila é eco e é descartado até ele. Qualquer outro valor é externo: limpa a fila e atualiza o campo.
- A comparação para entrar na fila é com o último valor pendente: `pendingSearch.current.at(-1) ?? search`.
- O efeito que sincroniza o campo roda com as dependências `[search, location.key]`. A location muda em toda navegação, inclusive quando a URL volta ao valor que o React já mostrava. Sem isso, o efeito não rodava e o campo ficava com um texto que não era o filtro aplicado.
- A filtragem continua lendo `search` da URL. Sem debounce e sem analytics novo.

**Prova do passo (g)** (voltar dentro do app, com a página montada). Log temporário no próprio arquivo de teste, removido em seguida; conferido: nenhuma ocorrência de `PROBE` no arquivo final. Cópias do arquivo de teste não subiam o servidor (erro `ERR_HTTP_RESPONSE_CODE_FAILURE` na primeira navegação), por isso a prova foi feita no arquivo original.
- (a) Logo após `goBack()`: URL com `busca=SYN10`, campo com `SYN11`. Hipótese confirmada: a URL voltou, o React ainda não tinha renderizado `SYN11`, e `search` não mudou. Com `search` parado, o efeito antigo (dependência só `[search]`) não rodava.
- (b) Com o chip "Remover Busca: SYN11" visível antes de `goBack()`: campo `SYN10`, URL `busca=SYN10`. O passo passou. Por isso o passo (g) do teste não espera o chip: ele é a regressão desse caso.

**Teste** (`tests/dividend.browser.mjs`).
- `sameAsRow` preenche o campo só se o valor for diferente, espera campo e URL com `busca` exatamente igual antes de ler a linha.
- Caso "Busca controlada pela URL", na ordem:
  - (a) `fill("SYN1")` duas vezes seguidas: campo e URL `SYN1`.
  - (b) campo vazio com `pressSequentially("SYN12", { delay: 0 })`: campo e URL `SYN12`.
  - (c) chip "Remover Busca" e "Limpar filtros" deixam o campo vazio e a URL sem `busca`.
  - (e) Backspace repetido até vazio: campo vazio e URL sem `busca`.
  - (f) 85 caracteres digitados: campo e URL com exatamente os 80 primeiros.
  - (g) voltar com a página montada: o seletor "Histórico de publicações" empurra uma entrada (sem `replace`), o campo muda a URL dessa entrada, e `goBack()` devolve o campo ao `SYN10` da primeira entrada. Este é o caminho coberto: popstate dentro do app, sem recarregar a página.
- Esperas só do Playwright (`toHaveValue`, `toHaveURL`); sem `sleep` nem `waitForTimeout`.

**Limite conhecido, raro.** A fila usa a primeira ocorrência para o eco. Com a fila `[A, AB, A]` e a URL saltando para `A`, a fila fica `[AB, A]`. Uma mudança externa posterior para `AB` seria ignorada. O `changeFilter` usa `replace: true`, então a digitação não cria entradas no histórico.

**Resultados** (execuções em série, porta 4198 livre antes de cada uma; versão final, com a correção do passo (g)):

| Rodada | Comando | Resultado | Tempo |
| --- | --- | --- | --- |
| 1 a 5 | `node tests/dividend.browser.mjs` | exit 0, 17 PASS em cada | 178 s, 176 s, 178 s, 174 s, 177 s |
| 1 | `node tests/public-rankings.browser.mjs` | exit 0, 10 PASS | 47 s |
| 1 | `node tests/stock-theme.browser.mjs` | exit 0, 6 PASS | 30 s |
| 1 | `node tests/qa-margem.browser.mjs` | exit 0, 1 PASS | 8 s |

Antes dessas execuções, na mesma versão: lint 0, `tsc -b --noEmit` 0, `npm test` 344 de 344, `npm run build` 0, `node --test tests/seo.dist.mjs` 10 de 10.

CLS continua não medido.

## Próximo passo

Lupa (diff completo), Vigia (conferência visual e CLS, que não medi aqui), correções, e depois Chave.
