# Plano do Orquestrador: suporte, troca de e-mail e aula aberta limitada (02/12/2026)

Worktree: `<worktrees locais>\suporte-email-2026-12-02` (branch `vitorrampazzi/suporte-email-2026-12-02`, criada de `origin/main` 169b93e). Projeto Node em `evorix-finance/`. O checkout principal tem trabalho do dono não commitado: ninguém mexe nele.

## Pedido do dono

1. Reler e aprimorar a página `/suporte` (Dúvidas e suporte) com as informações atuais da Escola e as boas práticas de central de ajuda; tirar linhas decorativas e travessões desnecessários; código limpo.
2. Troca de e-mail funcionando dentro de Configurações, com confirmação enviada ao novo endereço.
3. Visitante sem conta não fala com a equipe: na `/suporte` ele vê só o FAQ e a busca por palavras-chave.
4. Na Escola (`/aprender`), o visitante vê só um trecho da aula aberta, com o resto borrado como no ranking; com conta, vê tudo.

## Diagnóstico (código na main 169b93e)

- `/suporte` = `Suporte` em `src/pages/Transparencia.tsx`; FAQ em `src/lib/supportHelp.ts`; componente `src/components/support/SupportHelpCenter.tsx` (também usado em `src/pages/Conversas.tsx`, logado).
- FAQ desatualizado: fala de "potencial de valorização", "pesquisa de demonstração", "cenários e cadernos", placeholder "preço-alvo"; não cobre ordem do ranking por margem, preço-teto, margem, cotação defasada, aulas só com vídeo, conclusão por exercício.
- Visitante hoje vê "Entrar e falar com a equipe", "Perguntar à equipe", "Falar com a equipe" e o e-mail público (`mailto`). A API `/api/support` já exige conta (só `/information` é pública).
- Linhas decorativas na página: blocos com `border-l-2` (contato e aside) e `border-y`/`divide-y` em volta da lista.
- `helpTopics` (ids e títulos) é usado por Conversas para prefixar o assunto (`[Título] assunto`) e por `supportSubject` em `src/lib/support.ts` para ler conversas antigas; `Conversas.tsx:167` testa `topicId === "tecnico"`. **Os ids e títulos de `helpTopics` não podem mudar.** Por isso o FAQ ganha categorias próprias.
- Troca de e-mail hoje: "Para alterar o e-mail, fale com a equipe" (`Configuracoes.tsx:292-301`). Não há tabela para guardar o e-mail novo pendente: precisa da migração 010 (aditiva). As permissões do usuário da função são por schema (`GRANT SELECT, INSERT, UPDATE, DELETE ON db.*`), então a tabela nova não pede GRANT.
- Aula aberta: `serializeLessons(false)` em `server/learning-content.js` devolve ao visitante o texto inteiro, todas as seções, pontos-chave e fontes da aula `acoes`. A pré-renderização (`scripts/prerender.mjs`) usa a mesma função, então limitar no servidor limita também o HTML público.

## Decisões técnicas

1. **Troca de e-mail com token de uso único no banco**, no mesmo padrão da confirmação de cadastro e da recuperação de senha (hash SHA-256, 30 minutos, transação com `FOR UPDATE`). Pede a senha atual para impedir que uma sessão roubada troque o e-mail.
2. **Resposta que não revela conta existente**: o pedido devolve sempre a mesma mensagem; se o endereço já tiver conta, nada é enviado a ele. Na confirmação, a unicidade é conferida de novo (409).
3. **Aviso ao e-mail atual** no momento do pedido (sem link de troca), para o dono da conta reagir se não foi ele.
4. **Confirmação sem exigir sessão**: o link pode ser aberto em outro aparelho; o token prova o acesso à caixa nova. Reaproveita a página `/verificar` com `?tipo=troca-email#<token>`, sem rota nova (evita mexer em App, entry-server, site-pages e vercel.json).
5. **Sessões continuam abertas** após a troca de e-mail (diferente da troca de senha). Tokens pendentes de recuperação de senha e de confirmação do usuário são invalidados na troca.
6. **FAQ com categorias próprias** (`faqCategories`) ligadas a um tópico de contato (`contactTopic`), sem tocar em `helpTopics`.
7. **Visitante na /suporte**: sem botões de contato, sem `mailto`, sem bloco "Como falar"; só busca, palavras-chave, categorias, FAQ, atalhos de autoatendimento e uma frase dizendo que o atendimento é exclusivo para quem tem conta (com "Criar conta grátis" e "Entrar", textos que o site já usa em `AccountGate`).
8. **Aula aberta limitada no servidor**: o visitante recebe só o texto de abertura e a primeira seção; o resto é um bloco borrado com barras de enfeite (nenhum texto real por baixo, como `LockedRows` em `ResearchSample.tsx`) e o convite para criar conta. Glossário continua aberto (página pública indexada).
9. **Sem FAQPage JSON-LD** nesta entrega: o FAQ está em TypeScript e a pré-renderização monta o JSON-LD em `.mjs`; o ganho no Google hoje é pequeno. Fica registrado como melhoria opcional.

## Contrato da API (Tijolo implementa, Pincel consome)

`POST /api/auth/email/change` (exige sessão; a verificação de origem global continua)
- Corpo estrito: `{ "newEmail": string, "currentPassword": string }`. E-mail normalizado igual ao do cadastro.
- 202 `{ "message": "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link.", "verificationUrl"?: string }` (`verificationUrl` só em desenvolvimento, como no cadastro).
- 400 `{ "error": "Informe um e-mail válido." }` | 400 `{ "error": "Esse já é o e-mail da sua conta." }` | 401 `{ "error": "Senha atual incorreta." }` | 429 limite | 503 `{ "error": <mensagem de registrationAvailability> }` quando o envio de e-mail não está configurado.
- Efeitos: invalida pedidos pendentes anteriores do usuário; grava token novo (30 min) com `new_email`; envia ao novo endereço "Confirme seu novo e-mail" com link `${appBaseUrl}/verificar?tipo=troca-email#<token>`; envia ao e-mail atual o aviso "Pedido de troca de e-mail" com o novo endereço mascarado (ex.: `jo***@gmail.com`) e link para `/app/config` ("Revisar minha conta"), sem a frase "O link vale por 30 minutos". Se o novo endereço já tiver conta: mesma resposta 202, nada enviado ao novo endereço, aviso ao atual enviado normalmente.
- Limites: por IP e por conta, no padrão do `changeLimiter` (5 a cada 15 minutos).

`POST /api/auth/email/confirm` (não exige sessão)
- Corpo estrito: `{ "token": string }`.
- 200 `{ "message": "E-mail alterado. Use o novo endereço para entrar." }`.
- 400 `{ "error": "O link expirou ou já foi usado. Peça a troca de novo em Configurações." }`.
- 409 `{ "error": "Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço." }`.
- Efeitos, numa transação: trava token e usuário; `UPDATE users SET email = new_email, email_verified_at = UTC_TIMESTAMP(3)`; marca o token consumido; invalida os outros pedidos de troca, os tokens de confirmação e os de recuperação de senha pendentes do usuário. Limite igual ao de `verify-email`.

`GET /api/learning` sem sessão (contrato novo da aula aberta)
- Aula `acoes`: `{ id, title, text, sections: [primeira seção], locked: false, preview: true }`. Sem `takeaways`, `sources`, `question`, `choices`, `answer`, `explanation`, `videoEmbedUrl`.
- Demais aulas: `{ id, title, locked: true }` (igual a hoje). Com sessão: igual a hoje.

## Migração 010 (aditiva)

`server/migrations/010_email_change.sql`: tabela `email_change_tokens` (`id CHAR(36) PK`, `user_id CHAR(36)` com FK `ON DELETE CASCADE`, `new_email VARCHAR(254)`, `token_hash CHAR(64) ascii_bin UNIQUE`, `expires_at`, `consumed_at NULL`, `created_at`, índices em `user_id` e `expires_at`), no estilo de `001_identity.sql`. **Produção só depois de autorização do dono naquele momento**, e antes do deploy do código.

## Critérios de aceite (observáveis)

Suporte
- Visitante em `/suporte`: nenhum botão ou link que abra conversa ("Falar com a equipe", "Perguntar à equipe", "Entrar e falar com a equipe", "Acompanhar atendimento") e nenhum `mailto:`. Aparecem: busca, palavras-chave clicáveis, categorias, FAQ, atalhos públicos e a frase de atendimento exclusivo para quem tem conta.
- Logado em `/suporte` e em `/app/conversas`: "Perguntar à equipe" em cada resposta e o bloco de contato continuam funcionando; `?topic=` leva ao tópico certo.
- Clicar numa palavra-chave preenche a busca e filtra; busca sem acento acha resposta com acento ("margem seguranca", "email" e "e-mail").
- `/suporte#duvida-alterar-email` abre e rola até a resposta.
- Nenhum "—" em texto corrido, nenhuma linha decorativa entre seções (`border-l-2`, `border-y` em volta de seção); respostas como cartões com borda.
- Nenhum texto com "tempo real", "com atraso", brapi, AGF ou snapshot.
- 320, 768 e 1280 px sem rolagem horizontal; claro e escuro legíveis.

Troca de e-mail
- Em Configurações, "Alterar e-mail" abre formulário (novo e-mail + senha atual), com carregando, erro em `aria-live` e mensagem de sucesso; senha errada mostra "Senha atual incorreta.".
- O link enviado abre `/verificar?tipo=troca-email#<token>`, confirma, mostra "E-mail alterado. Use o novo endereço para entrar." e, se houver sessão no navegador, o e-mail novo aparece em Configurações e no Perfil sem recarregar manualmente.
- Link usado de novo ou vencido: mensagem de link expirado. Login passa a funcionar com o e-mail novo e deixa de funcionar com o antigo.
- Testes de integração cobrem: pedido feliz, senha errada, mesmo e-mail, e-mail de outra conta (202 sem envio), confirmação feliz, token reusado, token vencido, conflito 409.

Aula aberta
- Visitante em `/aprender` (HTML pré-renderizado e navegação): vê o título, o texto de abertura e a primeira seção da aula `acoes`; abaixo, bloco borrado com barras (sem texto real no DOM) e convite "Criar conta grátis" / "Já tenho uma conta". Nenhuma outra seção, ponto-chave ou fonte da aula no HTML nem no JSON de `/api/learning`.
- Logado: aula completa, vídeo, exercício e progresso como hoje.

Gates: `npm run lint`, `npm test`, `npm run build` verdes; testes de integração e de navegador do tema verdes (local com MySQL descartável na porta 3307 ou na CI da PR).

## Divisão de trabalho

- **Tijolo (backend):** migração 010; rotas de troca de e-mail em `server/auth.js`; e-mails em `server/mail.js` (parâmetro para omitir a frase de validade no aviso); limpeza de tokens vencidos (`server/auth-cleanup*.js`); exportação de dados incluindo pedidos de troca; `serializeLessons` limitado; testes (`tests/learning.test.mjs`, `tests/integration.test.mjs`, outros que quebrarem); doc curta do fluxo em `docs/`.
- **Pincel (frontend), em ordem:** (A) `/suporte`: `Transparencia.tsx` (só `Suporte`), `SupportHelpCenter.tsx`, `supportHelp.ts` com o conteúdo abaixo, `site-pages.mjs` (descrição e `updated` de `/suporte` e `updated` de `/aprender`); (B) troca de e-mail: `Configuracoes.tsx`, `VerifyEmailPage.tsx`, função de API no padrão de `src/lib/api.ts`; (C) aula aberta: `Aprender.tsx` e `aprender.css`. Atualiza os testes de navegador e de SEO que citarem textos removidos.
- Arquivos não se cruzam entre Tijolo e Pincel: podem rodar em paralelo, cada um reservando os caminhos com `node scripts/harness.mjs claim`.
- Depois: **Lupa** revisa o diff inteiro; **Vigia** roda gates e confere os critérios; **Chave** só publica com autorização do dono, e a migração 010 vai à produção antes do deploy.

## Conteúdo do FAQ (fonte: nota Contexto Escola e código; transcrever sem mudar o sentido)

Regras do texto: frase de abertura responde a pergunta; sem "—" em texto corrido; sem "tempo real", "com atraso", brapi, AGF, snapshot, YouTube; "conta grátis/gratuita" segue o texto atual do site.

### Categorias do FAQ (`faqCategories`)

| id | título | descrição | contactTopic |
|---|---|---|---|
| comecar | Primeiros passos | O que é a Escola e o que a conta libera. | pesquisa |
| pesquisa | Ranking e pesquisas | Ordem, preço-teto, margem e cotação. | pesquisa |
| aulas | Aulas e glossário | Vídeos, exercícios, progresso e termos. | dividendos |
| conta | Conta e segurança | Cadastro, senha, e-mail e seus dados. | conta |
| atendimento | Atendimento e problemas | Atendimento, erros e sugestões. | tecnico |

### Palavras-chave sugeridas (chips abaixo da busca)

margem de segurança · preço-teto · cotação · aulas · vídeo · senha · e-mail · excluir conta · atendimento

(Os chips são botões; o ponto médio acima é só separador deste documento.)

### Perguntas principais (aparecem antes de "Ver todas")

sem-conta, ordem-ranking, margem, preco-teto, como-funcionam, esqueci-senha, falar-equipe.

### Respostas

Formato: `id` (categoria). Pergunta. Parágrafos. Link (rótulo → destino). Palavras-chave extras para a busca.

**o-que-e** (comecar). O que é a Escola do Dividendo?
1. É uma plataforma de educação sobre ações e dividendos, apoiada nas pesquisas de um profissional de mercado. Aqui você estuda, consulta o ranking e lê a pesquisa de cada empresa.
2. A Escola não executa ordens, não movimenta dinheiro e não faz recomendação individual de investimento. Para comprar ações, você usa a sua corretora.
Link: Conhecer a metodologia → /metodologia. Palavras: sobre, plataforma, corretora, ordens.

**recomendacao** (comecar). A Escola diz quais ações eu devo comprar?
1. Não. O conteúdo é educativo e não é recomendação individual de investimento. O ranking e as pesquisas mostram a análise da equipe para você estudar e tirar as suas conclusões. A equipe também não indica compra ou venda nas conversas.
2. Dividendos e resultados futuros não são garantidos. Empresas podem mudar a política de distribuição e passar por períodos ruins. Considere sempre os riscos e o preço pago.
Palavras: recomendação, comprar, vender, indicação, garantia.

**sem-conta** (comecar). O que posso ver sem conta e o que a conta libera?
1. Sem conta, você vê a página inicial, o ranking resumido com as três empresas de maior margem de segurança e a página de cada uma delas, o glossário e um trecho da aula aberta.
2. Com a conta, você acessa o ranking completo, a pesquisa de cada empresa com a cotação de mercado, todas as aulas com vídeo e exercício, o seu progresso e o atendimento com a equipe.
Link: Criar conta grátis → /cadastro (quem já está logado não vê esse link). Palavras: conta, cadastro, acesso, liberar, visitante, grátis.

**ordem-ranking** (pesquisa). Como o ranking é ordenado?
1. Pela margem de segurança exibida, da maior para a menor. Empresas sem margem disponível ficam no fim da lista, e a posição mostrada é a dessa ordem.
2. Como a margem acompanha a cotação de mercado, a ordem pode mudar ao longo do dia. No ranking completo, você também pode ordenar pelo nome da empresa.
Link: Abrir o ranking → /app/ranking. Palavras: ordem, posição, classificação, ordenar.

**preco-teto** (pesquisa). O que é o preço-teto?
1. É o valor calculado na última análise publicada pela equipe para cada empresa. Ele não muda com a cotação do dia.
2. O preço-teto só muda quando a equipe publica uma nova análise, em geral perto da divulgação dos resultados trimestrais. A aula sobre preço-teto mostra como o cálculo é feito.
Link: Entender preço-teto e margem → /app/aprender#preco-teto. Palavras: teto, preço teto, valor justo, análise.

**margem** (pesquisa). Como a margem de segurança é calculada?
1. Margem de segurança = (preço-teto − cotação de mercado) ÷ preço-teto. O resultado aparece em porcentagem, com duas casas decimais.
2. Quando a cotação passa do preço-teto, a margem fica negativa. Margem alta não é garantia de ganho: é uma referência para estudar a empresa junto com os riscos descritos na pesquisa.
Palavras: margem, segurança, desconto, cálculo, negativa, fórmula.
(O "−" da fórmula é sinal de menos, não travessão.)

**margem-muda** (pesquisa). Por que a margem muda se o preço-teto continua igual?
1. Porque a margem compara o preço-teto, que fica fixo até a próxima análise, com a cotação de mercado, que varia durante o pregão. Se a ação cai, a margem sobe; se a ação sobe, a margem cai.
2. A pesquisa é o centro da análise. A cotação serve só como referência de preço e não é previsão nem recomendação.
Palavras: cotação, preço, variação, mudou, pregão, bolsa.

**defasada** (pesquisa). O que quer dizer cotação "defasada" ou valor "da pesquisa"?
1. Quando não há uma cotação de mercado válida, o site mostra o último valor conhecido com a marca "defasada". Se não houver nenhum, mostra o preço e a margem da própria pesquisa, com a marca "da pesquisa".
2. O site nunca mostra zero no lugar de um preço que não existe.
Palavras: defasada, da pesquisa, sem cotação, desatualizada.

**indicadores** (pesquisa). O dividend yield e o P/L mudam com a cotação?
1. Não. Dividend yield, P/L, dividendo projetado e os demais indicadores são os da pesquisa, na data em que ela foi feita. Só a margem de segurança acompanha a cotação de mercado.
2. Um dividend yield alto não indica sozinho uma empresa melhor: um preço menor eleva o indicador sem que a empresa pague mais. Compare também lucro, geração de caixa, endividamento e a recorrência dos pagamentos.
Link: Consultar o glossário → /glossario. Palavras: dividend yield, dy, p/l, indicadores, dividendo projetado.

**nao-informado** (pesquisa). Por que um dado aparece como não informado ou indisponível?
1. Porque ele não faz parte da pesquisa ou não está disponível. Um campo vazio nunca quer dizer zero.
2. Payout e lucro líquido anual, por exemplo, só aparecem quando a equipe inclui esses dados na pesquisa. Se suspeitar de um erro, quem tem conta pode avisar a equipe com o código da ação e a página.
Palavras: sem dados, vazio, não informado, indisponível, payout, lucro.

**proventos** (pesquisa). O que mostra o gráfico de proventos?
1. Os proventos por ano, separados por tipo: Dividendo, JCP e Outros (como rendimentos e restituição de capital). Pagamentos anunciados e ainda não feitos aparecem hachurados.
2. Os valores são agrupados pela data de pagamento.
Palavras: proventos, jcp, dividendos, gráfico, agendados.

**como-funcionam** (aulas). Como funcionam as aulas?
1. Cada aula tem um vídeo, um texto de apoio, os pontos principais e um exercício. As aulas seguem a ordem do curso, dos primeiros passos na bolsa até o preço-teto.
2. Algumas falas dos vídeos citam aulas que ainda vão entrar no site.
Link: Ir para as aulas → /app/aprender. Palavras: aula, curso, vídeo, exercício, escola, estudar.

**concluir-aula** (aulas). Como uma aula conta como concluída?
1. Quando você responde corretamente o exercício da aula. O tempo de vídeo assistido não conta.
2. O progresso fica salvo na sua conta, e você retoma de onde parou em qualquer aparelho.
Palavras: progresso, concluída, exercício, resposta.

**aula-sem-conta** (aulas). Posso estudar sem criar conta?
1. Pode começar. A aula aberta, Ações: vantagens e riscos, mostra um trecho do conteúdo para quem não tem conta. Os vídeos, os exercícios e as outras aulas ficam disponíveis com a conta.
2. O glossário é aberto a todos.
Link: Ver a aula aberta → /app/aprender (vira /aprender para visitante). Palavras: sem conta, grátis, aula aberta, visitante, trecho.

**video-nao-abre** (aulas). O vídeo da aula não abre. O que faço?
1. Os vídeos aparecem para quem entrou na conta e carregam quando você clica no player. Confira se você está conectado e se o navegador ou alguma extensão não bloqueia vídeos incorporados.
2. Se continuar, abra uma conversa com a equipe informando o título da aula, o navegador e o que aparece na tela.
Palavras: vídeo, player, não abre, não carrega, youtube.

**glossario** (aulas). Onde encontro o significado de um termo?
1. No glossário, aberto a todos, com os termos usados no ranking e nas aulas explicados em linguagem simples.
Link: Abrir o glossário → /glossario. Palavras: glossário, termo, significado, dicionário.

**criar-conta** (conta). Como crio minha conta?
1. Faça o cadastro com nome, e-mail e senha. Enviamos um link de confirmação para o seu e-mail, e a conta passa a funcionar depois que você clica nele.
2. O link vale por 30 minutos. Se ele vencer, peça um novo link de confirmação.
Link: Criar conta grátis → /cadastro (quem já está logado não vê esse link). Palavras: cadastro, criar conta, registrar, confirmar.

**email-nao-chegou** (conta). O e-mail de confirmação não chegou. O que faço?
1. Confira a caixa de spam, a de promoções e as outras pastas. Veja também se o endereço foi digitado corretamente.
2. Depois, peça um novo link. Por segurança, nunca envie a sua senha nem o link de confirmação para ninguém, nem para a equipe.
Palavras: não chegou, spam, confirmação, reenviar, link.

**esqueci-senha** (conta). Esqueci minha senha. Como recupero o acesso?
1. Use "Esqueci minha senha" na tela de entrada e informe o seu e-mail. Você recebe um link de uso único para criar uma nova senha.
2. O link vale por 30 minutos.
Link: Recuperar acesso → /recuperar-senha. Palavras: senha, esqueci, recuperar, acesso, redefinir.

**alterar-email** (conta). Como altero o e-mail da minha conta?
1. Em Configurações, clique em "Alterar e-mail" e informe o novo endereço e a sua senha atual. Enviamos um link de confirmação para o novo e-mail.
2. A troca só acontece quando você clica no link, que vale por 30 minutos. Até lá, o e-mail atual continua valendo para entrar, e ele também recebe um aviso sobre o pedido.
Link: Abrir Configurações → /app/config. Palavras: e-mail, email, trocar, alterar, mudar.

**trocar-senha** (conta). Como troco a senha ou saio de todos os aparelhos?
1. Em Configurações, na parte de segurança. A troca de senha pede a senha atual e encerra todas as sessões; depois, você entra de novo.
2. Você também pode encerrar todas as sessões sem trocar a senha. Use uma senha só sua para a Escola do Dividendo e não a compartilhe em conversas.
Link: Abrir Configurações → /app/config. Palavras: senha, sessões, sair, aparelhos, segurança.

**dados-conta** (conta). Posso baixar meus dados ou excluir minha conta?
1. Sim. Em Configurações, você baixa os seus dados em um arquivo JSON e pode pedir a exclusão da conta, que exige a sua senha.
2. A exclusão é permanente. Antes, baixe uma cópia do que quiser guardar e leia a política de privacidade.
Link: Gerenciar meus dados → /app/config. Palavras: excluir, apagar, dados, lgpd, privacidade, baixar, exportar.

**seguranca-conta** (conta). Como a Escola protege a minha conta?
1. A sua senha não fica guardada em texto: ela é protegida de um jeito que não permite lê-la de volta, nem pela equipe. As ações da conta são conferidas no servidor.
2. A Escola do Dividendo nunca pede por e-mail a senha da corretora nem dados bancários.
Link: Política de privacidade → /privacidade. Palavras: segurança, proteção, golpe, phishing, senha.

**falar-equipe** (atendimento). Como falo com a equipe?
1. Pelas Conversas, dentro da sua conta. Cada assunto vira um atendimento privado, e as respostas ficam registradas para você consultar depois.
2. O atendimento com a equipe é exclusivo para quem tem conta. Sem conta, você encontra aqui as respostas para as dúvidas mais comuns.
Link: logado → Abrir minhas conversas → /app/conversas; visitante → Criar conta grátis → /cadastro. Palavras: contato, falar, equipe, atendimento, suporte, conversa, whatsapp, telefone.

**prazo-resposta** (atendimento). Em quanto tempo a equipe responde?
1. Você pode enviar a sua pergunta a qualquer hora. As respostas seguem a disponibilidade da equipe e aparecem na mesma conversa.
2. Para completar uma dúvida, responda na conversa já aberta em vez de abrir outra.
Palavras: prazo, tempo, resposta, demora, horário.

**erro-pagina** (atendimento). Uma página deu erro. O que faço?
1. Atualize a página uma vez e confira a conexão. Se o erro continuar, anote o nome da página, o aparelho, o navegador, os passos até o erro e a mensagem que apareceu.
2. Quem tem conta pode enviar esses detalhes à equipe pelas Conversas. Não envie senhas, links de confirmação, dados bancários ou dados da corretora.
Palavras: erro, bug, não carregou, travou, problema.

**sugestao** (atendimento; contactTopic sugestao). Posso sugerir uma aula, uma empresa ou uma melhoria?
1. Pode, pelas Conversas. Diga o tema ou o código da empresa e o que você gostaria de entender; para melhorias, conte em qual página estava e o que dificultou.
2. As sugestões ajudam a planejar o conteúdo, mas não garantem que a empresa ou a aula entre nas próximas publicações.
Palavras: sugestão, ideia, sugerir, empresa, melhoria.

## Textos da página /suporte

- Topo: rótulo "Central de ajuda"; título "Dúvidas e suporte"; texto "Respostas sobre o ranking, a margem de segurança, as aulas e a sua conta." Logado: botão "Abrir minhas conversas". Visitante: sem botões no topo.
- Frase do visitante (fim da página): "O atendimento com a equipe é exclusivo para quem tem conta." Botões: "Criar conta grátis" (→ /cadastro) e "Entrar" (→ /entrar).
- Busca: rótulo "Buscar uma dúvida"; placeholder "Ex.: senha, margem de segurança, e-mail".
- Resultado vazio, visitante: "Não encontramos essa dúvida. Tente uma palavra mais curta ou escolha uma categoria." Logado: o mesmo, mais "ou fale com a equipe" e o botão.
- `site-pages.mjs` `/suporte`: `updated: "2026-12-02"`; descrição "Respostas sobre o ranking, a margem de segurança, as aulas, a conta e o atendimento da Escola do Dividendo."

## Ajustes depois das perguntas da Pauta (02/12)

1. 503 de `/email/change` só quando não há envio de e-mail, com `{ "error": "A troca de e-mail está indisponível no momento. Tente novamente mais tarde." }` (não usa a mensagem de `registrationAvailability`, que fala de cadastro).
2. A rota entra na cadeia de orçamento de e-mail de `server/app.js` (cooldown e limite por destinatário, orçamento de rajada e diário), lendo `newEmail`.
3. Limitadores: um por IP antes da sessão e outro por conta depois, 5 a cada 15 minutos cada. `email_change_tokens` fica fora do backup, como os outros tokens.
4. `src/pages/Metodologia.tsx`: o `mailto` "Falar com a equipe" só aparece para quem tem conta. `/privacidade` não muda (canal da LGPD).
5. Sem MySQL nem Docker nesta máquina: integração e navegador com banco rodam na CI da PR.
6. Dono autorizou em 02/12 publicar em produção ao terminar, incluindo aplicar a migração 010 antes do deploy.

## Ajustes depois da revisão (Lupa e Vigia, 02/12)

- FAQ: `esqueci-senha` cita "Esqueci minha senha" (texto real da tela); `seguranca-conta` sem a palavra criptografia; `erro-pagina` não manda o visitante à equipe.
- Sem `page-intro` (linha lateral) na central de ajuda; categorias com `role="group"`.
- `/metodologia`: a linha "Contato público" só aparece para quem tem conta.
- `AccountGate` ganha rótulo opcional; o convite da aula limitada usa "Continuar a aula com conta gratuita" (corrige landmark-unique novo em /aprender).
- Testes de navegador e de dist cobrindo visitante sem contato e membro com contato.
- Backend: os dois e-mails da troca saem em paralelo (reduz a diferença de tempo entre endereço livre e com conta).
- Mantido: "em geral perto dos resultados trimestrais" (fonte: nota Contexto Escola, seção 3, regra 2).

## Estado

- [ ] Briefs (Pauta) · [ ] Tijolo · [ ] Pincel A/B/C · [ ] Lupa · [ ] Vigia · [ ] Autorização do dono (migração 010 + publicação) · [ ] Chave
