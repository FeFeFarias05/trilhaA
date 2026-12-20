# Plano 004

Status: aprovado.

O mapeamento dos itens em `ExcecoesController` (e o `select`/`include` do serviço que alimenta `listar` e `listarPendencias`) passa a incluir `cdRegional` vindo do contrato. Testes de controller e de integração conferem o campo. README (pt-BR) atualizado com o novo campo. Sem migração.
