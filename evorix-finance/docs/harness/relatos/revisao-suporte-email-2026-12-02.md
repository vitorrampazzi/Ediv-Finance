# Revisão de código: suporte, troca de e-mail e aula aberta (02/12/2026)

Revisor: Lupa (somente leitura). Branch `suporte-email-2026-12-02`, base 169b93e. Escopo: o diff inteiro de `evorix-finance/` (28 arquivos alterados e 8 novos), incluindo plano, briefs e relatos.

## Veredito: APROVADO COM RESSALVAS

- Bloqueantes: 0.
- Importantes: 6 (quatro de texto ou estilo baratos de corrigir, uma lacuna de teste e uma condição de ordem de publicação).
- Menores: 8.

Nada na troca de e-mail, na migração 010 ou na aula aberta impede a publicação. Os itens 1 a 5 abaixo são correções pequenas que valem entrar antes da PR. O item 6 é um portão para o Chave, não uma mudança de código.

## O que executei e o que não vi

Executado nesta revisão:
- `npx eslint` nos 13 arquivos de código alterados (`server/auth.js`, `mail.js`, `index.js`, `auth-cleanup-policy.js`, `learning-content.js`, `supportHelp.ts`, `emailChange.ts`, `SupportHelpCenter.tsx`, `Transparencia.tsx`, `Configuracoes.tsx`, `VerifyEmailPage.tsx`, `Aprender.tsx`, `Metodologia.tsx`): saída 0, sem `eslint-disable` novo.
- `npx tsc --noEmit -p tsconfig.app.json`: saída 0.
- `node --test` em `learning`, `site`, `unit`, `auth-cleanup`, `api-client`, `public-cache` e `api-resilience`: 73 testes, 73 passaram, 0 falhas.

Não vi, e o Vigia precisa conferir:
- O HTML pré-renderizado de `/aprender` e o bundle JS gerados. Não há `dist` neste worktree e não rodei build para não gravar nada. A evidência indireta está na seção 3.
- Os testes de integração e de navegador. Não há MySQL descartável na máquina (os relatos do Tijolo e do Pincel dizem o mesmo). Li o código dos testes, mas não os executei.

## Achados

### Importantes

**1. [importante] `src/lib/supportHelp.ts:334`: o FAQ manda o visitante usar um botão que não existe**
- Problema: a resposta `esqueci-senha` diz `Use "Recuperar senha" na tela de entrada`. O link da tela de entrada se chama "Esqueci minha senha" (`src/pages/auth/LoginPage.tsx:138`). O rótulo "Recuperar acesso" só existe no atalho da própria central.
- Como ver: abrir `/entrar` e procurar "Recuperar senha".
- Correção: trocar para `Use "Esqueci minha senha" na tela de entrada`. O texto vem do plano (linha 207), então o plano também precisa do ajuste.

**2. [importante] `src/lib/supportHelp.ts:172`: afirmação sem fonte no código nem nos documentos**
- Problema: "O preço-teto só muda quando a equipe publica uma nova análise, em geral perto da divulgação dos resultados trimestrais". A primeira parte está certa (a documentação de margem diz que o teto só muda com nova análise). A cadência "perto dos resultados trimestrais" não aparece em `server/`, `src/` nem em `docs/` (as únicas ocorrências de "trimestral" tratam da frequência de proventos e de um gráfico). É promessa de calendário sobre número financeiro.
- Correção: confirmar com o dono ou com a nota Contexto Escola; sem confirmação, retirar o trecho "em geral perto da divulgação dos resultados trimestrais". Origem: plano, linha 138.

**3. [importante] `src/components/support/SupportHelpCenter.tsx:179`: ainda há uma linha decorativa lateral**
- Problema: o bloco do topo usa a classe `page-intro`, que em `src/index.css:469` aplica `border-l-2 border-evo-accent/60`. O dono pediu para tirar linhas decorativas da `/suporte`, e o critério do plano cita `border-l-2`. Os blocos `border-l-2` e `border-y` antigos saíram, mas este ficou. Vale também para `/app/conversas`, que usa o mesmo componente.
- Como ver: abrir `/suporte` e olhar a borda esquerda do bloco "Como podemos ajudar?".
- Correção: remover `page-intro` dessa linha e deixar só `p-3 sm:p-6` se precisar de respiro. `StockResearch.tsx:247` usa a mesma classe e não faz parte do escopo.

**4. [importante] `docs/CENTRAL-DE-AJUDA.md` e `src/pages/Metodologia.tsx:62`: o documento afirma o que o código não faz**
- Problema: o documento diz que "a página de Metodologia só mostra o e-mail a quem tem conta". Só o botão `mailto` ("Falar com a equipe", linha 181) passou a exigir conta. A linha "Contato público" (`Metodologia.tsx:62`) continua exibindo o endereço em texto, junto com "Horário de atendimento", para qualquer visitante. Isso também enfraquece a frase "O atendimento com a equipe é exclusivo para quem tem conta".
- Como ver: abrir `/metodologia` sem sessão com o contato público preenchido em `/api/support/information` (rota pública por desenho).
- Correção: decisão do dono. Opção A: ocultar a linha "Contato público" para visitante (mesmo `user &&`). Opção B: manter por transparência profissional e corrigir a frase do documento. Qualquer uma das duas deixa texto e código coerentes.

**5. [importante] `tests/browser-experience.mjs`: nenhum teste cobre o critério principal do dono**
- Problema: busquei em `tests/*.mjs` por "Falar com a equipe", "Perguntar à equipe", "Acompanhar atendimento", "Entrar e falar" e por `mailto` e não achei nada. Nada impede que um botão de contato ou um `mailto` volte para o visitante em `/suporte`, nem que o membro perca "Perguntar à equipe". Existem testes novos de troca de e-mail e de aula, mas não deste critério.
- Correção: um caso de navegador sem sessão em `/suporte` que confirme zero ocorrências de `a[href^="mailto:"]` e de "equipe" em botões ou links de contato (a frase "O atendimento com a equipe é exclusivo para quem tem conta" é texto, não botão), com "Criar conta grátis" e "Entrar" presentes. Outro caso com sessão que confirme "Perguntar à equipe" ao abrir uma resposta.

**6. [importante, portão de publicação] `server/auth.js:1170`, `:1024`, `server/auth-cleanup-policy.js:4`: o que acontece se o código subir antes da tabela**
- Se `email_change_tokens` não existir:
  - `GET /api/auth/export` falha com 500 para todos os usuários, porque a consulta nova roda dentro do laço sem tratamento (`auth.js:1170`). Essa rota é o direito de acesso da LGPD, então a falha não fica restrita à função nova.
  - `POST /api/auth/email/change` devolve 500 depois de gastar a verificação de senha e o orçamento de e-mail.
  - A limpeza horária registra um aviso por hora. As duas primeiras instruções (sessões e tokens de cadastro) já rodaram antes da terceira falhar, então elas continuam sendo limpas.
- Atenuante: o plano manda aplicar a 010 antes do deploy. A migração em si está segura: só `CREATE TABLE IF NOT EXISTS`, tipos e collations iguais aos de `001_identity.sql`, chave estrangeira com `ON DELETE CASCADE`, nenhuma tabela existente alterada.
- Correção (Chave): conferir a linha `010_email_change.sql` em `schema_migrations` (e a tabela) antes de promover o deploy, e registrar isso no relato. Se quiser defesa no código: capturar `ER_NO_SUCH_TABLE` só na consulta `emailChangeRequests` do export e devolver lista vazia.

### Menores

**7. [menor] `server/auth.js:894-935`: o tempo de resposta distingue endereço com conta (limitação já conhecida)**
- A resposta é idêntica, mas o caminho "endereço já usado" envia um e-mail (só o aviso) e o caminho normal envia dois, em série e com `await`. O documento `TROCA-DE-EMAIL.md` já registra a pendência. Exige sessão, senha correta e no máximo 5 pedidos a cada 15 minutos por conta, então o risco prático é baixo.
- Correção: enviar os dois e-mails em paralelo (`Promise.allSettled`) em vez de em série, ou não aguardar os envios depois do commit (com `.catch` registrando só `error.code`). Em desenvolvimento, `verificationUrl` só vem quando o endereço está livre, o que é o mesmo oráculo e fica restrito a `allowDevelopmentEmailLinks`.

**8. [menor] `src/pages/auth/VerifyEmailPage.tsx:80-83`: a sessão do navegador pode continuar com o e-mail antigo**
- A atualização só roda se `session.current.user` já existir ao fim da confirmação. Se o `/api/auth/me` inicial ainda estiver em andamento (e tiver lido o e-mail antigo), `refreshSession()` ou nem roda (usuário ainda nulo) ou reaproveita a mesma promessa pendente (`AuthProvider.tsx:70-71`). Janela estreita, e o estado se corrige na próxima reconciliação (60 s ao focar a aba).
- Correção: chamar `refreshSession()` sempre que `emailChange` for verdadeiro, depois de o `/me` pendente terminar.

**9. [menor] `src/lib/supportHelp.ts:380`: "criptografia" para senha**
- A senha é guardada com hash Argon2, que não é criptografia reversível. Para o leitor leigo a frase funciona, mas a precisão importa numa página de segurança.
- Correção: "guardada de forma protegida, com um hash que não permite recuperar a senha original". Origem: plano, linha 227.

**10. [menor] `src/lib/supportHelp.ts:285` e `erro-pagina`: texto fala em enviar algo à equipe, e o visitante não tem canal**
- `video-nao-abre` ("abra uma conversa com a equipe") só é lida por quem vê vídeos, que são membros, então está coerente. `erro-pagina` ("O que envio à equipe?") é lida também por visitante, que não tem para onde enviar. Sem impacto grave, mas destoa da frase "atendimento exclusivo para quem tem conta".
- Correção: abrir com "Se você tem conta, anote…" ou deixar o visitante só com o passo de atualizar e conferir a conexão.

**11. [menor] `src/lib/supportHelp.ts:255`: "Algumas falas dos vídeos citam aulas que ainda vão entrar no site"**
- Não verifiquei esta afirmação (não está no código). É coerente com o que o dono já informou sobre vídeos pendentes, mas é promessa de conteúdo futuro numa página pública. Origem: plano, linha 174. Confirmar ou retirar.

**12. [menor] `src/components/support/SupportHelpCenter.tsx:247`: `div` com `aria-label` sem `role`**
- `aria-label` em `div` sem papel não é anunciado de forma confiável. Correção: `role="group"`, como já está no grupo "Buscas frequentes".

**13. [menor] `src/lib/supportHelp.ts:454`: regex com caracteres combinantes literais**
- `/[̀-ͯ]/g` funciona (U+0300 a U+036F), mas os dois extremos são invisíveis no editor e quebram numa revisão futura. Correção: `/[̀-ͯ]/g`.

**14. [menor] `src/lib/supportHelp.ts:293`: palavra de busca oculta "youtube"**
- Não aparece na tela (as palavras de busca não são renderizadas e o teste proíbe o termo no texto visível), então não infringe a regra. Registro só porque um visitante que digitar "youtube" acha a resposta. Sem ação necessária; se o dono quiser a palavra fora de qualquer lugar, trocar por "player".

## Verificação por prioridade

### 1. Honestidade financeira
Nenhum número, preço, margem ou provento novo no diff. O texto do FAQ foi conferido contra o código:

- Ordem do ranking pela margem exibida, sem margem no fim, posição fixa: confere (`IncomeRanking.tsx:278-283`, `orderByDisplayedMargin`).
- Ordenar pelo nome no ranking completo: confere (`IncomeRanking.tsx:827-845`, opção "Nome da empresa").
- Marcas "defasada" e "da pesquisa": conferem (`marketData.ts:312,410,429,468`). Nada aparece como zero.
- Proventos por tipo (Dividendo, JCP, Outros), agrupados pela data de pagamento, agendados hachurados: conferem (`stockHistory.ts:115-117`, `HistoryCharts.tsx:174-193,253-275,381`).
- Links de 30 minutos no cadastro, na recuperação de senha e na troca de e-mail: conferem (`auth.js:184, 685, 997`).
- Reenvio de confirmação existe na tela (`ConfirmationHelp.tsx:77-78`), conta só funciona depois de confirmar (`auth.js:273`), troca de senha encerra as sessões (`auth.js`, rota de troca de senha), exclusão permanente (`DELETE FROM users`, `auth.js:561+`), vídeo só carrega ao clicar em "Carregar vídeo" (`LearningVideo.tsx`): conferem.
- Os dois pontos sem respaldo (itens 1 e 2) e a promessa de conteúdo futuro (item 11) vêm do plano e foram transcritos fielmente.

### 2. Segurança
Nada bloqueante. Pontos conferidos em `server/auth.js:848-1100` e `server/mail.js`:

- **Conta existente:** a resposta 202 é a mesma nos dois casos e o 400 de "mesmo e-mail" só compara com o e-mail da própria sessão. O único canal restante é o tempo (item 7).
- **Token:** gerado por `makeOpaqueToken`, gravado só como `digest(token)`, vai apenas no fragmento da URL (`url.hash`, `auth.js:~886`), nunca em query. O log registra só `error.code` (`auth.js:~920, 931`). O teste de integração confere que a exportação não traz `token_hash`.
- **Transação:** pedido e confirmação travam primeiro o usuário (`FOR UPDATE`) e depois o token, na mesma ordem em todo lugar, sem risco de deadlock. O 409 (`ER_DUP_ENTRY`) faz rollback e deixa o token sem uso; o teste de integração confere os dois efeitos.
- **Ordem dos limitadores:** IP, sessão, limite por conta, 503 de e-mail indisponível, validação, senha, e só então cooldown e orçamento de e-mail (`auth.js:1024-1034`). Senha errada e validação inválida não gastam o orçamento (testes `senha errada não gasta o cooldown` e `validação do corpo`). Como a sessão exige e-mail confirmado (`auth.js:273`), esgotar o orçamento global com contas gratuitas continua exigindo endereços reais.
- **Sessão e origem:** a rota exige sessão (`requireAuthenticatedUser`) e a verificação de origem global continua valendo. A confirmação não exige sessão, por desenho, e usa o limitador de verificação (8 a cada 15 minutos por IP). As sessões continuam abertas após a troca, por decisão do plano.
- **XSS no HTML do e-mail:** `accountEmail` escapa título, introdução, link e rótulo do botão; o nome do usuário e o endereço mascarado entram pela introdução, então são escapados. O aviso ao e-mail atual nunca traz o endereço inteiro, o link de confirmação nem o token (teste unitário confere).
- **Import circular:** `auth.js` passou a importar `security-limits.js` e `mail.js`, que só importam `config` e `limit-store`. Não há ciclo.
- **Aviso ao e-mail atual e limpeza de tokens de cadastro e de recuperação na confirmação:** presentes e cobertos por teste.
- **Backup:** `server/backup.js` usa lista explícita de tabelas, e `email_change_tokens` fica de fora, como os outros tokens.
- Observação pequena: o limitador por IP da troca (`recoveryLimiter("email-change")`) tem balde próprio e não divide a contagem do `emailEntryLimiter` das outras rotas de e-mail. Um IP pode enviar até 5 pedidos de troca por 15 minutos além do que já enviava. Sem ação.

### 3. Aula aberta
Não há texto além da abertura e da primeira seção no caminho do visitante:

- API: `serializeLessons(false)` usa lista explícita de campos e `sections.slice(0, 1)`; devolve `{id, title, text, sections[1], locked:false, preview:true}`. Executei e confirmei as chaves devolvidas. O teste `learning.test.mjs` compara contra todo o conteúdo proibido da aula (seções 2 a 5, pontos principais e fonte) e passou.
- Pré-renderização: `scripts/prerender.mjs:66` usa `serializeLessons(false)`, então o HTML estático recebe o mesmo recorte.
- Bundle: procurei em `src/`, `public/`, `scripts/` e `tests/` os títulos das seções 2 a 5, o início do texto delas, os pontos principais e o endereço da fonte. Só existem em `server/learning-content.js`, que o frontend não importa.
- Tela: `Aprender.tsx` esconde "min de leitura" no recorte, mostra o bloco borrado só com barras `aria-hidden` (sem texto por baixo) e o convite com a conta. O membro continua com a aula completa.
- Pendente de confirmação pelo Vigia: abrir o HTML gerado de `/aprender` depois do build e procurar os trechos das seções 2 a 5.

### 4. `/suporte`
- Visitante: sem botão de contato, sem `mailto`, sem rota de conversas (`Transparencia.tsx`). O componente de informações de contato só monta para membro, então o visitante nem faz a chamada a `/api/support/information`. Os atalhos "Conta e segurança" e "Meu perfil" somem para visitante. Ressalva: item 4 (Metodologia) e item 5 (falta de teste).
- Membro: `Perguntar à equipe`, bloco de contato e `?topic=` continuam. `Conversas.tsx` usa o mesmo componente sem mudança de contrato.
- `helpTopics`: ids, títulos, descrições e assuntos sugeridos idênticos aos da base (comparei bloco a bloco).
- Busca: sem acento e sem hífen ("email" acha "e-mail", "preco teto" acha "preço-teto"); os testes unitários cobrem. `#duvida-alterar-email` abre e rola até a resposta (id existe).
- Acessibilidade: `details`/`summary`, contagem em `role="status"`, alvos de 44 px, `prefers-reduced-motion` respeitado. Ressalvas: itens 3 e 12.

### 5. Textos proibidos
Nas linhas adicionadas (fora dos testes, que contêm as listas de proibição): zero travessões, zero "tempo real", "com atraso", brapi, AGF ou snapshot. "YouTube" só aparece como palavra de busca oculta (item 14). Nenhuma linha de atribuição de IA.

### 6. Qualidade e regressão
- Rotas públicas: nenhuma rota nova. A troca de e-mail reaproveita `/verificar`, então `entry-server.tsx` e `vercel.json` não precisam mudar. `site-pages.mjs` só atualiza datas e a descrição de `/suporte`.
- Estados de carregamento, erro e sucesso presentes em Configurações (botão com "Enviando…", `role="alert"` para erro, `role="status"` para sucesso) e em `/verificar`.
- Sem imports mortos (eslint limpo). Duplicação aceitável: o `fetch` de `verify-email` ficou ao lado do novo `confirmEmailChange` por escolha de não mexer no fluxo de cadastro.
- Contagens do documento conferem: 27 respostas, 9 chips, 5 categorias, 7 principais.

## Resumo para o Orquestrador
Corrigir antes da PR: itens 1, 2, 3, 4 e 5 (poucos minutos cada). Item 6 vira passo do Chave: conferir a migração 010 no banco antes de promover o deploy. Os menores podem entrar agora ou ficar registrados.
