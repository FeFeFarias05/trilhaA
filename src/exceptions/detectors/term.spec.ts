import { Prisma } from '@prisma/client';
import { TermEvent } from '../../term/term';
import { resolveRules } from '../../domain/category-rules';
import { MovementContext, MeasurementData, InvoiceMovementData } from '../types';
import * as term from './term';

const rulesWith = (residualPeriodDays: number) =>
  resolveRules({
    slaTargetPct: new Prisma.Decimal(98),
    slaDiscountRule: 'PROPORTIONAL',
    roundingRule: 'HALF_UP',
    residualPeriodDays,
  });

const openWindow = { startDate: new Date('2000-01-01'), originalEndDate: new Date('2100-01-01'), events: [] };

const detectOutOfTerm = (c: {
  movement: InvoiceMovementData;
  measurement: MeasurementData | null;
  termWindow: MovementContext['termWindow'];
}) => term.detectOutOfTerm({ ...c, currentPrice: null, rules: rulesWith(0), cutoff: null });

const detectLateResidual = (c: {
  movement: InvoiceMovementData;
  measurement: MeasurementData | null;
  cutoff: Date | null;
  residualPeriodDays: number;
}) =>
  term.detectLateResidual({
    movement: c.movement,
    measurement: c.measurement,
    cutoff: c.cutoff,
    currentPrice: null,
    rules: rulesWith(c.residualPeriodDays),
    termWindow: openWindow,
  });

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const movement = (issueDate: string, type: 'INVOICE' | 'REVERSAL' = 'INVOICE'): InvoiceMovementData => ({
  id: 1,
  miroDocNumber: 'MIRO-1',
  contractCode: 'C1',
  measurementRefId: 'B1',
  movementType: type,
  invoiceIssueDate: d(issueDate),
  invoicedQuantity: new Prisma.Decimal(10),
  chargedUnitPrice: new Prisma.Decimal(100),
  movementTotal: new Prisma.Decimal(1000),
});

const measurement = (serviceDate: string): MeasurementData => ({
  measurementId: 'B1',
  serviceItemCode: 'I1',
  serviceDate: d(serviceDate),
  measuredQuantity: new Prisma.Decimal(10),
  slaAchievedPct: new Prisma.Decimal(100),
});

const event = (type: TermEvent['type'], startDate: string | null, endDate: string | null): TermEvent => ({
  type,
  status: 'APPROVED',
  startDate: startDate ? d(startDate) : null,
  endDate: endDate ? d(endDate) : null,
});

const termWindow = (events: TermEvent[] = []) => ({
  startDate: d('2026-01-01'),
  originalEndDate: d('2026-03-31'),
  events,
});

describe('detectOutOfTerm', () => {
  it('gera E2 ALTA com motivo APOS_FIM quando a execução é após a prorrogação', () => {
    const r = detectOutOfTerm({
      movement: movement('2026-06-01'),
      measurement: measurement('2026-05-15'),
      termWindow: termWindow([event('EXTENSION', null, '2026-04-30')]),
    });
    expect(r?.code).toBe('E2');
    expect(r?.severity).toBe('HIGH');
    expect(r?.direction).toBeNull();
    expect(r?.chargedAmount?.toFixed(2)).toBe('1000.00');
    expect(r?.dueAmount).toBeNull();
    expect(r?.difference).toBeNull();
    expect(r?.memo.inputs.reason).toBe('AFTER_END');
    expect(r?.memo.inputs.serviceDate).toBe('2026-05-15');
    expect(r?.memo.inputs.measurementId).toBe('B1');
  });

  it('gera E2 quando a execução cai dentro da suspensão aprovada', () => {
    const r = detectOutOfTerm({
      movement: movement('2026-03-01'),
      measurement: measurement('2026-02-10'),
      termWindow: termWindow([event('SUSPENSION', '2026-02-01', '2026-02-28')]),
    });
    expect(r?.code).toBe('E2');
    expect(r?.memo.inputs.reason).toBe('SUSPENDED');
  });

  it('gera E2 com motivo ANTES_DO_INICIO', () => {
    const r = detectOutOfTerm({
      movement: movement('2026-02-01'),
      measurement: measurement('2025-12-20'),
      termWindow: termWindow(),
    });
    expect(r?.memo.inputs.reason).toBe('BEFORE_START');
  });

  it('gera E2 com motivo APOS_CORTE', () => {
    const r = detectOutOfTerm({
      movement: movement('2026-03-10'),
      measurement: measurement('2026-03-05'),
      termWindow: termWindow([event('EARLY_TERMINATION', null, '2026-02-28')]),
    });
    expect(r?.memo.inputs.reason).toBe('AFTER_CUTOFF');
  });

  it('avalia a data de execução e não a de emissão', () => {
    expect(
      detectOutOfTerm({
        movement: movement('2026-09-01'),
        measurement: measurement('2026-02-10'),
        termWindow: termWindow(),
      }),
    ).toBeNull();
  });

  it('retorna null quando vigente, sem boletim ou estorno', () => {
    expect(
      detectOutOfTerm({
        movement: movement('2026-02-02'),
        measurement: measurement('2026-02-01'),
        termWindow: termWindow(),
      }),
    ).toBeNull();
    expect(
      detectOutOfTerm({ movement: movement('2026-06-01'), measurement: null, termWindow: termWindow() }),
    ).toBeNull();
    expect(
      detectOutOfTerm({
        movement: movement('2026-06-01', 'REVERSAL'),
        measurement: measurement('2026-05-15'),
        termWindow: termWindow(),
      }),
    ).toBeNull();
  });
});

describe('detectLateResidual', () => {
  const run = (
    issueDate: string,
    residualDays: number,
    serviceDate = '2026-06-20',
    cutoff: string | null = '2026-06-30',
  ) =>
    detectLateResidual({
      movement: movement(issueDate),
      measurement: measurement(serviceDate),
      cutoff: cutoff ? d(cutoff) : null,
      residualPeriodDays: residualDays,
    });

  it('prazo 60: emissão no último dia válido dá null, um dia depois dá E8 MEDIA', () => {
    expect(run('2026-08-29', 60)).toBeNull();
    const r = run('2026-08-30', 60);
    expect(r?.code).toBe('E8');
    expect(r?.severity).toBe('MEDIUM');
    expect(r?.chargedAmount?.toFixed(2)).toBe('1000.00');
    expect(r?.memo.inputs.cutoff).toBe('2026-06-30');
    expect(r?.memo.inputs.residualPeriodDays).toBe('60');
    expect(r?.memo.inputs.residualLimit).toBe('2026-08-29');
    expect(r?.memo.inputs.invoiceIssueDate).toBe('2026-08-30');
    expect(r?.memo.inputs.serviceDate).toBe('2026-06-20');
  });

  it('execução exatamente no dia do corte com emissão tardia ainda gera E8', () => {
    expect(run('2026-12-15', 90, '2026-06-30')?.code).toBe('E8');
  });

  it('prazo 90: emissão 10/07 dá null e 15/12 dá E8', () => {
    expect(run('2026-07-10', 90)).toBeNull();
    expect(run('2026-12-15', 90)?.code).toBe('E8');
  });

  it('não dispara com execução após o corte, corte nulo, sem boletim ou estorno', () => {
    expect(run('2026-12-15', 90, '2026-07-01')).toBeNull();
    expect(run('2026-12-15', 90, '2026-06-20', null)).toBeNull();
    expect(
      detectLateResidual({
        movement: movement('2026-12-15'),
        measurement: null,
        cutoff: d('2026-06-30'),
        residualPeriodDays: 90,
      }),
    ).toBeNull();
    expect(
      detectLateResidual({
        movement: movement('2026-12-15', 'REVERSAL'),
        measurement: measurement('2026-06-20'),
        cutoff: d('2026-06-30'),
        residualPeriodDays: 90,
      }),
    ).toBeNull();
  });
});
