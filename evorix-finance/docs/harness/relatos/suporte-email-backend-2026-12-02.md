# Relato backend: troca de e-mail e aula aberta limitada

Data: 02/12/2026. Branch da missão `suporte-email-2026-12-02`, base `169b93e`. Worktree isolado. Nenhum commit, nenhum push, nenhum banco real, nenhum segredo. A migração 010 não foi aplicada em nenhum banco.

## Arquivos alterados

Backend e migração:
- `server/migrations/010_email_change.sql` (novo): tabela `email_change_tokens`, `CREATE TABLE IF NOT EXISTS`, sem `DROP`, `ALTER` ou `GRANT`.
- `server/auth.js`: rota `POST /email/change` (linha ~929) com a cadeia `emailChangeIpLimiter`, `requireAuthenticatedUser`, `emailChangeAccountLimiter`, `validateEmailChange`, `emailCooldown`, `emailRecipientLimiter`, `emailBurstBudget`, `emailDailyBudget`, `issueEmailChange`. Rota `POST /email/confirm`. Helpers `emailChangeUrl` e `deliverEmailChange`. Exportação com `emailChangeRequests`. Os quatro limitadores de e-mail vêm de `./security-limits.js` (não há import circular: `security-limits.js` não importa `auth.js`).
- `server/mail.js`: `accountEmail` ganha `showValidity` e `showIgnoreNote` (padrão igual ao atual); `emailDeliveryAvailable()`, também usada por `registrationAvailability` com o mesmo resultado; `emailChangeNotice()`, aviso ao e-mail atual; `maskEmailAddress()`.
- `server/auth-cleanup-policy.js` e `server/index.js`: limpeza dos pedidos vencidos ou usados.
- `server/learning-content.js`: `serializeLessons(false)` limitado.

Não alterados nesta correção: `server/app.js` e `server/security-limits.js` voltaram ao HEAD (`git diff` vazio nos dois). Por isso o orçamento de e-mail não é mais montado em `app.js`.

Testes:
- `tests/learning.test.mjs`: chaves da aula aberta do visitante; teste de vazamento (seções seguintes, pontos principais e fontes, textos lidos de `lessons`).
- `tests/integration.test.mjs`: visitante em `GET /api/learning` com o contrato novo; grupo "troca de e-mail" com 12 subtestes, incluindo os casos novos de cooldown.
- `tests/unit.test.mjs`: máscara, `accountEmail` com e sem as opções, aviso sem o endereço novo nem o link. Define valores fictícios de MySQL antes de importar `mail.js` (só chaves ausentes).
- `tests/auth-cleanup.test.mjs`: 3 comandos por rodada, 6 após a segunda, 3 na concorrência.
- `tests/api-resilience.test.mjs`, `tests/public-cache.test.mjs`, `tests/qa-margem.test.mjs`, `tests/ranking-market.test.mjs`: só a regex do stub, com `email_change_tokens`.

Doc:
- `docs/TROCA-DE-EMAIL.md` (novo).
- Este relato.

Não tocados: `src/`, `public/`, `index.html`, `site-pages.mjs`, `vercel.json`, `scripts/`, `package.json`, `package-lock.json`, `server/backup.js`, `server/permissions.js`, os testes de navegador e `docs/CENTRAL-DE-AJUDA.md`. Os arquivos de interface modificados no `git status` são do Pincel.

## Ordem do orçamento de e-mail (correção da revisão)

Regra: o orçamento de e-mail só é gasto depois que o pedido passou por todas as checagens.

Ordem da rota `POST /api/auth/email/change`:
1. `emailChangeIpLimiter`: limite por IP, antes da sessão (5 a cada 15 minutos).
2. `requireAuthenticatedUser`: visitante recebe 401 aqui, sem gastar nada além do limite por IP.
3. `emailChangeAccountLimiter`: limite por conta (5 a cada 15 minutos).
4. `validateEmailChange`: 503 se o envio não está configurado; e-mail inválido (400); corpo estrito (400); mesmo endereço da conta (400); senha atual (401). No fim grava `req.securityEmail` e chama `next()`.
5. `emailCooldown`, `emailRecipientLimiter`, `emailBurstBudget`, `emailDailyBudget`: só rodam para pedidos que passaram pela validação. Senha errada e pedidos mal formados não gastam o cooldown do novo endereço.
6. `issueEmailChange`: transação, envio dos e-mails e resposta 202.

Pedido para endereço que já tem conta: passa pelas mesmas etapas e gasta orçamento igual aos outros. A resposta 202 não muda.

Consequência no limite de conta: o 429 do cooldown (passo 5) também conta no limite de conta (passo 3), porque o limite de conta roda antes. Por isso o sexto pedido da conta é o 429, mesmo que o quinto seja o cooldown.

## Decisões

- 503 só por falta de e-mail. A validação acontece antes de qualquer gasto de orçamento.
- A senha é conferida antes de consultar se o endereço existe.
- Transação: trava o usuário, apaga os pedidos pendentes, consulta o novo endereço. Se já houver conta, não grava token e não envia ao novo endereço; o aviso ao atual sai normalmente. A resposta 202 é a mesma nos dois casos.
- `verificationUrl` só aparece em desenvolvimento, quando o token foi gravado e não há SMTP.
- Confirmação: trava usuário e depois token, como em `verify-email`. Atualiza o e-mail, marca o token como usado, apaga os pedidos de troca, os tokens de verificação e de recuperação de senha. `user_sessions` não é tocada.
- 409 na confirmação (endereço ocupado): rollback. O token não é consumido e a conta mantém o endereço antigo.
- Aviso ao e-mail atual: mostra só o endereço mascarado, sem o endereço novo inteiro, sem link e sem token. Coberto por teste de unidade.
- Confirmação: `verificationLimiter("email-change-confirm")`, 8 a cada 15 minutos por IP.

## Testes novos desta correção

- Senha errada e depois senha certa para o mesmo novo endereço em menos de 1 minuto: 401 e depois 202. O contador do cooldown fica em 0 após o 401 e em 1 após o 202.
- Mesmo e-mail (com maiúsculas) e e-mail inválido: 400, e o contador do cooldown continua em 0.
- Mantidos: visitante 401; segundo pedido válido ao mesmo endereço em 1 minuto dá 429; sexto pedido em 15 minutos dá 429.

## Achados

Os dois achados da revisão anterior (orçamento gasto antes das checagens, e 503 depois do orçamento) foram corrigidos pela nova ordem.

1. Tempo de resposta (`server/auth.js`, `deliverEmailChange`): mitigada, não eliminada. Os dois envios saem em paralelo (`Promise.allSettled`), então o caminho com endereço livre (dois e-mails) e o com endereço já em uso (um e-mail) levam tempo parecido. Mas no caminho com endereço já em uso ainda há um envio a menos e um `INSERT` a menos, então uma diferença de tempo pode existir. O corpo e a mensagem da resposta são iguais. Pendência já registrada na nota Contexto Escola (seção 6).
2. Testes de navegador do Pincel: `tests/accessibility.browser.mjs` e `tests/browser-experience.mjs` ainda citam `takeaways` e `sources` da aula aberta. Precisam de atualização do lado da interface. Não editei esses arquivos.

## Comandos e resultados

- `npm run lint`: saída 0.
- `npm test`: 360 de 360, saída 0 (também após o envio em paralelo). Antes da correção anterior o total era 357 de 357, e antes da missão, 347 de 347. O total maior que 357 vem de testes acrescentados por outros agentes no mesmo worktree, não da correção.
- `npm run build`: saída 0. Gerou 8 rotas públicas.
- Suítes diretas da rodada anterior (learning, unit, auth-cleanup, api-resilience, public-cache, qa-margem, ranking-market): 72 de 72 antes desta correção.
- `dist/aprender/index.html`: a abertura e o título da primeira seção de `acoes` aparecem; nenhum dos 16 textos do restante da aula aparece. Checado na rodada anterior, antes desta correção, que não mudou o HTML público.
- Varredura das linhas novas por travessão e termos proibidos: limpa nos arquivos deste executor.

## Não executado e por quê

- `npm run test:integration`, incluindo os casos novos de cooldown, o grupo de troca de e-mail, a visitante em `/api/learning` e a migração 010 aplicada no schema descartável: não executado. Não há MySQL descartável em 127.0.0.1:3307 nesta máquina, e o brief proíbe o banco do Aiven. Roda na CI da PR.
- Testes de navegador (`tests/*.browser.mjs`): não executados. Dependem de build e de navegador, e a tela é do Pincel.
- Migração 010 contra banco real: não aplicada.

## Limitações

- Tempo de resposta do pedido (achado 1).
- Pedidos pendentes, usados ou vencidos ficam na tabela até a limpeza horária.
- Pedidos com senha certa gastam orçamento de e-mail do projeto como os outros pedidos válidos. Isso é o esperado: o orçamento só existe para pedidos que realmente enviariam e-mail.

## Impacto para o usuário

- Quem não tem conta vê na aula `acoes` só a abertura e a primeira seção, sem pontos principais, fontes, vídeo nem quiz. As outras aulas continuam fechadas.
- Quem tem conta troca o e-mail em Configurações. A troca só vale depois do clique no link enviado ao novo endereço.
- O HTML pré-renderizado de `/aprender` passa a conter só o trecho da aula aberta, porque `scripts/prerender.mjs` usa `serializeLessons(false)`.

## Migração 010: precisa de autorização do dono

A migração 010 cria a tabela `email_change_tokens`. Ela vai a produção só com autorização explícita do dono, e antes do deploy do código que usa a tabela. Nenhum comando de migração deve rodar contra o banco real sem essa autorização.

## Correção da PR #69 (falhas de CI)

1. Integração (`quality`): os subtestes de troca de e-mail que usavam a conta `a` com a senha original falhavam, porque um teste anterior da suíte troca a senha de `a` para `password + '-changed'`. Os seis subtestes que usavam `a` (visitante, cooldown com senha errada, validação, pedido feliz, outra conta e novo pedido que invalida o anterior) agora criam a própria conta com `clone()`, com e-mail próprio. As asserções de cada teste não mudaram. Nenhum código de produto foi alterado.
2. Dependências (`dependency-security`): `npm audit fix` sem `--force`. `package.json` não mudou (hash igual); só `package-lock.json` mudou.
   - Antes: 12 alertas (1 crítico, 1 alto, 10 moderados). Depois: 0. `npm audit --audit-level=high` sai 0.
   - Versões alteradas: `react-router` e `react-router-dom` de 7.18.3 para 7.18.7 (alerta alto); `cross-spawn` de 7.0.6 para 7.1.2 (crítico); `eslint` de 10.10.0 para 10.16.0; `minimatch` de 10.2.6 para 11.0.10 (dependência transitiva, troca de versão maior feita pelo `audit fix`, sem mudança de `package.json`); `typescript-eslint` e `@typescript-eslint/parser` de 8.70.0 para 8.74.0.
   - Não há `argon2` nem `cross-env` entre os alertas desta auditoria local. Se o alerta da PR veio de outra fonte, vale conferir no painel do GitHub.

Resultados desta correção:
- `npm run lint`: saída 0.
- `npx tsc -b --noEmit`: saída 0.
- `npm test`: 360 de 360, saída 0.
- `npm run build`: saída 0.
- `npm run test:integration`: não executado aqui (sem MySQL descartável). Roda na CI da PR.
- Nada foi commitado nesta correção.

## Próximo passo

1. CI roda `test:integration` na PR (inclui os casos novos de cooldown).
2. Pincel ajusta os testes de navegador citados no achado 2.
3. Dono autoriza a migração 010 antes do deploy.
