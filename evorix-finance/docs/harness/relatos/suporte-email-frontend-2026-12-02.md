# Relato do frontend: central de ajuda, troca de e-mail e aula aberta (02/12/2026)

Branch `vitorrampazzi/suporte-email-2026-12-02`, base `169b93e`. Sem commit, sem push, sem produção.
Estado: partes A, B e C concluídas. Os testes de navegador com banco não foram executados (sem MySQL em 127.0.0.1:3307).

## Parte A: `/suporte`

Arquivos: `src/lib/supportHelp.ts`, `src/components/support/SupportHelpCenter.tsx`, `src/pages/Transparencia.tsx` (só a função `Suporte`; `Privacidade` idêntica ao HEAD), `src/pages/Metodologia.tsx` (e-mail público só para quem tem conta), `site-pages.mjs` (`/suporte` e `/aprender` com `updated` 2026-12-02 e nova descrição de `/suporte`), `tests/site.test.mjs` (5 testes novos), `docs/CENTRAL-DE-AJUDA.md`.

- Dados: 5 categorias do plano, 27 respostas na ordem do plano, transcritas do plano. Links por público (`todos`, `visitante`, `conta`). Palavras de busca em `keywords`, fora da tela. Sete perguntas principais na ordem do plano. Ids e títulos de `helpTopics` não mudaram.
- Busca: sem acento e sem hífen dos dois lados, então "email" acha "e-mail" e "preco teto" acha "preço-teto". Nove chips preenchem a busca. `/suporte#duvida-<id>` limpa a busca e a categoria, abre a resposta e rola até ela (com `prefers-reduced-motion`).
- Visitante: sem botões de contato no topo, sem bloco de contato, sem `mailto`, sem `useSupportInformation`. Ao fim da página, a frase do plano e os botões "Criar conta grátis" e "Entrar".
- Logado: "Abrir minhas conversas" no topo, "Perguntar à equipe" em cada resposta e o bloco "Como falar com a Escola do Dividendo" em cartões com borda.
- Cartões de resposta com borda; sem `border-l-2`, `border-y` ou `divide-y` decorativos no componente nem na função `Suporte`.

Validação:
- Lint 0, `tsc -b --noEmit` 0, `npm test` 357 de 357 nessa etapa (baseline 347), `node --test tests/site.test.mjs` 15 de 15.
- Build 0. Em `dist/suporte/index.html` não há `mailto:`, "Falar com a equipe", "Perguntar à equipe", "Entrar e falar" nem "Acompanhar atendimento" (grep = 0). A descrição da categoria "Atendimento e problemas" agora é "Atendimento, erros e sugestões.", como o Orquestrador pediu (plano atualizado).
- Visual (preview do build, Chrome do sistema): sem rolagem horizontal em 320, 768 e 1280 px, claro e escuro. Capturas do visitante fora do repositório.
- Hash `#duvida-alterar-email` abre a resposta; o chip "e-mail" mostra `alterar-email`.

## Parte B: troca de e-mail

Arquivos: `src/lib/emailChange.ts` (novo), `src/pages/Configuracoes.tsx`, `src/pages/auth/VerifyEmailPage.tsx`, `tests/api-client.test.mjs` (3 testes novos), `tests/browser-experience.mjs` (2 checks novos).

- Configurações: botão "Alterar e-mail" no lugar do parágrafo "fale com a equipe". O formulário tem "Novo e-mail" e "Senha atual", estado de envio, erro em `role="alert"` dentro do formulário e sucesso em `role="status"` com a mensagem da API. Senha errada mantém o formulário com o e-mail digitado e a senha limpa. Foco vai ao primeiro campo ao abrir e volta ao botão ao fechar. `verificationUrl` é ignorado e o novo e-mail não é guardado no navegador.
- Confirmação: `/verificar?tipo=troca-email#<token>` usa `confirmEmailChange`, mantém `?tipo=` na barra e apaga o hash. Com sessão, atualiza a sessão e mostra "Voltar para Configurações". Sem `tipo`, a chamada continua sendo `/api/auth/verify-email`.

Validação:
- Lint 0, tsc 0, `npm test` 360 de 360, build 0.
- `node --test tests/api-client.test.mjs` 21 de 21.
- `/verificar?tipo=troca-email` mostra "Troca de e-mail"; `/verificar` mostra "Confirmação de e-mail"; sem rolagem horizontal em 320 px.
- Não executado: `tests/browser-experience.mjs` (precisa de MySQL descartável em 127.0.0.1:3307, que não há nesta máquina). Só `node --check`. Os checks novos rodam na CI da PR.

## Decisões e pontos em aberto

- Resolvido: a descrição da categoria "Atendimento e problemas" virou "Atendimento, erros e sugestões." (pedido do Orquestrador). Sem "Falar com a equipe" no HTML de `/suporte`.
- Botão "Já tenho conta" (AccountGate) no lugar de "Já tenho uma conta" (plano). Usei o texto do componente, sem editá-lo, como o brief manda.
- Aside "Atalhos de ajuda" em `/suporte` virou `<section aria-label>`: o `<aside>` estava dentro de `main` e o axe apontava `landmark-complementary-is-top-level`.
- `tests/site.test.mjs`: o teste de texto proibido tem os padrões (travessão, "tempo real" etc.) como regex no código. Não é texto visível.
- Estado vazio logado: além de "ou fale com a equipe" no texto, há o botão "Falar com a equipe" (interpretação de "e o botão" no brief).
- Analytics: nenhum evento novo. Os botões da central não disparam evento.

## Parte C: aula aberta limitada

Liberada pelo Orquestrador depois do Tijolo. `serializeLessons` manda ao visitante só `id`, `title`, `text`, `sections` com a primeira seção, `locked: false` e `preview: true`.

Arquivos: `src/pages/Aprender.tsx` (tipo `Lesson` com `preview?`, bloco limitado, minutos de leitura ocultos com `preview`, texto do AccountGate do vídeo), `src/pages/aprender.css` (classes `learning-locked-*`, tokens `--ediv-line`), `tests/accessibility.browser.mjs` (mock do visitante com o contrato novo), `tests/browser-experience.mjs` (asserções do visitante e um check novo do membro).

- Bloco limitado: quatro barras com `aria-hidden="true"`, sem texto, borradas só em CSS. Logo abaixo, o `AccountGate` com o título "Continue a aula com a conta gratuita" e o texto do brief.
- Visitante: vê o texto de abertura e a primeira seção. Não vê as outras seções, os pontos principais nem as fontes, nem no HTML nem em `/api/learning`.
- Logado: nada mudou (aula completa, vídeo, exercício, progresso). O bloco não aparece.
- Texto do AccountGate do vídeo: "Um trecho do texto desta aula está aberto mais abaixo nesta página.". O título "Crie sua conta para assistir à aula" foi mantido.

Validação da parte C:
- C3: `dist/aprender/index.html` tem o título, a abertura, a primeira seção e `learning-locked`. Não tem as outras seções, os pontos principais, as fontes nem as chaves `takeaways` ou `sources`. O comando do brief deu "presentes" true/true e "ausentes" false em todos.
- Visual (preview do build, Chrome do sistema, API simulada com o contrato do visitante): sem rolagem horizontal em 320, 768 e 1280 px, claro e escuro, em `/aprender` e `/suporte`. O bloco é `aria-hidden` e sem texto; os minutos somem; o convite aparece.
- `tests/accessibility.browser.mjs`: o projeto não tem axe-core. Baixei `axe-core@4.10.2` com `npm pack` numa pasta temporária, fora do repositório, e usei `EDIV_AXE_PATH`. `package.json` e `package-lock.json` não mudaram.
  - `/suporte`: sem violações depois da troca do aside por `<section>`.
  - `/aprender`: ainda tem `landmark-complementary-is-top-level` e `landmark-unique`. Vêm do `<aside>` do `LearningPlaylist` (`src/components/LearningPlaylist.tsx`). Esse arquivo está fora de "Pode tocar" e não foi alterado. Não medi se essas violações já existiam no HEAD (exigiria trocar de branch).
  - `/ranking/acao`: `page-has-heading-one`, fora do escopo desta missão.
  - O teste parou depois das auditorias, no tooltip da home (`src/components/Tooltip.tsx`, `SiteChrome.tsx`, não alterados): `ExpectError`, esperado 20, recebido 14. Não chegou à asserção final de zero violações.
- `tests/browser-experience.mjs`: `node --check` ok. Não executado (sem MySQL em 3307).

## Correções finais (Lupa e Vigia, 02/12/2026)

- (a) Textos do FAQ: "Esqueci minha senha" (esqueci-senha), a frase de senha não legível (seguranca-conta), e "Uma página deu erro. O que faço?" com a segunda frase sobre as Conversas (erro-pagina). A normalização de busca usa `/[̀-ͯ]/g`, sem caracteres combinantes literais.
- (b) `SupportHelpCenter.tsx`: removida a classe `page-intro` (a linha decorativa). `index.css` não foi tocado. O contêiner de categorias tem `role="group"`.
- (c) `Metodologia.tsx`: a linha "Contato público" entra só com login (`user ? info?.email : null`). Responsável, registro e horário seguem públicos.
- (d) `AccountGate.tsx`: prop opcional `label` (padrão "Acesso com conta gratuita", então as telas atuais não mudam). Em `Aprender.tsx`, o convite da aula limitada usa `label="Continuar a aula com conta gratuita"`.
- (e) Testes:
  - `tests/browser-experience.mjs` (roda na CI em `tests/run-browser.mjs`): visitante em `/suporte` sem `a[href^="mailto:"]`, sem "Perguntar à equipe", "Falar com a equipe" e "Abrir minhas conversas", com a frase da conta. Membro vê "Abrir minhas conversas" e "Perguntar à equipe".
  - `tests/seo.dist.mjs` (também roda em `tests/run-browser.mjs`): o `dist/suporte/index.html` não tem `mailto:`, "Falar com a equipe" nem "Perguntar à equipe".
  - `site.test.mjs`: nenhum texto testado mudou.
- `docs/CENTRAL-DE-AJUDA.md`: a Metodologia só mostra o contato público a quem tem conta.

Números desta rodada:
- Lint: 0 erros. `tsc -b --noEmit`: 0. `npm test`: 360 de 360. `node tests/seo.dist.mjs`: passou. Build: 0.
- `node --check`: `browser-experience.mjs`, `seo.dist.mjs` e `accessibility.browser.mjs` ok.
- `dist/suporte/index.html`, grep de `mailto:|Falar com a equipe|Perguntar à equipe|Entrar e falar|Acompanhar atendimento`: 0.
- `tests/accessibility.browser.mjs` (axe-core 4.10.2 via `EDIV_AXE_PATH`, fora do repositório): 29 páginas e estados OK. `landmark-unique` saiu de `/aprender`. Restam `landmark-complementary-is-top-level` em `/aprender` (o `<aside>` do `LearningPlaylist`, fora de "Pode tocar") e `page-has-heading-one` em `/ranking/acao` (fora do escopo). O teste ainda para no tooltip da home (`ExpectError`, 20 esperado e 14 recebido), que não alterei.

## Não executado ou não medido

- `tests/browser-experience.mjs` e `npm run test:browser` (com banco): não executados; sem MySQL em 127.0.0.1:3307. Só `node --check`. Os checks novos das partes A, B e C rodam na CI da PR.
- `tests/accessibility.browser.mjs`: falhou (ver acima). Violações em `/aprender` e `/ranking/acao` e o tooltip da home.
- Visual logado de `/suporte` (cartões de contato) e aula completa logada: dependem de sessão com banco.
- Harness: `update interface concluido` e `release interface` rodados (C4).
- Scripts temporários de captura (em `.test-artifacts`, ignorado pelo git) apagados. Preview da porta 4301 encerrado.
