# Plano 002 — Detectores por categoria

Status: rascunho, aguardando aprovação.

## Abordagem

- `src/excecoes/detector.ts`: duas interfaces.
  - `DetectorMovimento { detectar(ctx: ContextoMovimento): ExcecaoDetectada | null }`, rodado uma vez por movimento.
  - `DetectorContrato { detectar(ctx: ContextoContrato): ExcecaoDetectada[] }`, rodado uma vez por contrato (saldo e estorno).
- `ContextoMovimento` passa a carregar também `janela` e `corte` (hoje passados à parte aos detectores de vigência). `ContextoContrato` carrega `tetoTotal`, `movimentos` e `lancamentos`.
- Os 8 detectores atuais viram instâncias dessas interfaces, sem mudar a lógica nem os testes de cada um.
- `src/excecoes/registro-detectores.ts`: classe `RegistroDetectores` (provider do Nest) com os comuns fixos e `registrar(cdCategoria, detector)`; `detectoresDe(cdCategoria)` devolve comuns mais extras.
- `AuditoriaService` recebe o registro por injeção e roda `detectoresDe(contrato.cdCategoria)` no lugar da lista escrita à mão.
- A execução dos detectores sobre movimentos fica numa função pura, `executarDetectores`, para ser testada sem banco.

## Riscos

- Refatoração do núcleo já revisado: a suíte de integração da 001 (47 testes) e o aceite do seed precisam continuar iguais, sem alterar nenhuma asserção.
- Extras só podem usar códigos de exceção existentes; um código novo exige migração (fora de escopo).
