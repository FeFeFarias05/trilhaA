# Spec 003 — Validação de JWT e isolamento por regional na API

Status: rascunho, aguardando aprovação.

## Por quê

Hoje a API não tem login, e o filtro `cdRegional` é escolhido por quem chama. A decisão da Fernanda (2026-12-20) é que o BFF e a trilhaA validam o mesmo JWT, para que o isolamento entre regionais valha mesmo se o BFF falhar ou se alguém alcançar a API direto. Esta spec cobre o lado da trilhaA; a emissão do token e o login são da trilhaB.

## Decisões

- O JWT é emitido pelo BFF da trilhaB e validado aqui com o mesmo `JWT_SECRET` (mínimo de 32 caracteres, obrigatório na subida).
- Claims do token: `sub`, `papel` (`AUDITOR` ou `GESTOR`) e `regional` (obrigatória para `AUDITOR`, ausente para `GESTOR`).
- `GET /health` continua público.
- Detalhes minhas (a Fernanda pode trocar): para `AUDITOR` o parâmetro `cdRegional` não é aceito (400) e a regional efetiva é sempre a do token; para `GESTOR` o `cdRegional` é um filtro opcional; `POST /auditoria/:cdContrato` só para `AUDITOR` e só em contrato da própria regional (contrato de outra regional responde 404, para não revelar que existe); `GESTOR` é somente leitura e recebe 403 no `POST`.

## O quê

- Guard de JWT global, com exceção para `/health`.
- Regra de regional num único ponto, usada por `GET /excecoes`, `GET /pendencias` e `POST /auditoria/:cdContrato`.
- Token ausente, adulterado, vencido ou com claims inválidos: 401. Papel sem permissão: 403.
- O seed, que roda dentro do container sem passar pela API, não é afetado.

## Casos de uso

| Caso | Entrada | Resultado |
|---|---|---|
| Sem token | `GET /excecoes` | 401 |
| Token vencido ou adulterado | qualquer rota protegida | 401 |
| Isolamento | auditor Sul lista exceções | só contratos da Sul |
| Burla | auditor Sul manda `cdRegional=Nordeste` | 400 |
| Gestor | lista exceções | todas as regionais, com filtro opcional |
| Auditar contrato de outra regional | auditor Sul chama `POST /auditoria/C-0XX` da Nordeste | 404 |
| Gestor tenta auditar | `POST /auditoria/:cd` | 403 |
| Saúde | `GET /health` sem token | 200 |

## Fora de escopo

Emitir token, login, usuários (tudo da trilhaB), renovação, revogação, CORS.
