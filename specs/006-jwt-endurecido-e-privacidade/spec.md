# Spec 006 — Token endurecido (iss, aud, idade máxima) e privacidade da memória de cálculo

Status: aprovada.

## Por quê

Decisões da Fernanda (2026-12-20): implementar as duas coisas que estavam pendentes.

1. Hoje a API só confere assinatura e vencimento do token. Um token assinado com o mesmo segredo vale em qualquer serviço, e a API confia no vencimento que vier escrito nele.
2. A memória de cálculo mostra a conta de cada exceção ao auditor. A regra de que ela nunca carrega dado pessoal estava só na cabeça de quem escreve; deve ficar escrita e testada.

## O quê

### Token

- O BFF emite e a API exige: `iss` igual a `trilha-bff` e `aud` igual a `trilha-a-api`. Constantes do contrato entre os dois serviços, não configuráveis.
- A API recusa o token (401) se `iss` ou `aud` faltar ou for diferente, e se a idade do token (`iat` até agora) passar de 2 horas, mesmo que o `exp` escrito seja maior. `iat` passa a ser obrigatório.
- O token de teste (`npm run token:teste`) e os testes usam as mesmas claims.
- A trilhaB faz a parte do BFF em uma spec própria (emitir `iss`, `aud`, `iat`); até lá os dois lados são alterados juntos, e tokens antigos deixam de valer.

### Privacidade da memória de cálculo

- Regra: a memória de cálculo contém apenas números, datas, códigos e identificadores internos (por exemplo `cdContrato`, `nrDocMiro`, `cdItem`). Nunca contém CPF, CNPJ, nome de pessoa ou de fornecedor, e-mail ou telefone.
- A regra é escrita no `CLAUDE.md` da trilhaA (constituição) e vale para qualquer detector novo.
- Um teste percorre a memória de cálculo de todas as exceções e pendências geradas pelo seed e falha se algum texto tiver formato de CPF (11 dígitos, com ou sem pontuação), CNPJ (14 dígitos, com ou sem pontuação), e-mail ou telefone. Um segundo teste prova que o próprio verificador reconhece esses formatos.

## Casos de uso

| Caso | Resultado |
|---|---|
| Token válido com `iss`, `aud`, `iat` e `exp` corretos | passa |
| `iss` ou `aud` ausente ou errado | 401 |
| `iat` ausente | 401 |
| `iat` há mais de 2 horas, com `exp` ainda no futuro | 401 |
| Memória de cálculo do seed com padrão de CPF/CNPJ/e-mail/telefone | o teste falha |

## Fora de escopo

Rotação de segredo, chaves assimétricas, lista de revogação.
