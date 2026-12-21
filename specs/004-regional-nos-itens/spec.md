# Spec 004 — Regional em cada item das listas

Status: aprovada.

## Por quê

O BFF da trilhaB quer conferir, em cada item recebido, que a regional é a do usuário (defesa em profundidade, decisão da Fernanda de 2026-12-20: BFF e trilhaA validam). Hoje os itens de `GET /excecoes` e `GET /pendencias` não trazem a regional, então essa conferência não pode agir. O cockpit também passa a poder exibir a regional.

## O quê

- Cada item de `GET /excecoes` e de `GET /pendencias` passa a trazer `cdRegional`, string, a regional do contrato do item.
- Nenhum outro campo, ordem, filtro, regra de acesso ou limite muda.

## Casos de uso

| Caso | Resultado |
|---|---|
| Gestor lista exceções | cada item traz a regional do seu contrato |
| Auditor Sul lista exceções | todos os itens têm `cdRegional: "Sul"` |
| Pendências | idem |

## Fora de escopo

Qualquer mudança de regra de negócio, de permissões ou de formato dos demais campos.
