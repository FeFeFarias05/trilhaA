# Spec 002 — Detectores por categoria (Strategy)

Status: rascunho, aguardando aprovação.

## Por quê

O desafio pede um motor de regras extensível por categoria, sem reescrever o núcleo. Hoje as regras de cálculo (desconto de SLA, arredondamento, prazo residual) já são configuráveis por categoria, mas a lista dos 8 detectores é fixa e escrita à mão em `auditar`. Uma categoria que precise de uma exceção própria exigiria editar o núcleo.

## O quê

- Todo detector segue uma interface única (Strategy).
- Há uma lista de detectores comuns a todas as categorias: os 8 atuais, com o mesmo comportamento.
- Cada categoria pode registrar detectores extras num registro dentro do código.
- `auditar` roda os comuns e depois os extras da categoria do contrato, sem saber quais são.
- Categoria sem extras roda só os comuns.

## Decisões

- 2026-12-20 — Padrão: Strategy por categoria. Arquitetura hexagonal completa fica fora; a porta do Gemini (`mock` e `real`) nasce na spec de IA.
- 2026-12-20 — Demonstração: só um detector fictício, existente apenas em teste automatizado. Nenhuma regra de negócio nova, nenhuma exceção nova no seed ou na API.
- Extras registrados em código, não no banco: o registro é decisão de desenvolvimento, não configuração de operação.

## Fora de escopo

- Novos códigos de exceção (E9 em diante) e novos contratos no seed. Um detector real de categoria exigiria incluir o código no enum e numa migração; isso fica para quando houver uma regra de negócio decidida.
- Mudar qualquer regra de cálculo, gravidade ou resultado da spec 001.

## Casos de uso

| Caso | Entrada | Resultado |
|---|---|---|
| Categoria sem extras | contrato LIMP | só os 8 comuns rodam; resultado idêntico ao atual |
| Categoria com extra | contrato de categoria com detector extra registrado | os 8 comuns e o extra rodam; a exceção do extra aparece |
| Isolamento | categoria sem extra, com outra categoria tendo extra | o extra não roda |
| Seed da 001 | 12 contratos | as mesmas 12 exceções e a mesma 1 pendência |
