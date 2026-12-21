import { formatError, nextStatus } from './transition';

const longComment = 'x'.repeat(501);
const ok = 'comentário suficiente';

describe('formatError', () => {
  it.each([
    [{ action: 'APPROVE', expectedStatus: 'OPEN' }, null],
    [{ action: 'APPROVE', expectedStatus: 'OPEN', comment: 'ok' }, null],
    [{ action: 'APPROVE', expectedStatus: 'OPEN', comment: longComment }, /até 500/],
    [{ action: 'APPROVE', expectedStatus: 'OPEN', reason: 'OTHER' }, /só é aceito/],
    [{ action: 'REJECT', expectedStatus: 'OPEN', comment: ok }, /obrigatório ao rejeitar/],
    [{ action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER' }, /de 10 a 500/],
    [{ action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: '         curto' }, /de 10 a 500/],
    [{ action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: ok }, null],
    [{ action: 'REOPEN', expectedStatus: 'APPROVED', comment: 'curto' }, /de 10 a 500/],
    [{ action: 'REOPEN', expectedStatus: 'APPROVED', reason: 'OTHER', comment: ok }, /só é aceito/],
    [{ action: 'REOPEN', expectedStatus: 'APPROVED', comment: ok }, null],
  ] as const)('%j', (request, expected) => {
    const error = formatError(request);
    if (expected === null) expect(error).toBeNull();
    else expect(error).toMatch(expected);
  });
});

describe('nextStatus', () => {
  it.each([
    ['APPROVE', 'OPEN', 'APPROVED'],
    ['REJECT', 'OPEN', 'REJECTED'],
    ['REOPEN', 'APPROVED', 'OPEN'],
    ['REOPEN', 'REJECTED', 'OPEN'],
    ['APPROVE', 'APPROVED', null],
    ['APPROVE', 'REJECTED', null],
    ['REJECT', 'REJECTED', null],
    ['REJECT', 'APPROVED', null],
    ['REOPEN', 'OPEN', null],
  ] as const)('%s em %s vai para %s', (action, current, expected) => {
    expect(nextStatus(action, current)).toBe(expected);
  });
});
