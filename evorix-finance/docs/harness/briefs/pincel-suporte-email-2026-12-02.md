# Brief: Central de ajuda, troca de e-mail e aula aberta limitada (frontend)
Para: Frontend (Pincel)
Objetivo: entregar, nesta ordem, (A) a página `/suporte` reescrita com o FAQ do plano, sem nenhum canal de contato para visitante; (B) "Alterar e-mail" em Configurações e a confirmação em `/verificar`; (C) a aula aberta de `/aprender` com só abertura e primeira seção, o resto borrado, e o convite para criar conta.
Por quê: o FAQ atual está desatualizado (fala de "potencial de valorização", "pesquisa de demonstração", "cenários e cadernos"), o visitante hoje vê botões e e-mail para falar com a equipe, e o dono quer trocar o e-mail dentro de Configurações e mostrar só um trecho da aula aberta a quem não tem conta.

## Contexto mínimo
- Nota "Contexto Escola": seção 1 (jornada e o que é público), seção 3 (regras 6 e 11: nada de "tempo real", "com atraso", brapi, AGF, snapshot; textos legais visíveis), seção 4 (Regra de rota pública: **nenhuma rota nova** nesta entrega; Escola e Atendimento), seção 6 (regra do dono: sem travessão em texto corrido, sem linha divisória decorativa entre seções; GA4 com lista fechada de eventos), seção 9 (harness) e seção 10 (segurança).
- Plano completo (fonte do conteúdo): `docs/harness/relatos/orquestrador-suporte-email-2026-12-02.md` neste worktree. **O contrato da API e o FAQ do plano são fechados: copie, não reinterprete e não invente texto.** Onde este brief traz texto próprio (marcado "texto do brief"), o Orquestrador revisa antes de você receber.
- Worktree **isolado**: `<worktrees locais>\suporte-email-2026-12-02`, projeto Node em `evorix-finance\`, branch `vitorrampazzi/suporte-email-2026-12-02`, base `169b93e`. **Não use** `evorix-finance` (trabalho do dono não commitado) nem outros worktrees. Sem `git stash`, `checkout`, `reset`, `clean`, commit ou push.
- O Tijolo (backend) trabalha **no mesmo worktree**, em arquivos diferentes dos seus. Edite sempre com `Edit` de trechos exatos; nunca regrave um arquivo inteiro que você não criou.
- Contrato da API que você consome (resumo; detalhes no plano):
  - `POST /api/auth/email/change` (com sessão): corpo `{ newEmail, currentPassword }`. 202 `{ message, verificationUrl? }` com a mensagem "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link." (ignore `verificationUrl`, existe só em desenvolvimento). Erros com `{ error }`: 400 "Informe um e-mail válido." / "Esse já é o e-mail da sua conta."; 401 "Senha atual incorreta."; 429 limite; 503 "A troca de e-mail está indisponível no momento. Tente novamente mais tarde.".
  - `POST /api/auth/email/confirm` (sem sessão): corpo `{ token }`. 200 `{ message: "E-mail alterado. Use o novo endereço para entrar." }`; 400 "O link expirou ou já foi usado. Peça a troca de novo em Configurações."; 409 "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço.".
  - `GET /api/learning` sem sessão: aula `acoes` = `{ id, title, text, sections: [primeira seção], locked: false, preview: true }`, sem `takeaways`, `sources`, exercício nem vídeo; demais aulas `{ id, title, locked: true }`. O Tijolo entrega isso primeiro e avisa o Orquestrador; faça a parte C **por último**.
- A API não é sua: se um erro de rede ou 5xx aparecer, a mensagem vem de `apiRequest` (`src/lib/api.ts`), que já devolve o texto do servidor em `ApiError.message`. Um 401 em `email/change` **não** desloga: é só "Senha atual incorreta." (a troca de senha já funciona assim).

## Pode tocar (caminhos exatos, em `evorix-finance\`)
Parte A:
- `src/lib/supportHelp.ts`: dados do FAQ (categorias, respostas, palavras-chave) e uma função pura de busca.
- `src/components/support/SupportHelpCenter.tsx`: busca, chips, categorias, cartões de resposta, atalhos, `#duvida-<id>`.
- `src/pages/Transparencia.tsx`: **só a função `Suporte`** (linhas ~9-135) e os imports que ela deixar sem uso. `Privacidade` (linha ~136 em diante) **não muda**.
- `src/pages/Metodologia.tsx`: mudança mínima (passo A8).
- `site-pages.mjs`: `/suporte` (descrição e `updated`) e `/aprender` (`updated`).
- `tests/site.test.mjs`: testes novos dos dados do FAQ.
- `docs/CENTRAL-DE-AJUDA.md`: atualizar (hoje diz "cinco temas" e "quinze respostas").
Parte B:
- `src/lib/emailChange.ts` (novo): as duas chamadas à API.
- `src/pages/Configuracoes.tsx`: formulário "Alterar e-mail" no lugar do parágrafo "Para alterar o e-mail, fale com a equipe" (linhas ~292-301).
- `src/pages/auth/VerifyEmailPage.tsx`: modo `tipo=troca-email`.
- `tests/api-client.test.mjs`: testes das duas chamadas novas.
Parte C:
- `src/pages/Aprender.tsx` e `src/pages/aprender.css`.
Testes de navegador (A, B e C): `tests/browser-experience.mjs` e `tests/accessibility.browser.mjs`.
Relato: `docs/harness/relatos/suporte-email-frontend-2026-12-02.md` (novo). `docs/harness/state.json` só pelos comandos `node scripts/harness.mjs ...`.

## Não tocar
- `server/`, `scripts/` (o `prerender.mjs` já lê `serializeLessons(false)`), `vercel.json`, `src/App.tsx` e `src/entry-server.tsx` (nenhuma rota nova: `/verificar`, `/suporte` e `/aprender` já existem), `package.json`, `package-lock.json`, `.env*`, `docs/harness/state.json` à mão.
- `helpTopics` em `supportHelp.ts`: **ids e títulos não mudam** (`pesquisa` "Ranking e pesquisas", `dividendos` "Aprender sobre dividendos", `conta` "Conta e acesso", `tecnico` "Algo não funcionou", `sugestao` "Ideias e sugestões"; também `description` e `suggestedSubject`). `Conversas.tsx:167` testa `topicId === "tecnico"` e `supportSubject` (`src/lib/support.ts`) lê assuntos antigos pelos títulos. **Não edite** `src/pages/Conversas.tsx` nem `src/lib/support.ts`.
- A função `Privacidade` e a página `/privacidade`: o canal de contato da LGPD continua aberto, **inclusive para visitante**.
- Nenhum evento novo de analytics (a lista é fechada em `analytics-policy.mjs`); reuse os do `AccountGate`.
- Nenhuma mudança em cálculo, ranking, cotação, `safety-margin.mjs`.
- `tests/production-smoke.mjs`, `tests/seo.dist.mjs` e demais testes: só leitura (rode e, se um deles quebrar por texto removido, avise o Orquestrador antes de editar).
- Sem travessão (—) em texto corrido novo (a regra vale também para comentários de interface visíveis); sem "tempo real", "com atraso", brapi, AGF, snapshot, YouTube em texto visível. O sinal de menos "−" (U+2212) da fórmula da margem **não** é travessão.

## Passos
0. **Reservas e ponto de partida.**
   - `cd` para `<worktrees locais>\suporte-email-2026-12-02\evorix-finance`; `git branch --show-current` (esperado `vitorrampazzi/suporte-email-2026-12-02`) e `git log --oneline -1` (`169b93e`).
   - Se não existir `node_modules`, rode `npm ci` uma vez (se o Tijolo já estiver rodando, espere terminar).
   - Reserve com `node scripts/harness.mjs claim interface <caminhos>`: todos os de "Pode tocar" **menos `site-pages.mjs`**, que está reservado por uma sessão `coordenacao` antiga (conflito conhecido). `node scripts/harness.mjs update interface trabalhando "suporte e troca de e-mail: frontend"`. Faça `site-pages.mjs` só depois que o Orquestrador liberar essa reserva (`release coordenacao`) e avisar; se ainda estiver bloqueado ao chegar no passo A6, termine o resto e relate. Nunca edite `state.json` à mão.
   - Rode `npm test` **antes** de mudar e anote o total.

### Parte A: `/suporte`
A1. **Dados** em `src/lib/supportHelp.ts`. Mantenha `HelpTopicId`, `HelpTopic` e `helpTopics` idênticos. Substitua `SupportAnswer`/`supportAnswers` e acrescente:
   - `faqCategories` (ordem e conteúdo do plano, seção "Categorias do FAQ"): `comecar` "Primeiros passos", `pesquisa` "Ranking e pesquisas", `aulas` "Aulas e glossário", `conta` "Conta e segurança", `atendimento` "Atendimento e problemas", cada uma com `description` e `contactTopic` (`pesquisa`, `pesquisa`, `dividendos`, `conta`, `tecnico`) como no plano.
   - `supportAnswers`: as **27 respostas** da seção "Respostas" do plano, **na mesma ordem**, transcritas palavra por palavra (pergunta, parágrafos 1 e 2, link, palavras de busca). Campos por resposta: `id`, `categoryId`, `contactTopic?` (só `sugestao` na resposta `sugestao`; as demais usam o da categoria), `question`, `paragraphs`, `links`/`link` com público (todos, só visitante, só quem tem conta) e `keywords`. O formato do dado é seu; o conteúdo, não.
     - `comecar`: `o-que-e`, `recomendacao`, `sem-conta`. `pesquisa`: `ordem-ranking`, `preco-teto`, `margem`, `margem-muda`, `defasada`, `indicadores`, `nao-informado`, `proventos`. `aulas`: `como-funcionam`, `concluir-aula`, `aula-sem-conta`, `video-nao-abre`, `glossario`. `conta`: `criar-conta`, `email-nao-chegou`, `esqueci-senha`, `alterar-email`, `trocar-senha`, `dados-conta`, `seguranca-conta`. `atendimento`: `falar-equipe`, `prazo-resposta`, `erro-pagina`, `sugestao`.
     - Links por público: `sem-conta` e `criar-conta` "Criar conta grátis → /cadastro" **só para visitante**; `falar-equipe` mostra "Abrir minhas conversas → /app/conversas" para quem tem conta e "Criar conta grátis → /cadastro" para visitante; os demais valem para todos. Destinos `/app/...` seguem passando por `helpDestination` (visitante vai para `/ranking`, `/aprender` ou para o login com `authLink`).
     - As "Palavras" do plano são só para busca: guarde em `keywords`, **não** as mostre na tela (inclui "youtube" e "whatsapp, telefone", que o Orquestrador aprovou manter).
   - `principalAnswerIds` na ordem do plano: `sem-conta`, `ordem-ranking`, `margem`, `preco-teto`, `como-funcionam`, `esqueci-senha`, `falar-equipe` (aparecem antes de "Ver todas").
   - `supportKeywords` (chips): "margem de segurança", "preço-teto", "cotação", "aulas", "vídeo", "senha", "e-mail", "excluir conta", "atendimento".
   - Função pura exportada, por exemplo `searchSupportAnswers({ query, categoryId })`, que devolve as respostas filtradas. Normalização: remover acentos, caixa baixa e **remover hífens**, nos dois lados, para que "email" ache "e-mail" e "preco teto" ache "preço-teto"; cada termo da busca (separado por espaço) precisa estar em `pergunta + parágrafos + palavras + título da categoria`. A função `normalizeHelpSearch` atual pode ser ajustada ou substituída; confira se mais alguém a usa (`git grep -n normalizeHelpSearch -- src`) antes de remover.
A2. **Componente** `SupportHelpCenter.tsx` (continua usado por `Suporte` e por `Conversas.tsx`; as props `onContact?: (topicId: string) => void` e `publicView?: boolean` e o comportamento para a tela de Conversas não mudam):
   - Busca: rótulo "Buscar uma dúvida", placeholder "Ex.: senha, margem de segurança, e-mail", botão de limpar com `aria-label`; os chips de `supportKeywords` são botões que **preenchem a busca** e filtram (clicar de novo no mesmo chip não precisa desfazer; o botão de limpar desfaz).
   - Categorias: as 5 de `faqCategories` no lugar dos 5 `helpTopics` (botões com `aria-pressed`, como hoje). Selecionar filtra por `categoryId`.
   - Respostas: cada uma em um **cartão com borda** (`rounded-xl border`, espaço entre cartões), com `id="duvida-<id>"`, mantendo `<details>`. Remova `divide-y` e `border-y` em volta da lista. Resultado vazio: visitante "Não encontramos essa dúvida. Tente uma palavra mais curta ou escolha uma categoria."; logado, o mesmo mais "ou fale com a equipe" e o botão de contato.
   - "Perguntar à equipe" **só** quando `onContact` existe e `publicView` é falso; chama `onContact(resposta.contactTopic ?? categoria.contactTopic)`. Bloco "Sua dúvida merece contexto"/"Falar com a equipe" no aside: só com `onContact` e sem `publicView`; sem `border-l-2` (cartão com borda). Com `publicView`, **nenhum** botão, link ou texto que mande falar com a equipe (inclui os textos "Entre na sua conta para abrir uma conversa" e "fale com a equipe" do cabeçalho do componente: reescreva o cabeçalho para o visitante, por exemplo "Busque uma resposta pelo assunto ou escolha uma categoria.").
   - Atalhos de autoatendimento (aside), **texto do brief**: Ranking "Empresas ordenadas pela margem de segurança"; Escola de dividendos "Aulas em vídeo e exercícios"; Glossário "Termos em linguagem simples"; Conta e segurança "Senha, sessões, e-mail e seus dados"; Meu perfil "Informações da sua conta". A lógica de quais atalhos o visitante vê continua (`/recuperar-senha` fica para visitante).
   - `/suporte#duvida-<id>`: ao carregar e em `hashchange`, se o hash casar com o id de uma resposta, limpe a busca e a categoria, mostre todas as respostas, abra o `<details>` dela e role até ela (`scrollIntoView`, respeitando `prefers-reduced-motion`). Como `/suporte` é pré-renderizada, faça isso em `useEffect`, nunca no render.
   - Sem `border-l-2` nem `border-y`/`divide-y` decorativos no componente; lista de atalhos dentro do cartão pode usar espaçamento em vez de divisórias.
A3. **Página** `Suporte` (em `Transparencia.tsx`):
   - Topo: rótulo "Central de ajuda"; `h1` "Dúvidas e suporte"; texto "Respostas sobre o ranking, a margem de segurança, as aulas e a sua conta." Logado: um botão "Abrir minhas conversas". Visitante: **nenhum botão** no topo (sai também "Preciso recuperar meu acesso" e "Entrar e falar com a equipe").
   - Logado: depois do FAQ, o bloco "Como falar com a Escola do Dividendo" (conversas da conta, disponibilidade, e-mail público e responsável vindos de `useSupportInformation`) continua funcionando, em **cartões com borda** (sem `border-l-2`).
   - Visitante: **sem** esse bloco, sem `mailto:` e sem `useSupportInformation` (não busque a API de contato para visitante). Ao fim da página, a frase "O atendimento com a equipe é exclusivo para quem tem conta." e dois botões: "Criar conta grátis" (→ `/cadastro`) e "Entrar" (→ `/entrar`), usando `authLink` como o resto do site. Não crie evento novo; se quiser rastrear, reuse `click_signup`/`click_login` como o `AccountGate` faz, com `cta_location` já existente.
   - `SupportHelpCenter` recebe `publicView={!user}` e `onContact` **só** quando há usuário.
A4. **Limpeza.** Depois de tudo, rode `npm run lint`: remova imports sem uso (`Clock3`, `Headphones`, `Mail`, `MessageCircle` etc. só se sobrarem sem uso em `Transparencia.tsx`; `Privacidade` pode usá-los). Nenhum arquivo `.css` novo é necessário.
A5. **Textos proibidos** nos arquivos A: nenhum "—" em texto corrido, "tempo real", "com atraso", brapi, AGF, snapshot, YouTube visível. Confira com o `grep` dos comandos.
A6. **`site-pages.mjs`** (depois da liberação da reserva): `/suporte`: `updated: "2026-12-02"` e `description: "Respostas sobre o ranking, a margem de segurança, as aulas, a conta e o atendimento da Escola do Dividendo."`; `/aprender`: `updated: "2026-12-02"`. Confira `tests/site.test.mjs` (datas válidas e não futuras).
A7. **Testes novos** em `tests/site.test.mjs` (arquivo já no script `test`; importe `../src/lib/supportHelp.ts` como os outros testes fazem com `.ts`): (a) `helpTopics` com os 5 ids e títulos literais acima; (b) 27 respostas, ids únicos e na ordem do plano, cada `categoryId` existe em `faqCategories`, cada `contactTopic` existe em `helpTopics`; (c) as 7 principais, na ordem; (d) nenhuma pergunta, parágrafo ou rótulo de link com "—", "tempo real", "com atraso", brapi, AGF, snapshot, youtube; (e) busca: "margem seguranca" acha `margem`; "email" e "e-mail" acham `alterar-email`; "preco teto" acha `preco-teto`; busca vazia com categoria `conta` devolve as 7 da categoria.
A8. **`/metodologia`** (decisão do Orquestrador, mudança mínima): em `src/pages/Metodologia.tsx` (~linhas 180-187) o `mailto` "Falar com a equipe" passa a aparecer só para quem tem conta: `user && info?.email`. O texto que leva à central de ajuda **fica**. Nada mais nessa página. `Privacidade` **não** muda.
A9. **Doc** `docs/CENTRAL-DE-AJUDA.md`: atualize "Experiência" e "Conteúdo e atendimento" (5 categorias próprias, 27 respostas, 7 principais, busca sem acento e sem hífen, palavras-chave, `#duvida-<id>`, visitante só com FAQ e busca, atendimento só com conta). Mantenha o que continua verdadeiro (assunto com `[Título do tema]`, limite de 160 caracteres). Sem travessão.

### Parte B: troca de e-mail
B1. **`src/lib/emailChange.ts`** (novo), no padrão de `src/lib/api.ts`: `requestEmailChange(newEmail, currentPassword)` faz `apiRequest<{ message: string }>("/api/auth/email/change", { method: "POST", body: JSON.stringify({ newEmail, currentPassword }) })`; `confirmEmailChange(token)` faz o mesmo para `/api/auth/email/confirm` com `{ token }`. Sem estado, sem `console.log`, sem token em log. Teste em `tests/api-client.test.mjs` (URL, método, corpo, repasse da mensagem de erro de um 401 e de um 409).
B2. **Configurações** (`Configuracoes.tsx`, seção `settings-account`): troque o parágrafo "Para alterar o e-mail, fale com a equipe" por um botão **"Alterar e-mail"** (nome exato, o FAQ `alterar-email` o cita). Ao clicar, abre um formulário no mesmo lugar com: "Novo e-mail" (`type="email"`, `autoComplete="email"`, `maxLength={254}`, obrigatório) e "Senha atual" (`PasswordInput`, `autoComplete="current-password"`, `maxLength={128}`, obrigatório), botões "Enviar link de confirmação" e "Cancelar".
   - Estados: enviando (botão desabilitado e texto "Enviando…"); erro em região `role="alert"` ou `aria-live="assertive"` **dentro do formulário** (não use o `settings-error` do topo da página); sucesso em `role="status"` com a `message` devolvida pela API, e o formulário fecha e limpa a senha. Senha errada mostra "Senha atual incorreta." e mantém o formulário aberto, com o e-mail digitado e a senha limpa.
   - Foco: ao abrir, vai ao campo "Novo e-mail"; ao cancelar ou concluir, volta ao botão "Alterar e-mail". Nada de `alert()`/`confirm()`.
   - Texto de apoio curto (texto do brief): "Enviamos um link de confirmação para o novo endereço. O e-mail atual continua valendo até você abrir o link."
   - Não mostre `verificationUrl`, não grave o e-mail novo em `localStorage`.
B3. **Confirmação** (`src/pages/auth/VerifyEmailPage.tsx`): quando `new URLSearchParams(location.search).get("tipo") === "troca-email"`, a página usa `confirmEmailChange(token)` (o token continua vindo do hash, que a página já apaga com `history.replaceState`; **preserve** `?tipo=` na barra) em vez de `/api/auth/verify-email`; sem o parâmetro, o comportamento atual fica **idêntico**. Mantenha a proteção contra o `StrictMode` (uma só chamada por montagem). No modo troca: título "Troca de e-mail" e descrição "Confirmamos o novo endereço antes de trocar o e-mail da conta." (texto do brief); sucesso mostra a `message` da API; erros mostram a mensagem da API (400 e 409). Depois do sucesso, se houver sessão no navegador (`useAuth().user`), chame `refreshSession()` (ignore falha) para o e-mail novo aparecer em Configurações e no Perfil sem recarregar, e o link vira "Voltar para Configurações" (→ `/app/config`); sem sessão, "Ir para entrar" como hoje.
B4. **Testes de navegador** em `tests/browser-experience.mjs` (CI, usam o banco do fixture), **sem alterar a conta real**: use `page.route("**/api/auth/email/change", ...)` e `page.route("**/api/auth/email/confirm", ...)` para responder 202, 401, 400 e 409 e confira: botão abre o formulário e o foco vai ao primeiro campo; senha errada mostra "Senha atual incorreta." e mantém o formulário; sucesso mostra a mensagem do contrato e fecha o formulário; `/verificar?tipo=troca-email#abc` mostra "E-mail alterado. Use o novo endereço para entrar." com 200, a mensagem do 400 e a do 409, e o hash some da barra; `/verificar#abc` (sem `tipo`) continua chamando `/api/auth/verify-email`.

### Parte C: aula aberta (só depois do aviso do Orquestrador de que o Tijolo terminou `serializeLessons`)
C1. `Aprender.tsx`: no tipo `Lesson` (linha ~34) acrescente `preview?: boolean`. Quando `selectedLesson.preview` e não há usuário, depois da primeira seção (ou do `text` se não houver seção) renderize um bloco de aula limitada no lugar de "Pontos principais" e "Fontes da aula" (que já só aparecem quando o servidor os envia):
   - barras de enfeite, `aria-hidden="true"`, **sem nenhum texto real por baixo** (mesmo princípio de `LockedRows` em `src/components/home/ResearchSample.tsx:249-269`), com efeito de desfoque feito só em CSS em `src/pages/aprender.css` (classes novas com prefixo `learning-locked`; use os tokens de cor do site, claro e escuro; sem dependência nova);
   - logo abaixo, `<AccountGate>` (já importado na página) com `title` "Continue a aula com a conta gratuita" e `description` "Você leu a abertura e a primeira parte. Com a conta, a aula completa, o vídeo, o exercício e o seu progresso ficam liberados." (**texto do brief**). O componente já traz "Criar conta grátis" e "Já tenho conta" (a frase do plano diz "Já tenho uma conta"; use o texto do componente, sem editá-lo, e registre no relato), e já dispara só os eventos existentes (`click_signup`/`click_login`, `cta_location: "account_gate"`).
   - Com `preview` verdadeiro, **oculte** "N min de leitura estimada" (a leitura mostrada é parcial).
   - O `AccountGate` do vídeo (linha ~609-619) diz "A parte escrita desta aula continua aberta mais abaixo nesta página." Troque por "Um trecho do texto desta aula está aberto mais abaixo nesta página." (texto do brief) e mantenha o título "Crie sua conta para assistir à aula" (um teste existente o usa).
   - Logado: nada muda (aula completa, vídeo, exercício, progresso). A aula `acoes` do membro não tem `preview`.
C2. **Testes.** `tests/accessibility.browser.mjs` (~linhas 140-153): o mock de `/api/learning` para visitante ainda devolve a aula inteira; ajuste para o contrato novo (`sections` com só a primeira, `preview: true`, sem `takeaways` e `sources`, derivando de `lessons`) e mantenha as verificações de acessibilidade verdes, incluindo o bloco borrado e o convite. `tests/browser-experience.mjs` (~161-203, "Visitante lê a aula aberta..."): acrescente que o visitante vê `openLesson.text` e o título da primeira seção; **não** vê o título de nenhuma outra seção, nenhum ponto principal nem fonte (`not.toContainText` com valores lidos de `lessons`); o bloco `learning-locked` existe com `aria-hidden` e **sem texto**; "Criar conta grátis" e "Já tenho conta" estão visíveis; o DOM de `#sala-de-aula` e o JSON de `/api/learning` não contêm as chaves `takeaways` nem `sources`. Logado: a aula `acoes` continua completa (seções, pontos principais, fontes) e **sem** o bloco limitado.
C3. **HTML pré-renderizado.** Depois do `npm run build`, `dist/aprender/index.html` contém o título e o texto de abertura e a primeira seção, o bloco `learning-locked` e o convite, e **não** contém as outras seções, pontos principais nem fontes (comando abaixo).
C4. Rode `node scripts/harness.mjs update interface concluido "<resumo>"` e `node scripts/harness.mjs release interface` ao terminar tudo.

## Critérios de aceite (observáveis)
Suporte
- [ ] Visitante em `/suporte` (HTML pré-renderizado e navegação): nenhum botão ou link com "Falar com a equipe", "Perguntar à equipe", "Entrar e falar com a equipe", "Acompanhar atendimento", "Entrar para acompanhar" e nenhum `a[href^="mailto:"]`. Aparecem a busca, os 9 chips, as 5 categorias, as respostas (7 principais antes de "Ver todas"), os atalhos públicos e a frase "O atendimento com a equipe é exclusivo para quem tem conta." com "Criar conta grátis" e "Entrar".
- [ ] Logado em `/suporte` e em `/app/conversas`: "Perguntar à equipe" em cada resposta e o bloco de contato funcionam; `/app/conversas?topic=tecnico` ainda leva ao tópico "Algo não funcionou".
- [ ] Clicar no chip "e-mail" preenche a busca e mostra `alterar-email`; "margem seguranca", "email" e "e-mail" acham a resposta com acento. `/suporte#duvida-alterar-email` abre e rola até a resposta.
- [ ] Nenhum "—" em texto corrido; nenhuma linha decorativa entre seções (`git grep -n -E "border-l-2|border-y|divide-y" -- src/components/support src/pages/Transparencia.tsx` sem ocorrência na função `Suporte` nem no componente); respostas como cartões com borda.
- [ ] 320, 768 e 1280 px sem rolagem horizontal, no claro e no escuro, como visitante e logado.
Troca de e-mail
- [ ] "Alterar e-mail" abre o formulário (novo e-mail + senha atual), com carregando, erro em região `aria-live` e mensagem de sucesso; senha errada mostra "Senha atual incorreta.".
- [ ] `/verificar?tipo=troca-email#<token>` confirma e mostra "E-mail alterado. Use o novo endereço para entrar."; link usado ou vencido mostra a mensagem de link expirado; com sessão, o e-mail novo aparece em Configurações e no Perfil sem recarregar; `/verificar#<token>` sem `tipo` segue como hoje.
- [ ] O parágrafo "Para alterar o e-mail, fale com a equipe" não existe mais.
Aula aberta
- [ ] Visitante em `/aprender` (HTML e navegação): título, texto de abertura e primeira seção da aula `acoes`; abaixo, bloco borrado `aria-hidden` **sem texto** e o convite com "Criar conta grátis" e "Já tenho conta"; nenhuma outra seção, ponto principal ou fonte, nem no HTML nem em `/api/learning`.
- [ ] Logado: aula completa, vídeo, exercício e progresso como hoje.
Gerais
- [ ] `npm run lint`, `npx tsc -b --noEmit`, `npm test` e `npm run build` passam; o total de `npm test` é maior ou igual ao anotado no passo 0.
- [ ] `git status --short` mostra só os arquivos de "Pode tocar" (mais os do Tijolo). `git diff --stat -- src/pages/Conversas.tsx src/lib/support.ts server` vazio.
- [ ] Nenhuma rota nova (`git diff --stat -- src/App.tsx src/entry-server.tsx vercel.json` vazio).

## Comandos de validação
Git Bash, na pasta do projeto:
```bash
git branch --show-current; git log --oneline -1
ls node_modules >/dev/null 2>&1 || npm ci
npm test 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"          # ANTES de editar: anote o total
node --test tests/site.test.mjs tests/api-client.test.mjs 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"
npm run lint 2>&1 | tail -8
npx tsc -b --noEmit; echo "tsc exit=$?"
npm test 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"          # DEPOIS
npm run build 2>&1 | tail -8
# textos e linhas proibidos nos arquivos que você mudou:
git diff -U0 | grep -E '^\+' | grep -v '^+++' | grep -n -E '—|tempo real|com atraso|brapi|AGF|snapshot|YouTube|border-l-2'; echo "novas linhas exit=$? (1 = limpo; 'youtube' só aparece em keywords de busca)"
git grep -n -E "border-l-2|border-y|divide-y" -- src/components/support
# visitante em /suporte (HTML pré-renderizado), depois do build:
grep -c -i -E 'mailto:|Falar com a equipe|Perguntar à equipe|Entrar e falar|Acompanhar atendimento' dist/suporte/index.html; echo "(esperado 0)"
grep -c 'O atendimento com a equipe é exclusivo para quem tem conta' dist/suporte/index.html; echo "(esperado 1 ou mais)"
# aula aberta no HTML público; os textos vêm do código, sem copiar literais:
node -e "import('./server/learning-content.js').then(({lessons})=>{const l=lessons.find(x=>x.id==='acoes');const h=require('fs').readFileSync('dist/aprender/index.html','utf8');const esc=s=>s.replaceAll('&','&amp;').replaceAll('\"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');const has=t=>h.includes(esc(t))||h.includes(t);console.log('presentes (true):',[l.text.slice(0,60),l.sections[0].title].map(has));console.log('ausentes (todos false):',[...l.sections.slice(1).map(s=>s.title),...l.takeaways,...l.sources.map(s=>s.title)].map(has));console.log('bloco learning-locked:',h.includes('learning-locked'))})"
# verificação visual local (não entra no repositório): sirva o build e fotografe com Playwright em 320, 768 e 1280, claro e escuro
netstat -ano | grep -E ":43[0-9]{2}\b" || echo "portas 43xx livres"
# npx vite preview --port 4301   (em segundo plano); capturas de /suporte e /aprender como visitante, num script fora do repositório
# Navegador com API simulada que cobrem o que você tocou (portas fixas; confira a porta livre antes de cada um e rode um por vez):
#   npm run test:public-home            (4191)
#   node tests/accessibility.browser.mjs  (4194)
# Navegador com banco (tests/browser-experience.mjs, npm run test:browser) e integração: só com MySQL descartável em 127.0.0.1:3307.
netstat -ano | grep -E ":3307\b" || echo "sem MySQL em 3307: navegador com banco NÃO executado (roda na CI da PR)"
git status --short
```
Esta máquina não tem Docker nem MySQL (conferido em 02/12/2026): `tests/browser-experience.mjs` e `npm run test:browser` ficam **"não executado, roda na CI da PR"**; o que **pode** rodar local são os testes de unidade, `public-home`, `accessibility.browser.mjs` (confira antes se esse arquivo usa API simulada; se pedir banco, declare "não executado") e as capturas com `vite preview`. Se uma porta estiver ocupada (outro executor ou o worktree antigo do ranking), **não** a libere nem mude o teste: espere até 5 minutos e tente de novo; se persistir, relate "não executado, porta ocupada".

## Regras de segurança
- Nada de segredo, token, `.env` ou credencial em código, log, relato ou captura. Tokens e senhas de teste são valores fictícios criados no próprio teste.
- Nunca guarde senha ou token em estado persistente, `localStorage`, URL ou `console.log`; o token da confirmação vem do hash e a página o apaga da barra.
- Testes nunca usam o banco de produção nem a produção; só `127.0.0.1`. Nenhuma chamada a serviço externo.
- O texto de erro mostrado ao usuário vem do servidor ou do texto fixo do contrato; nunca monte HTML a partir dele (`dangerouslySetInnerHTML` é proibido).
- Visitante **nunca** vê canal para falar com a equipe em `/suporte` (a exceção é `/privacidade`, que não muda).
- Não fazer commit, push nem deploy. Não adicionar linha de autoria de IA (nem `Co-Authored-By`, nem "Generated with") em código, testes, doc ou relato.

## Formato do relato de volta
Em português, em `docs/harness/relatos/suporte-email-frontend-2026-12-02.md`: arquivos alterados por parte (A, B, C); total de `npm test` antes e depois; decisões (formato do dado do FAQ, onde mora a busca, texto do aviso na aula, uso do texto "Já tenho conta" do `AccountGate`); achados com `arquivo:linha`; para cada comando, passou, falhou ou não executado, com totais; capturas feitas (tela, largura, tema) e onde estão, **sem caminho de pasta temporária no relato**; o que ficou "não executado" e o motivo; observações para o Orquestrador (por exemplo `site-pages.mjs` bloqueado pela reserva antiga de `coordenacao`, `normalizeSupportSearch` em `src/lib/support.ts` duplicando a normalização do FAQ, `takeaways` com `border-l-2` na aula logada, que o dono pode querer tirar depois); impacto para o usuário; próximo passo.
Ao terminar cada parte, avise: `maestri ask "Orquestrador" "Pincel suporte-email parte <A|B|C>: <resultado>; lint <r>, tsc <r>, npm test <antes>/<depois>, build <r>; não executado <lista>"`. Ao terminar tudo, a mesma mensagem com o caminho do relato `docs/harness/relatos/suporte-email-frontend-2026-12-02.md`.
