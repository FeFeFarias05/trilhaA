import { Prisma } from '@prisma/client';
import { resolveRules } from './category-rules';

const D = (v: string | number) => new Prisma.Decimal(v);

const config = (slaDiscountRule = 'PROPORTIONAL', roundingRule = 'HALF_UP') => ({
  slaTargetPct: D(98),
  slaDiscountRule,
  roundingRule,
  residualPeriodDays: 30,
});

describe('resolveRules', () => {
  const rules = resolveRules(config());

  it('aplica desconto proporcional ao SLA', () => {
    const v = rules.dueAmount(D(10000), D(93));
    expect(v.rounded.toFixed(2)).toBe('9489.80');
    expect(v.exact.toString().startsWith('9489.7959')).toBe(true);
  });

  it.each([98, 100])('SLA %d não passa de 100% da base', (sla) => {
    expect(rules.dueAmount(D(10000), D(sla)).rounded.toFixed(2)).toBe('10000.00');
  });

  it('SLA zero e SLA negativo dão valor devido zero', () => {
    expect(rules.dueAmount(D(10000), D(0)).rounded.toFixed(2)).toBe('0.00');
    expect(rules.dueAmount(D(10000), D(-5)).rounded.toFixed(2)).toBe('0.00');
  });

  it.each([0, -1])('rejeita meta de SLA %d', (target) => {
    expect(() => resolveRules({ ...config(), slaTargetPct: D(target) })).toThrow('Meta de SLA');
  });

  it('expõe meta e prazo residual', () => {
    expect(rules.slaTargetPct.toString()).toBe('98');
    expect(rules.residualPeriodDays).toBe(30);
  });

  it('rejeita desconto desconhecido citando o nome', () => {
    expect(() => resolveRules(config('FAIXAS'))).toThrow('FAIXAS');
  });

  it('rejeita arredondamento desconhecido citando o nome', () => {
    expect(() => resolveRules(config('PROPORTIONAL', 'TRUNCAR'))).toThrow('TRUNCAR');
  });
});
