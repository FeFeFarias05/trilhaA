import { TermEvent, evaluateTerm, cutoffDate } from './term';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const event = (
  type: TermEvent['type'],
  startDate: string | null,
  endDate: string | null,
  status: TermEvent['status'] = 'APPROVED',
): TermEvent => ({
  type,
  status,
  startDate: startDate ? d(startDate) : null,
  endDate: endDate ? d(endDate) : null,
});

const termWindow = (events: TermEvent[]) => ({
  startDate: d('2026-01-01'),
  originalEndDate: d('2026-03-31'),
  events,
});

describe('evaluateTerm', () => {
  it('vigente dentro da janela original', () => {
    expect(evaluateTerm(termWindow([]), d('2026-02-01'))).toEqual({ inForce: true });
  });

  it('BEFORE_START', () => {
    expect(evaluateTerm(termWindow([]), d('2025-12-31'))).toEqual({
      inForce: false,
      reason: 'BEFORE_START',
    });
  });

  it('prorrogação aprovada estende o fim', () => {
    const j = termWindow([event('EXTENSION', null, '2026-06-30')]);
    expect(evaluateTerm(j, d('2026-05-15'))).toEqual({ inForce: true });
    expect(evaluateTerm(j, d('2026-07-02'))).toEqual({ inForce: false, reason: 'AFTER_END' });
  });

  it('usa a maior prorrogação aprovada', () => {
    const j = termWindow([event('EXTENSION', null, '2026-06-30'), event('EXTENSION', null, '2026-09-30')]);
    expect(evaluateTerm(j, d('2026-08-01'))).toEqual({ inForce: true });
  });

  it('suspensão aprovada inclui as duas pontas', () => {
    const j = termWindow([event('SUSPENSION', '2026-03-10', '2026-03-20')]);
    const suspended = { inForce: false, reason: 'SUSPENDED' };
    expect(evaluateTerm(j, d('2026-03-10'))).toEqual(suspended);
    expect(evaluateTerm(j, d('2026-03-20'))).toEqual(suspended);
    expect(evaluateTerm(j, d('2026-03-09'))).toEqual({ inForce: true });
    expect(evaluateTerm(j, d('2026-03-21'))).toEqual({ inForce: true });
  });

  it.each(['SUGGESTED', 'REJECTED'] as const)('ignora suspensão %s', (status) => {
    const j = termWindow([event('SUSPENSION', '2026-03-10', '2026-03-20', status)]);
    expect(evaluateTerm(j, d('2026-03-15'))).toEqual({ inForce: true });
  });

  it('ignora prorrogação não aprovada', () => {
    const j = termWindow([event('EXTENSION', null, '2026-06-30', 'SUGGESTED')]);
    expect(evaluateTerm(j, d('2026-05-15'))).toEqual({ inForce: false, reason: 'AFTER_END' });
  });

  it('suspensão dentro da prorrogação dá SUSPENSO e depois dela dá APOS_FIM', () => {
    const j = termWindow([
      event('EXTENSION', null, '2026-06-30'),
      event('SUSPENSION', '2026-05-10', '2026-05-20'),
      event('SUSPENSION', '2026-07-10', '2026-07-20'),
    ]);
    expect(evaluateTerm(j, d('2026-05-15'))).toEqual({ inForce: false, reason: 'SUSPENDED' });
    expect(evaluateTerm(j, d('2026-07-15'))).toEqual({ inForce: false, reason: 'AFTER_END' });
  });

  it('execução após corte e fim dá APOS_CORTE', () => {
    const j = termWindow([event('EARLY_TERMINATION', null, '2026-02-28')]);
    expect(evaluateTerm(j, d('2026-05-01'))).toEqual({ inForce: false, reason: 'AFTER_CUTOFF' });
  });

  it('ANTES_DO_INICIO prevalece sobre suspensão coincidente', () => {
    const j = termWindow([event('SUSPENSION', '2025-12-01', '2026-01-10')]);
    expect(evaluateTerm(j, d('2025-12-15'))).toEqual({ inForce: false, reason: 'BEFORE_START' });
  });

  it('ignora prorrogação rejeitada', () => {
    const j = termWindow([event('EXTENSION', null, '2026-06-30', 'REJECTED')]);
    expect(evaluateTerm(j, d('2026-05-15'))).toEqual({ inForce: false, reason: 'AFTER_END' });
  });

  it('corte aprovado permite o próprio dia e bloqueia o seguinte', () => {
    const j = termWindow([event('EXTENSION', null, '2026-12-31'), event('EARLY_TERMINATION', null, '2026-06-30')]);
    expect(evaluateTerm(j, d('2026-06-30'))).toEqual({ inForce: true });
    expect(evaluateTerm(j, d('2026-07-01'))).toEqual({ inForce: false, reason: 'AFTER_CUTOFF' });
  });
});

describe('cutoffDate', () => {
  it('null sem encerramento aprovado', () => {
    expect(cutoffDate([])).toBeNull();
    expect(cutoffDate([event('EARLY_TERMINATION', null, '2026-06-30', 'SUGGESTED')])).toBeNull();
  });

  it('devolve o dtFim do encerramento aprovado', () => {
    expect(cutoffDate([event('EARLY_TERMINATION', null, '2026-06-30')])).toEqual(d('2026-06-30'));
  });

  it('com vários, vale o mais cedo', () => {
    const events = [event('EARLY_TERMINATION', null, '2026-06-30'), event('EARLY_TERMINATION', null, '2026-05-31')];
    expect(cutoffDate(events)).toEqual(d('2026-05-31'));
  });
});
