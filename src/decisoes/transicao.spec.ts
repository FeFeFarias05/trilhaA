import { erroDeFormato, proximoStatus } from './transicao';

const longo = 'x'.repeat(501);
const ok = 'comentário suficiente';

describe('erroDeFormato', () => {
  it.each([
    [{ acao: 'APROVAR', statusEsperado: 'ABERTA' }, null],
    [{ acao: 'APROVAR', statusEsperado: 'ABERTA', comentario: 'ok' }, null],
    [{ acao: 'APROVAR', statusEsperado: 'ABERTA', comentario: longo }, /até 500/],
    [{ acao: 'APROVAR', statusEsperado: 'ABERTA', motivo: 'OUTRO' }, /só é aceito/],
    [{ acao: 'REJEITAR', statusEsperado: 'ABERTA', comentario: ok }, /obrigatório ao rejeitar/],
    [{ acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO' }, /de 10 a 500/],
    [{ acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: '         curto' }, /de 10 a 500/],
    [{ acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: ok }, null],
    [{ acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: 'curto' }, /de 10 a 500/],
    [{ acao: 'REABRIR', statusEsperado: 'APROVADA', motivo: 'OUTRO', comentario: ok }, /só é aceito/],
    [{ acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: ok }, null],
  ] as const)('%j', (pedido, esperado) => {
    const erro = erroDeFormato(pedido);
    if (esperado === null) expect(erro).toBeNull();
    else expect(erro).toMatch(esperado);
  });
});

describe('proximoStatus', () => {
  it.each([
    ['APROVAR', 'ABERTA', 'APROVADA'],
    ['REJEITAR', 'ABERTA', 'REJEITADA'],
    ['REABRIR', 'APROVADA', 'ABERTA'],
    ['REABRIR', 'REJEITADA', 'ABERTA'],
    ['APROVAR', 'APROVADA', null],
    ['APROVAR', 'REJEITADA', null],
    ['REJEITAR', 'REJEITADA', null],
    ['REJEITAR', 'APROVADA', null],
    ['REABRIR', 'ABERTA', null],
  ] as const)('%s em %s vai para %s', (acao, atual, esperado) => {
    expect(proximoStatus(acao, atual)).toBe(esperado);
  });
});
