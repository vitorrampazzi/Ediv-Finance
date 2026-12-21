# Brief: Troca de e-mail e aula aberta limitada (backend)
Para: Backend (Tijolo)
Objetivo: entregar a migração 010, as rotas `POST /api/auth/email/change` e `POST /api/auth/email/confirm`, os e-mails da troca, a limpeza e a exportação dos pedidos, e limitar no servidor o que o visitante recebe da aula aberta, tudo com testes.
Por quê: hoje trocar o e-mail exige falar com a equipe, e o visitante recebe a aula `acoes` inteira (texto, pontos principais e fontes), que também vai para o HTML público pré-renderizado. O dono pediu troca de e-mail dentro de Configurações, com confirmação enviada ao novo endereço, e só um trecho da aula aberta para quem não tem conta.

## Contexto mínimo
- Nota "Contexto Escola": seção 3 (regras de honestidade; nada de texto com "tempo real", brapi, AGF), seção 4 (Contas e permissões; Migrações: produção não roda migração ao iniciar, schema novo vem antes do código; Regra de rota pública), seção 5 (Autoria só com o nome do dono; migração de produção só com autorização explícita do dono), seção 9 (harness) e seção 10 (segurança; testes nunca usam banco de produção).
- Plano completo: `docs/harness/relatos/orquestrador-suporte-email-2026-12-02.md` (neste worktree). O contrato abaixo é cópia dele, com **uma** mudança aprovada pelo Orquestrador: a frase do 503 (item 1 da lista de decisões abaixo).
- Worktree **isolado**: `<worktrees locais>\suporte-email-2026-12-02`, projeto Node em `evorix-finance\`, branch `vitorrampazzi/suporte-email-2026-12-02`, base `169b93e`. **Não use** `evorix-finance` (trabalho do dono não commitado) nem outros worktrees. Sem `git stash`, `checkout`, `reset`, `clean`, commit ou push.
- O Pincel (frontend) trabalha **no mesmo worktree**, em arquivos diferentes dos seus (lista em "Não tocar"). Edite sempre com `Edit` de trechos exatos, nunca regrave um arquivo inteiro.

### Contrato da API (fechado, copiar sem reinterpretar)
`POST /api/auth/email/change` (exige sessão; a verificação de origem global continua)
- Corpo estrito: `{ "newEmail": string, "currentPassword": string }`. E-mail normalizado igual ao do cadastro (`trim`, `toLowerCase`, `.email()`, máximo 254).
- 202 `{ "message": "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link.", "verificationUrl"?: string }` (`verificationUrl` só em desenvolvimento, como no cadastro: `config.allowDevelopmentEmailLinks` sem SMTP).
- 400 `{ "error": "Informe um e-mail válido." }` | 400 `{ "error": "Esse já é o e-mail da sua conta." }` | 401 `{ "error": "Senha atual incorreta." }` | 429 limite | 503 `{ "error": "A troca de e-mail está indisponível no momento. Tente novamente mais tarde." }` quando o envio de e-mail não está configurado (**frase aprovada pelo Orquestrador, diferente do plano**).
- Efeitos: invalida pedidos pendentes anteriores do usuário; grava token novo (30 min) com `new_email`; envia ao novo endereço "Confirme seu novo e-mail" com link `${appBaseUrl}/verificar?tipo=troca-email#<token>`; envia ao e-mail atual o aviso "Pedido de troca de e-mail" com o novo endereço mascarado (ex.: `jo***@gmail.com`) e link para `/app/config` ("Revisar minha conta"), sem a frase "O link vale por 30 minutos". Se o novo endereço já tiver conta: mesma resposta 202, nada enviado ao novo endereço, aviso ao atual enviado normalmente.
- Limites: por IP e por conta, no padrão do `changeLimiter` (5 a cada 15 minutos), mais a cadeia de orçamento de e-mail (item 2 abaixo).

`POST /api/auth/email/confirm` (não exige sessão)
- Corpo estrito: `{ "token": string }`.
- 200 `{ "message": "E-mail alterado. Use o novo endereço para entrar." }`.
- 400 `{ "error": "O link expirou ou já foi usado. Peça a troca de novo em Configurações." }`.
- 409 `{ "error": "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço." }`.
- Efeitos, numa transação: trava token e usuário; `UPDATE users SET email = new_email, email_verified_at = UTC_TIMESTAMP(3)`; marca o token consumido; invalida os outros pedidos de troca, os tokens de confirmação e os de recuperação de senha pendentes do usuário. Limite igual ao de `verify-email`.

`GET /api/learning` sem sessão (contrato novo da aula aberta)
- Aula `acoes`: `{ id, title, text, sections: [primeira seção], locked: false, preview: true }`. Sem `takeaways`, `sources`, `question`, `choices`, `answer`, `explanation`, `videoEmbedUrl`.
- Demais aulas: `{ id, title, locked: true }` (igual a hoje). Com sessão: igual a hoje.

### Decisões já tomadas (não reabrir; dúvida volta ao Orquestrador)
1. **503 só por falta de e-mail.** Não use `registrationAvailability()` (ela também fecha por cadastro desligado e Turnstile, e a mensagem fala em "novos cadastros"). Extraia em `server/mail.js` uma função exportada, por exemplo `emailDeliveryAvailable()`, com a mesma condição que `registrationAvailability` usa para e-mail (`config.allowDevelopmentEmailLinks || (email.configured && !email.testOnly)`), e faça `registrationAvailability` usá-la, sem mudar o resultado dela.
2. **Cadeia de orçamento de e-mail.** Em `server/app.js`, perto das linhas 167-179, acrescente `app.post("/api/auth/email/change", requireAuthenticatedUser, <identificador do campo newEmail>, emailCooldown, emailRecipientLimiter, emailBurstBudget, emailDailyBudget)`, **sem** `emailEntryLimiter` (o limite por IP da rota já cobre) e **com `requireAuthenticatedUser` antes** (visitante recebe 401 sem gastar o orçamento do projeto). Em `server/security-limits.js`, `identifyEmail` hoje lê só `req.body.email`: crie uma fábrica exportada (por exemplo `identifyEmailField(campo)`) e deixe `identifyEmail = identifyEmailField("email")`, sem mudar o comportamento dos três usos atuais.
3. **Dois limitadores no roteador**, 5 a cada 15 minutos cada, mensagem do `recoveryLimiter`: um **por IP antes** da sessão (`recoveryLimiter("email-change")`) e um **por conta depois** da sessão (`MysqlLimitStore("email-change-account")` com `keyGenerator: (req) => req.authenticatedUser.id`). Ordem na rota: limitador de IP, `requireAuthenticatedUser`, limitador de conta, handler.
4. **Confirmação:** limitador próprio, mesmo padrão do `verify-email`: `verificationLimiter("email-change-confirm")` (8 por 15 min por IP).
5. `email_change_tokens` **não** entra em `server/backup.js` (como os outros tokens).
6. Sessões continuam abertas após a troca (diferente da troca de senha). O pedido mais novo substitui o anterior também no caso em que o novo e-mail já tem conta (apague os pendentes do usuário antes de decidir).

## Pode tocar (caminhos exatos, em `evorix-finance\`)
- `server/migrations/010_email_change.sql` (novo): tabela `email_change_tokens`.
- `server/auth.js`: rotas, schemas, limitadores, envio, exportação (`GET /api/auth/export`).
- `server/mail.js`: `accountEmail` ganha opções para omitir a frase de validade e a frase final "Se você não fez esta solicitação, ignore a mensagem" (padrão continua mostrando as duas, nada muda para os e-mails atuais); função de máscara do e-mail; `emailDeliveryAvailable()`.
- `server/security-limits.js` e `server/app.js`: item 2 acima, só isso.
- `server/auth-cleanup-policy.js` e `server/index.js` (linhas ~43-52): limpeza dos pedidos vencidos.
- `server/learning-content.js`: apenas `serializeLessons` (e o comentário acima dela).
- Testes: `tests/learning.test.mjs`, `tests/integration.test.mjs`, `tests/unit.test.mjs`, `tests/auth-cleanup.test.mjs`, e os quatro arquivos com `pool.execute` simulado que só aceitam as tabelas atuais: `tests/api-resilience.test.mjs` (~162), `tests/public-cache.test.mjs` (~62), `tests/qa-margem.test.mjs` (~1195), `tests/ranking-market.test.mjs` (~407). Nesses quatro, mude **só** a regex/ramo do stub; nada mais.
- Doc: `docs/TROCA-DE-EMAIL.md` (novo, curto).
- Relato: `docs/harness/relatos/suporte-email-backend-2026-12-02.md` (novo).
- `docs/harness/state.json` **somente** pelos comandos `node scripts/harness.mjs ...` (nunca à mão).

## Não tocar
- Tudo de interface: `src/`, `public/`, `index.html`, `site-pages.mjs`, `vercel.json`, `scripts/` (inclui `prerender.mjs`: ele já usa `serializeLessons(false)` e não deve mudar), `tests/browser-experience.mjs`, `tests/accessibility.browser.mjs`, `tests/site.test.mjs`, `tests/api-client.test.mjs`, `docs/CENTRAL-DE-AJUDA.md` (são do Pincel).
- `package.json` e `package-lock.json`: testes novos entram em arquivos que já estão no script `test`.
- `server/backup.js`, `server/permissions.js`, o contrato de qualquer outra rota, a ordem e os ids das aulas, `videoEmbedUrl` e o texto das aulas.
- `tests/production-smoke.mjs` (roda contra produção; suas asserções continuam verdadeiras com o contrato novo).
- `.env*`, banco real, Aiven, produção. **A migração 010 não vai a nenhum banco real** (nem `db:migrate:aiven`); ela só roda em MySQL descartável dos testes.
- Nenhum texto com travessão (—) em e-mail, mensagem ou doc; nenhuma menção a brapi, AGF, snapshot.

## Passos
0. **Reservas e ponto de partida.**
   - `cd` para `<worktrees locais>\suporte-email-2026-12-02\evorix-finance`; confira `git branch --show-current` e `git log --oneline -1` (esperado `vitorrampazzi/suporte-email-2026-12-02` e `169b93e`).
   - Se não existir `node_modules`, rode `npm ci` (uma vez; se o Pincel já estiver rodando, espere terminar).
   - Reserve: `node scripts/harness.mjs claim backend <todos os caminhos de "Pode tocar", separados por espaço>` e `node scripts/harness.mjs update backend trabalhando "suporte e troca de e-mail: backend"`. Os papéis do quadro são `coordenacao`, `interface`, `backend` e `qa` (não existe `tijolo`). Se aparecer `Conflito:` com outro papel, **pare** e avise o Orquestrador (o quadro tem reservas antigas de `coordenacao`); não edite `state.json` à mão.
   - Rode `npm test` **antes** de mudar e anote o total (linha de totais) no relato.
1. **Aula aberta limitada (faça primeiro; o Pincel depende disso na parte C).** Em `server/learning-content.js:394-402`, o ramo do visitante para a aula `openLessonId` passa a devolver por lista explícita de campos: `{ id, title, text, sections: sections.slice(0, 1), locked: false, preview: true }`. Visitante nas demais aulas e membro: **iguais a hoje**.
   - Atualize `tests/learning.test.mjs:27-50` (chaves da aula aberta do visitante: `id`, `title`, `text`, `sections`, `locked`, `preview`; `sections` com exatamente 1 item igual a `lessons.find(acoes).sections[0]`; ausência de `takeaways`, `sources`, `question`, `choices`, `answer`, `explanation`, `videoEmbedUrl`) e o teste das linhas ~160-167 (nenhum trecho das outras seções, dos pontos principais e das fontes aparece em `JSON.stringify(serializeLessons(false))`; derive os textos de `lessons`, sem copiar literais).
   - Atualize `tests/integration.test.mjs:588-605` (o visitante em `GET /api/learning` agora recebe só abertura e primeira seção; derive de `lessons`).
   - Avise o Orquestrador com `maestri ask "Orquestrador" "Tijolo: serializeLessons limitado pronto (testes verdes), Pincel pode fazer a parte C"` assim que `node --test tests/learning.test.mjs` passar.
2. **Migração** `server/migrations/010_email_change.sql`, no estilo de `001_identity.sql:22-32`, aditiva e idempotente (`CREATE TABLE IF NOT EXISTS`):
   - `id CHAR(36) NOT NULL PRIMARY KEY`; `user_id CHAR(36) NOT NULL`; `new_email VARCHAR(254) NOT NULL`; `token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL`; `expires_at DATETIME(3) NOT NULL`; `consumed_at DATETIME(3) NULL`; `created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`.
   - `UNIQUE KEY email_change_token_hash_unique (token_hash)`; `KEY email_change_user_idx (user_id)`; `KEY email_change_expiry_idx (expires_at)`; `CONSTRAINT email_change_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE`; `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`.
   - Sem `GRANT` (as permissões do usuário da função são por schema). O arquivo é descoberto sozinho por `server/database.js:67` (`^\d+_[a-z0-9_-]+\.sql$`).
3. **E-mails** em `server/mail.js`:
   - `accountEmail({ heading, introduction, link, action, showValidity = true, showIgnoreNote = true })`: com `showValidity: false` some o parágrafo "O link vale por 30 minutos. Se o botão não abrir, copie o endereço abaixo para o navegador:" (o endereço copiável pode ficar, com outra frase curta, ou sair; sem a palavra "30 minutos"); com `showIgnoreNote: false` some "Se você não fez esta solicitação, ignore a mensagem." (o aviso ao e-mail atual diz o contrário, e a frase sobre a corretora e dados bancários continua). Os e-mails atuais (cadastro e recuperação) devem sair **idênticos**.
   - `maskEmailAddress(email)`: dois primeiros caracteres da parte local se ela tiver 4 ou mais, senão o primeiro; depois `***@` e o domínio. Exemplos: `joao@gmail.com` vira `jo***@gmail.com`; `ana@x.com` vira `a***@x.com`.
   - Ao novo endereço (assunto "Confirme seu novo e-mail na Escola do Dividendo"; `heading: "Confirme seu novo e-mail"`; `action: "Confirmar novo e-mail"`; introdução com `emailGreeting(name)` mais: "Recebemos um pedido para usar este endereço na sua conta da Escola do Dividendo. A troca só acontece depois que você abrir o link."; texto simples com o link e "O link vale por 30 minutos").
   - Ao e-mail atual (assunto "Pedido de troca de e-mail na Escola do Dividendo"; `heading: "Pedido de troca de e-mail"`; `action: "Revisar minha conta"`; link `new URL("/app/config", config.appBaseUrl)`; introdução com `emailGreeting(name)` mais: "Recebemos um pedido para trocar o e-mail da sua conta para <endereço mascarado>. Nada muda até o link enviado ao novo endereço ser aberto. Se não foi você, revise sua conta e troque a senha."; `showValidity: false`, `showIgnoreNote: false`). O endereço novo aparece **só mascarado**; nunca o token nem o link de confirmação neste e-mail.
   - Falha de envio de qualquer um dos dois: registre `console.error("Email change delivery failed:", error.code || "mail transport error")` e siga com 202 (como `register`); os dois envios são independentes.
4. **Rota `POST /api/auth/email/change`** em `server/auth.js`, perto de `/password/change` (linhas ~775-837), usando `withPasswordWork(() => argon2.verify(...))` para a senha:
   - Ordem: 503 se `!emailDeliveryAvailable()`; corpo estrito (`z.object({ newEmail, currentPassword }).strict()`; `newEmail` inválido dá 400 "Informe um e-mail válido."; outro erro de corpo dá 400 `{ error: "Confira os dados informados e tente novamente." }`); se `newEmail` for igual ao e-mail da conta (já normalizado) dá 400 "Esse já é o e-mail da sua conta."; senha errada dá 401 "Senha atual incorreta." (verifique a senha **antes** de consultar se o endereço existe).
   - Depois, numa transação com `SELECT id FROM users WHERE id = ? FOR UPDATE` (mesma ordem usuário e depois token de `makeVerificationToken`): `DELETE FROM email_change_tokens WHERE user_id = ? AND consumed_at IS NULL`; se `SELECT id FROM users WHERE email = ?` achar outra conta, **não** grave token nem envie ao novo endereço, mas envie o aviso ao atual; senão grave o token (`makeOpaqueToken()`, `digest`, 30 minutos com `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 30 MINUTE)`) e envie os dois e-mails. Só o hash vai ao banco.
   - A resposta 202 é **idêntica** nos dois casos (mesma mensagem, mesmos campos), exceto `verificationUrl`, que só aparece em desenvolvimento quando um token foi gravado e `smtp` é nulo. O limite por IP e o por conta usam o item 3 das decisões.
   - Link: `new URL("/verificar", config.appBaseUrl)` com `searchParams.set("tipo", "troca-email")` e `hash = token` (o token **nunca** vai na query).
5. **Rota `POST /api/auth/email/confirm`**, modelada em `/verify-email` (`server/auth.js:397-451`): corpo estrito `{ token }` (mesmos limites de tamanho de `verificationSchema`); consulta prévia fora da transação; na transação trave o usuário e depois o token (`FOR UPDATE`), reconfira validade; `UPDATE users SET email = ?, email_verified_at = UTC_TIMESTAMP(3) WHERE id = ?`, com `ER_DUP_ENTRY` virando rollback e 409; marque o token consumido; `DELETE FROM email_change_tokens WHERE user_id = ? AND id <> ?` (outros pedidos), `DELETE FROM email_verification_tokens WHERE user_id = ?`, `DELETE FROM password_reset_tokens WHERE user_id = ?`. **Não** mexa em `user_sessions`. Após o 409 o token não é consumido (rollback); isso fica registrado no relato.
6. **Limpeza.** `server/auth-cleanup-policy.js`: terceira instrução `DELETE FROM email_change_tokens WHERE expires_at <= UTC_TIMESTAMP(3) ORDER BY expires_at LIMIT 100` (mesmo formato das outras). `server/index.js` (~43): `DELETE FROM email_change_tokens WHERE expires_at <= UTC_TIMESTAMP(3) OR consumed_at IS NOT NULL` com o mesmo tratamento de erro. Atualize `tests/auth-cleanup.test.mjs` (3 consultas por rodada, 6 depois da segunda) e a regex dos quatro stubs listados em "Pode tocar" para aceitar `email_change_tokens` (`(user_sessions|email_verification_tokens|email_change_tokens)`).
7. **Exportação** (`GET /api/auth/export`, `server/auth.js:852-913`): nova chave `emailChangeRequests` com `SELECT new_email, created_at, expires_at, consumed_at FROM email_change_tokens WHERE user_id = ? ORDER BY created_at`. **Nunca** `token_hash`. Procure nos testes quem confere as chaves do export (`git grep -n "auth/export" -- tests`) e atualize.
8. **Testes de integração** (`tests/integration.test.mjs`, novo grupo `t.test("troca de e-mail", ...)`, usando `request`, as contas `a` e `b` e `pool` do fixture; cada pedido com `newEmail` **diferente** ou `fixture.clearLimits()` antes, porque `emailCooldown` aceita 1 por minuto por destinatário). Casos:
   - pedido feliz: 202, mensagem exata, `verificationUrl` com caminho `/verificar`, `tipo=troca-email` na query e token no hash; 1 linha em `email_change_tokens` para a conta, com `token_hash` diferente do token; `users.email` ainda o antigo;
   - sem sessão: 401, e nenhuma linha em `request_limits` com prefixo de orçamento foi gasta (basta provar 401 e que um pedido logado em seguida com o mesmo e-mail ainda passa);
   - senha errada: 401 "Senha atual incorreta." e nenhuma linha criada;
   - mesmo e-mail (inclusive com maiúsculas): 400 "Esse já é o e-mail da sua conta."; e-mail inválido: 400 "Informe um e-mail válido."; campo extra no corpo: 400;
   - e-mail de outra conta (`b`): 202 com a **mesma** mensagem, sem `verificationUrl`, sem linha nova, e o pedido anterior pendente do usuário foi apagado;
   - novo pedido invalida o anterior (o primeiro token passa a dar 400 no confirm);
   - confirmação feliz sem sessão: 200 com a mensagem exata; `users.email` novo e `email_verified_at` preenchido; token com `consumed_at`; login com o e-mail novo funciona e com o antigo falha; a sessão que existia continua válida e `GET /api/auth/me` mostra o e-mail novo; insira antes um `password_reset_tokens` e um `email_verification_tokens` do usuário e prove que sumiram;
   - token reusado: 400 "O link expirou ou já foi usado. Peça a troca de novo em Configurações."; token vencido (`UPDATE ... SET expires_at` no passado): o mesmo 400;
   - conflito: pedir a troca para um e-mail livre, criar outra conta com ele por `INSERT INTO users`, confirmar: 409 com a mensagem exata, `users.email` do solicitante inalterado;
   - limites: o segundo pedido ao mesmo `newEmail` dentro de 1 minuto responde 429 (`emailCooldown`); o sexto pedido do mesmo IP/conta em 15 minutos responde 429;
   - `GET /api/auth/export` inclui `emailChangeRequests` com `new_email` e sem `token_hash`; excluir a conta com um pedido pendente não deixa linha em `email_change_tokens`;
   - `schema_migrations` contém `010_email_change.sql` (padrão de `tests/market-closes.integration.mjs:78`).
9. **Testes sem banco** (`tests/unit.test.mjs`): `maskEmailAddress` (os exemplos do passo 3, mais parte local de 1 e de 2 caracteres); `accountEmail` com e sem `showValidity` e `showIgnoreNote` (o padrão contém "O link vale por 30 minutos" e "ignore a mensagem"; o aviso não contém nenhuma das duas); o aviso ao e-mail atual nunca contém o endereço novo inteiro nem o link de confirmação. Confirme que importar `server/mail.js` no teste não tem efeito colateral (sem SMTP real, sem rede).
10. **Doc** `docs/TROCA-DE-EMAIL.md` (curto, sem travessão): fluxo em passos, tabela `email_change_tokens`, limites e o que o aviso ao e-mail atual contém, e a regra "migração 010 em produção só com autorização do dono e antes do deploy do código". Sem credenciais.
11. Rode os comandos abaixo, escreva o relato e rode `node scripts/harness.mjs update backend concluido "<resumo>"` e `node scripts/harness.mjs release backend`.

## Critérios de aceite (observáveis)
- [ ] `git status --short` mostra só os arquivos de "Pode tocar" (mais os do Pincel, que não são seus). Nenhum arquivo de `src/`, `package.json`, `.env*`.
- [ ] `node --test tests/learning.test.mjs tests/unit.test.mjs tests/auth-cleanup.test.mjs tests/api-resilience.test.mjs tests/public-cache.test.mjs tests/qa-margem.test.mjs tests/ranking-market.test.mjs` passa.
- [ ] `npm run lint` e `npm test` passam, com total de testes maior ou igual ao anotado no passo 0.
- [ ] `npm run build` passa e, depois dele, `dist/aprender/index.html` **não** contém o título de nenhuma das 4 últimas seções da aula `acoes`, nenhum ponto principal e nenhuma fonte dela (confira com `grep -c` usando os textos lidos de `server/learning-content.js`), e contém o texto de abertura e o título da primeira seção.
- [ ] Contrato conferido pelos testes de integração (CI): os 8 casos do passo 8, com mensagens e status exatos do contrato.
- [ ] `server/migrations/010_email_change.sql` existe, é só `CREATE TABLE IF NOT EXISTS`, sem `DROP`, `ALTER` de tabela existente nem `GRANT`.
- [ ] `git diff -U0 | grep -E '^\+' | grep -v '^+++' | grep -n -E '—|tempo real|com atraso|brapi|AGF|snapshot'` não acha nada em linhas novas de mensagem, e-mail ou doc.
- [ ] Relato com tudo que ficou "não executado" e o motivo.

## Comandos de validação
Git Bash, na pasta do projeto (`...\suporte-email-2026-12-02\evorix-finance`):
```bash
git branch --show-current; git log --oneline -1
ls node_modules >/dev/null 2>&1 || npm ci
npm test 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"          # ANTES de editar: anote o total
node --test tests/learning.test.mjs 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"
node --test tests/unit.test.mjs tests/auth-cleanup.test.mjs tests/api-resilience.test.mjs tests/public-cache.test.mjs tests/qa-margem.test.mjs tests/ranking-market.test.mjs 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"
npm run lint 2>&1 | tail -8
npm test 2>&1 | grep -E "^(ℹ|#) (tests|pass|fail)|^not ok"          # DEPOIS
npm run build 2>&1 | tail -8
# aula aberta no HTML público (depois do build); os textos vêm do código, sem copiar literais:
node -e "import('./server/learning-content.js').then(({lessons})=>{const l=lessons.find(x=>x.id==='acoes');const h=require('fs').readFileSync('dist/aprender/index.html','utf8');const esc=s=>s.replaceAll('&','&amp;').replaceAll('\"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');const must=[l.text.slice(0,60),l.sections[0].title];const mustNot=[...l.sections.slice(1).map(s=>s.title),...l.takeaways,...l.sources.map(s=>s.title)];console.log('presentes:',must.map(t=>h.includes(esc(t))||h.includes(t)));console.log('ausentes (todos devem ser false):',mustNot.map(t=>h.includes(esc(t))||h.includes(t)))})"
# Integração (só com MySQL descartável em 127.0.0.1:3307; senão, "não executado"):
netstat -ano | grep -E ":3307\b" || echo "sem MySQL em 3307: integração NÃO executada (roda na CI da PR)"
# Se houver, use EDIV_TEST_MYSQL_DISPOSABLE=true e TARGET_MYSQL_HOST/PORT/USER/PASSWORD do banco descartável
# (os valores do job de integração estão em ../.github/workflows/quality.yml; nunca copie para o relato):
#   npm run test:integration
git status --short
git diff -U0 | grep -E '^\+' | grep -v '^+++' | grep -n -E '—|tempo real|com atraso|brapi|AGF|snapshot'; echo "novas linhas exit=$? (1 = limpo)"
```
Esta máquina não tem Docker nem MySQL (conferido em 02/12/2026): `npm run test:integration` e os testes de navegador com banco ficam **"não executado, roda na CI da PR"**. Não suba contêiner nem servidor de banco por conta própria.

## Regras de segurança
- Nada de segredo, token, `.env` ou credencial em código, log, relato ou doc. Tokens de teste são gerados em tempo de execução, nunca fixos.
- Testes nunca usam o banco de produção, o Aiven nem a produção. **Nenhuma migração em banco real**; `db:migrate`, `db:migrate:aiven`, `db:provision:qa` e `db:transfer:aiven` não são seus.
- Nunca grave o token em claro (só o SHA-256), nunca o coloque na query nem em log; `console.error` só com `error.code`.
- A resposta 202 do pedido não pode revelar se o novo endereço já tem conta (mesma mensagem e mesmos campos). O tempo de resposta continua uma limitação conhecida (nota "Contexto Escola", seção 6, pendência de 30/11); **não** tente corrigir isso aqui, só registre no relato.
- O aviso ao e-mail atual mostra o novo endereço só mascarado.
- Não fazer commit, push nem deploy. Não adicionar linha de autoria de IA (nem `Co-Authored-By`, nem "Generated with") em código, testes, doc ou relato; a autoria é só do dono.
- Sem travessão (—) em texto corrido novo.

## Formato do relato de volta
Em português, em `docs/harness/relatos/suporte-email-backend-2026-12-02.md`: arquivos alterados; total de `npm test` antes e depois; decisões (ordem das rotas e limitadores, cadeia de orçamento, 409 sem consumir o token); achados com `arquivo:linha`; para cada comando, passou, falhou ou não executado, com totais; o que ficou "não executado" (integração e navegador com banco, motivo); limitações (tempo de resposta e enumeração); impacto para o usuário; **lembrete de que a migração 010 precisa de autorização do dono e vai à produção antes do deploy**; próximo passo.
Ao terminar, responda com `maestri ask "Orquestrador" "Tijolo suporte-email: <resultado>; migração 010 criada (não aplicada em banco real); rotas email/change e email/confirm; serializeLessons limitado; lint <r>, npm test <antes>/<depois>, build <r>; não executado <lista>; relato em docs/harness/relatos/suporte-email-backend-2026-12-02.md"`.
