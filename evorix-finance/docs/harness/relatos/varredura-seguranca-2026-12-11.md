# Varredura de segurança, velocidade de API e exibição (11/12/2026)

Pedido do dono: varrer o site inteiro atrás de brechas (front, back, API, SQL injection), deixar as APIs mais rápidas e corrigir falhas de exibição até as 14:00.

- Branch: `vitorrampazzi/varredura-seguranca-2026-12-11`, a partir da main 76525b3.
- Execução: quatro frentes em paralelo, com arquivos separados (backend de segurança, performance de API, front e um revisor independente só de leitura). O Orquestrador revisou o diff linha a linha e rodou a validação final. Depois, o ciclo normal: Lupa (revisão), Vigia (QA) e Chave (publicação).
- Desvio do fluxo: por causa do prazo do dono, os briefs saíram direto do Orquestrador, sem passar pela Pauta.

## Resultado da varredura

Nenhuma brecha de severidade alta. Conferido e em ordem:

- **SQL:** todas as consultas usam placeholder. Os SQL dinâmicos interpolam só constantes do código.
- **Acesso a dados de outra pessoa (IDOR):** sem caso encontrado. Toda leitura e escrita filtra por `user_id` ou confere o perfil na API.
- **Sessão:** cookie `__Host-`, HttpOnly, SameSite Strict e Secure; checagem de origem nas escritas; tokens guardados como SHA-256, de uso único e com expiração.
- **Front:** não há `dangerouslySetInnerHTML`, `eval` nem `innerHTML`. Os links externos têm `rel`. O retorno após o login aceita só caminho interno. Nenhum segredo fica no navegador.
- **Cabeçalhos:** CSP sem `unsafe-inline` em script, `frame-ancestors 'none'`, nosniff, Referrer-Policy e Permissions-Policy.
- **CI:** os workflows têm permissão só de leitura, as ações são fixadas por hash, usam `persist-credentials: false` e não há `pull_request_target`.
- **Segredos:** o histórico inteiro do git não tem `.env`, chave nem token (repositório público). Os `.env.example` só têm placeholders.
- **Dependências:** `npm audit --omit=dev` deu 0 vulnerabilidades.
- **Produção:** 0 erros de execução na Vercel em 7 dias (consulta só de leitura). O assistente de IA continua travado em produção (`deployment-policy.mjs`).

## Correções

### Segurança (backend)

1. **Troca de e-mail pendente sobrevivia à nova senha.** Severidade média.
   - Causa: a troca de e-mail entrou na #69 depois das rotas de senha, e o reset e a troca de senha não cancelavam o pedido pendente.
   - Agora as duas rotas apagam o token de troca de e-mail não usado, na mesma transação (`server/auth.js`).
2. **Conta bloqueada conseguia confirmar troca de e-mail com link antigo.** Severidade média.
   - Causa: `/email/confirm` não olhava `user_access.blocked_at`.
   - Agora a conta bloqueada recebe a mesma resposta de link inválido.
3. **Nome de arquivo malformado na importação de planilha dava erro 500.** Severidade baixa.
   - Causa: `decodeURIComponent` sem proteção.
   - Agora a função `server/upload-file-name.js` decodifica com reserva e filtra também `\x7f` e os caracteres bidirecionais que disfarçam a extensão.
4. **Cabeçalhos:** entraram `Cross-Origin-Opener-Policy: same-origin` e `Strict-Transport-Security: max-age=31536000; includeSubDomains` nas páginas estáticas (`vercel.json`), sem `preload`. O valor é idêntico ao que a API já mandava pelo helmet. Por indicação da Lupa, não se usou 2 anos, que seria um compromisso maior que o atual sem decisão do dono.

### Velocidade de API

1. **Série de preços do gráfico:** CPU por requisição caiu de ~33 ms para ~5 ms (medido). Os dias do calendário B3 agora são memorizados (`server/market/b3-calendar.js`). Foram 97.840 datas comparadas, sem diferença.
2. **Reserva do teto diário de cotações:** um acesso a menos ao banco antes de cada chamada ao provedor (`server/provider-cache.js`). O teto continua sendo o mesmo UPDATE condicional atômico. Ganho estimado, sem banco local.
3. **Histórico da empresa** (`/api/rankings/history/:ticker`): o cache privado de 1 h chegou a entrar, mas foi revertido.
   - A integração da CI (`tests/dividend.integration.mjs:93`) exige `no-store` nessa rota: resposta de rota com conta não fica em cache, nem no navegador.
   - Era o mesmo risco que a Lupa apontou: o dado continuaria no computador compartilhado depois de sair da conta.
4. **Home logada e página logada da empresa:** o pedido de cotação (`/api/rankings/market`) sai junto com o da publicação, e não depois dele. É uma ida ao servidor a menos na abertura (`RankingHighlights.tsx`, `StockResearch.tsx`), como o ranking logado já fazia.
5. **Sugestões recusadas:**
   - `latestRanking()` em `/api/rankings/public`: a resposta já fica 60 s na borda, e a mudança arriscava a ordem do ranking.
   - Cache em memória do ranking logado: mostraria a publicação antiga logo depois de publicar.
   - Rodar em paralelo a limpeza de sessões e as notificações: abriria mais conexões no plano gratuito do Aiven.

### Exibição e acessibilidade (front)

1. **Cartão do topo da home logada:** branco com borda no tema claro, como a home pública.
2. **Página logada da empresa:** passa a mostrar o aviso educativo e de que dividendos não são garantidos, com o mesmo texto do rodapé público.
3. **`/ranking/acao`:** ganha h1 (só para leitor de tela) no estado de erro.
4. **`/aprender`:** a playlist deixa de ser um `aside` dentro do `main`.
5. **Salto de layout em `/aprender` (CLS de 0,227 a 1920 px):** no modo público, o bloco cinza de 80 px do carregamento virou uma linha de texto, no lugar do aviso do visitante que a substitui. O CLS não foi medido de novo.
6. **Busca no ranking logado:** clicar num filtro logo depois de digitar não perde mais a busca. Os filtros partem de `window.location.search` (`IncomeRanking.tsx`).
7. **Esqueleto de carregamento da página pública da empresa:** ganha h1 só para leitor de tela.

## Pendências para o dono (não decididas)

- **Turnstile sem chaves:** enquanto as chaves não existirem, um script trocando de IP pode gastar a cota diária de 90 e-mails com cadastros falsos. Isso bloqueia "esqueci a senha" e confirmação até o dia virar. Saídas: criar as chaves do Turnstile, ou reservar parte da cota para "esqueci a senha".
- **Sessões na troca de e-mail:** encerrar as outras sessões depois da troca de e-mail muda a experiência; é decisão do dono.
- **Tempo de resposta:** o tempo de resposta ainda pode revelar se um e-mail tem conta (já conhecido).
- **Índices nas conversas de suporte:** `(updated_at)` e `(user_id, updated_at)` ajudariam quando a tabela crescer. Exigem migração.
- **Firewall da Vercel:** a configuração não pôde ser lida pela integração (sem permissão); vale conferir as regras de limite em `/api/auth/*` no painel.

## Validação

Rodado pelo Orquestrador às 13:47, com o diff final completo, dentro de `evorix-finance/`:

- `npm run lint`: exit 0.
- `npm test`: 371 de 371 passaram (eram 360 na main). Os 11 novos estão em `tests/security-hardening.test.mjs` (6) e `tests/api-performance.test.mjs` (5).
- Code review independente do diff final (só leitura): aprovado com ressalvas, sem bloqueante. As ressalvas foram devolvidas ao executor:
  - caracteres bidirecionais literais numa regex e num teste ("Trojan Source"), trocados por escapes;
  - HSTS das páginas alinhado ao da API, que já mandava `includeSubDomains`;
  - testes das regras novas de `auth.js` que só conferem o texto do código. A integração da CI executa essas rotas.
- `npm run build`: exit 0, com o HTML público gerado para 8 rotas.
- `npx tsc --noEmit -p tsconfig.app.json` (executor do front): exit 0.
- Regras da nota conferidas no diff:
  - nenhum texto proibido na tela nem travessão novo;
  - `safety-margin.mjs`, `ranking-order.mjs`, migrações e `package-lock.json` intactos;
  - sem dependência nova.

Ciclo normal antes da publicação:

- **Vigia (QA): apto.**
  - lint, 371 de 371, build e `npm audit --omit=dev` com 0 vulnerabilidades;
  - arquivos protegidos intactos;
  - nenhum texto proibido.
- **Lupa (code review): aprovado com ressalvas**, zero bloqueante, zero importante e 6 menores:
  - **HSTS:** alinhado a 1 ano, como a API.
  - **Aceitos como estão:**
    - o caso de teto esgotado no cache do provedor custa 3 idas ao banco;
    - pode sair uma chamada de cotação não usada quando a publicação é antiga;
    - `latestParams` depende do BrowserRouter.
  - **Para depois da publicação:** dois casos de integração com `clone()`:
    - reset cancela a troca de e-mail pendente;
    - conta bloqueada recebe 400 em `/email/confirm`.
  - **Observação:** o `border-l-2` do `loadingStatus` da área logada de `/aprender` é anterior a esta missão.

- **CI da PR #72, primeira rodada (commit 489e338):**
  - `quality` falhou na integração: `dividend.integration.mjs:93` espera `no-store` no histórico da ação;
  - `dependency-security` e Vercel ficaram verdes;
  - correção: o cache do histórico foi revertido e o teste de código-fonte agora confere que a rota mantém o `no-store` padrão.

- **CI da PR #72, segunda rodada (commit d6dbce2):** `quality` falhou em `market-no-migration.integration.mjs:102`, com 401 no POST do analista. A causa raiz foi achada pela Lupa e conferida pelo Orquestrador, e não vem da PR:
  - o teste congela o relógio em 05/11/2026 22:10 UTC;
  - o login grava o vencimento da sessão como esse relógio mais 30 dias, ou seja, 05/12 22:10 UTC;
  - o banco confere o vencimento com a data real, então desde 05/12 a sessão nasce vencida;
  - a main só passou em 03/12 porque rodou antes dessa data.
  - Correção só no teste: depois da fixture, as sessões são renovadas com o relógio do banco. O servidor está certo e não mudou.

Não executado nesta máquina:

- `npm run test:integration` e os testes de navegador: não há MySQL descartável na porta 3307. As três mudanças de `server/auth.js` só foram testadas pelo código-fonte; a CI da PR roda a integração com MySQL 8.4.
- Medição de CLS e conferência visual em 320, 768 e 1280 px.
- Nada foi testado contra produção.

## Próximo passo

Com a autorização do dono:

1. Commit só com o nome do dono, push da branch e PR.
2. CI verde, incluindo integração e navegador.
3. Merge com squash.
4. Conferir a produção: `/`, `/aprender`, `/api/rankings/public` e o cabeçalho HSTS.
