# QA: suporte, troca de e-mail e aula aberta limitada (02/12/2026)

Veredito: apto com ressalvas. Uma violação de acessibilidade nova em `/aprender` (landmark-unique) e o teste de acessibilidade falha no tooltip da home, que já falha no `origin/main`. Nenhum item de produto falhou nos gates, no dist, no FAQ nem na conferência visual.

Base: branch `vitorrampazzi/suporte-email-2026-12-02`, HEAD `169b93e` (igual a `origin/main`). Nenhum código de produto ou teste foi alterado por este QA. Sem commit. Porta 4198 livre antes e depois de cada suíte. Sem MySQL nem Docker, então nada de banco foi executado.

## Passou
- `npm run lint`: passou (exit 0, sem erros).
- `npx tsc -b --noEmit`: passou (exit 0).
- `npm test`: 360 de 360 passaram (exit 0).
- `npm run build`: passou (exit 0).
- `npm run test:public-home`: passou (exit 0, 286 s).
- dist de `/suporte`: 0 ocorrências de `mailto:`, "Falar com a equipe", "Perguntar à equipe", "Entrar e falar" e "Acompanhar atendimento".
- dist de `/aprender` (aula `acoes`): abertura e primeira seção presentes (3 de 3). As outras 4 seções (títulos e textos), os 3 pontos principais e a fonte estão ausentes: 0 de 12 textos aparecem.
- JS do bundle (66 arquivos): nenhum texto das seções restantes, pontos ou fontes da aula `acoes`. Abertura e primeira seção também ausentes do JS.
- FAQ: 27 perguntas no código e no plano, mesmos ids e mesma ordem. 23 idênticas em pergunta, categoria, `contactTopic`, parágrafos, links e palavras-chave. As outras 4 diferem só na forma (ver abaixo).
- Categorias: as 5 têm id, título, descrição e `contactTopic` iguais ao plano. A descrição de atendimento é "Atendimento, erros e sugestões.".
- `helpTopics`: 5 ids, títulos e descrições iguais ao HEAD.
- Visual (48 capturas, claro e escuro, 320, 768 e 1280 px): rolagem horizontal em 0 capturas. Erro de página do navegador em 0 capturas.
- Visual, bloco borrado de `/aprender` (visitante, 6 capturas): existe, com 0 caracteres de texto e `aria-hidden="true"`.
- Visual, `/suporte` visitante (6 capturas): 0 textos proibidos visíveis e 0 `mailto:`.
- Visual, Configurações com "Alterar e-mail" aberto: foco vai para o campo "Novo e-mail" (`settings-new-email`). Com senha errada (API simulada): o erro "Senha atual incorreta." aparece e o foco fica no campo de senha (`settings-email-password`).
- Visual, `/verificar?tipo=troca-email#abc` com 409 (API simulada): a mensagem de erro aparece (conferida na captura).
- Textos novos (diff contra HEAD em `src`, `server`, `site-pages.mjs` e `docs/CENTRAL-DE-AJUDA.md`, 1.297 linhas adicionadas): 0 travessões, 0 "tempo real", 0 "com atraso", 0 brapi, 0 AGF, 0 snapshot, 0 "Co-Authored".

## Falhou
- `tests/accessibility.browser.mjs` (com axe-core 4.10.2 baixado por `npm pack` fora do repositório): falha no tooltip da home nos dois lados, no branch e no `origin/main`. Detalhes na seção de acessibilidade.
- Violação nova: `landmark-unique` em `/aprender` (somente no branch). Ver acessibilidade.

## Não executado
- `npm run test:integration` e `npm run test:browser` (incluindo `browser-experience.mjs`): dependem de MySQL e do certificado `.aiven/ca.pem`, que não existem nesta máquina. Ficam para a CI, conforme o pedido.
- `tests/accessibility.browser.mjs` na CI: não roda. O arquivo não está em `tests/run-browser.mjs` nem tem script npm próprio, e `quality.yml` não o chama.
- CLS: não medido.
- Inspeção visual à mão: a conferência foi automatizada (Playwright e métricas). As capturas de `/verificar` com 200 e 400 e as de `/suporte` foram geradas, mas só as capturas de 409 e de erro de senha foram olhadas uma a uma.

## Acessibilidade (item 4)
Comparação feita com o mesmo arquivo de teste (o do branch) e o mesmo axe (4.10.2) nos dois lados: branch `169b93e`+alterações e `origin/main`. Para o `origin/main` rodei o teste do branch porque o arquivo do próprio `main` difere em 4 linhas (o contrato do visitante em `/aprender`). O resultado do teste próprio do `main` está no log de execução.

| Página | Violação | Branch | origin/main | Classificação |
|---|---|---|---|---|
| `/aprender` (claro e escuro) | `landmark-complementary-is-top-level` (aside do LearningPlaylist) | 1 | 1 | existente |
| `/aprender` (claro e escuro) | `landmark-unique`: nó `.border-evo-accent/25.bg-evo-accent/5` (componente AccountGate, `aria-label="Acesso com conta gratuita"`) | 1 | 0 | **nova** |
| `/ranking/acao/DEMO1?visual=demo` | `page-has-heading-one` | 1 | 1 | existente |
| `/suporte` | `landmark-complementary-is-top-level` | 0 | 1 | resolvida pelo branch |
| Tooltip da home (teclado) | erro de expect: "20 vs 14" (main) e "tooltip não encontrado" (branch) | falha | falha | existente, instável |

Notas:
- O `landmark-unique` vem do AccountGate. Ele aparece mais de uma vez em `src/pages/Aprender.tsx` (usos nas linhas 601, 612, 690 e 807), e cada uso tem o mesmo nome. A causa é provável, mas não confirmei qual dos usos fica visível para o visitante.
- O tooltip falha no `origin/main` e no branch, em linhas diferentes do mesmo bloco. `Tooltip.tsx` e `LearningPlaylist` não foram alterados pelo branch, então a falha não vem desta feature. O teste está instável nesse ponto.
- Como o teste não roda na CI, esses achados não bloqueiam o pipeline hoje.

Correção mínima proposta (não aplicada): trocar um dos `AccountGate` de `/aprender` por outro elemento, ou dar um `aria-label` distinto a cada uso. Para o tooltip, o teste precisa de estabilização antes de servir de critério.

## FAQ: diferenças de forma (não de conteúdo)
- `o-que-e`, `ordem-ranking`, `preco-teto`, `indicadores`, `como-funcionam`, `glossario`, `esqueci-senha`, `alterar-email`, `trocar-senha`, `dados-conta`, `seguranca-conta`: links iguais ao plano; o plano não traz linha de palavras-chave separada, mas as palavras do plano estão iguais às do código.
- `sem-conta`, `criar-conta`, `aula-sem-conta`: o plano anota o público entre parênteses ("quem já está logado não vê esse link", "vira /aprender para visitante"). No código, a regra está no campo `audience` (`src/lib/supportHelp.ts`) e aplicada em `SupportHelpCenter.tsx` linhas 92 e 93.
- `falar-equipe`: o plano escreve "logado → Abrir minhas conversas" e "visitante → Criar conta grátis". No código são os mesmos dois links, com `audience` "conta" e "visitante".

## Observações
- YouTube: 1 ocorrência nas linhas novas, em `src/lib/supportHelp.ts` linha 293, numa palavra-chave da busca. Essa lista não é renderizada (`SupportHelpCenter.tsx` não a lê), então não aparece na tela. Não bloqueia. Se o dono quiser zero menção, basta trocar o termo.
- Coincidência no JS: "Riscos do cenário" aparece no bundle como rótulo da pesquisa de empresa (`src/lib/researchCoverage.ts`), não como texto da aula. Falso positivo.
- Logado em `/suporte`: "Falar com a equipe" e "Acompanhar atendimento" aparecem. O plano só proíbe esses textos para o visitante.
- Visual com APIs simuladas (`page.route`), sem conta real. Dados de teste, nenhum dado real.
