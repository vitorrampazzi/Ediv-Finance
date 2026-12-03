# Troca de e-mail

A pessoa troca o e-mail da conta dentro de Configurações, sem falar com a equipe. A troca só acontece depois que ela abre um link enviado ao novo endereço.

## Fluxo

1. Em Configurações, a pessoa logada informa o novo e-mail e a senha atual (`POST /api/auth/email/change`).
2. A resposta é a mesma para qualquer endereço: "Se o novo endereço estiver disponível, ele recebe um link de confirmação em instantes. A troca só acontece depois do clique no link."
3. Se o endereço estiver livre, o novo endereço recebe o link, válido por 30 minutos. O e-mail atual recebe um aviso com o novo endereço mascarado (por exemplo, `jo***@gmail.com`) e um botão para revisar a conta.
4. Ao abrir o link, a conta passa a usar o novo endereço (`POST /api/auth/email/confirm`). As sessões continuam abertas. Os tokens de confirmação e de recuperação de senha pendentes são apagados.

Se o novo endereço já tiver conta, nada é enviado a ele. O aviso ao e-mail atual sai normalmente, e a resposta do passo 2 não muda.

## Tabela `email_change_tokens`

Criada pela migração `server/migrations/010_email_change.sql`.

| Coluna | Conteúdo |
|---|---|
| `id` | Identificador do pedido |
| `user_id` | Conta que pediu a troca (apagado junto com a conta) |
| `new_email` | Novo endereço, normalizado |
| `token_hash` | SHA-256 do token. O token em claro nunca vai ao banco |
| `expires_at` | Validade de 30 minutos |
| `consumed_at` | Preenchido quando o link é usado |
| `created_at` | Data do pedido |

A limpeza apaga os pedidos vencidos ou já usados, junto com as outras tabelas de token. A exportação de dados (`GET /api/auth/export`) inclui `emailChangeRequests` com o novo endereço e as datas, sem o hash.

## Limites

- Pedido: 5 a cada 15 minutos por IP, mais 5 a cada 15 minutos por conta, e 1 por minuto para cada novo endereço.
- Orçamento de e-mail do projeto, o mesmo usado no cadastro e na recuperação de senha.
- Confirmação: 8 a cada 15 minutos por IP.

## Respostas

| Situação | Status |
|---|---|
| Sem sessão | 401 |
| Senha atual incorreta | 401 `Senha atual incorreta.` |
| E-mail inválido | 400 `Informe um e-mail válido.` |
| Mesmo endereço da conta | 400 `Esse já é o e-mail da sua conta.` |
| Pedido aceito (ou endereço já usado por outra conta) | 202 |
| Link vencido, usado ou inválido | 400 `O link expirou ou já foi usado. Peça a troca de novo em Configurações.` |
| Endereço passou a ser de outra conta antes da confirmação | 409 `Esse e-mail passou a ser usado por outra conta. Peça a troca com outro endereço.` |
| Envio de e-mail não configurado | 503 |

No 409 o link não é consumido: a pessoa pode pedir a troca de novo com outro endereço.

## Aviso ao e-mail atual

O aviso mostra o novo endereço só mascarado. Não traz o endereço inteiro, o link de confirmação nem o token. Também não repete a frase de validade do link, que só aparece no e-mail enviado ao novo endereço.

## Limitações conhecidas

- O tempo de resposta do pedido pode mostrar se o endereço já tem conta. A resposta em si é igual, mas esse tempo ainda não foi igualado. Pendência já registrada.

## Produção

A migração `010_email_change.sql` cria uma tabela nova e não altera tabelas existentes. Ela só deve ir a produção com autorização do dono e antes do deploy do código que usa a tabela. Nenhum comando de migração deve rodar contra o banco real sem essa autorização.
