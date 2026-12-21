import { Prisma } from '@prisma/client';
import { resolveRules } from '../../domain/category-rules';
import { MovementContext } from '../types';
import {
  detectInvoiceWithoutMeasurement,
  detectPriceMismatch,
  detectQuantityAboveMeasured,
  detectSlaBelowTarget,
} from './item';

const D = (v: string | number) => new Prisma.Decimal(v);

const rules = resolveRules({
  slaTargetPct: D(98),
  slaDiscountRule: 'PROPORTIONAL',
  roundingRule: 'HALF_UP',
  residualPeriodDays: 90,
});

function ctx(o: {
  charged?: number | string;
  total?: number | string;
  invoicedQuantity?: number | string;
  measuredQuantity?: number | string;
  sla?: number | string;
  price?: number | string | null;
  measurement?: boolean;
  type?: 'INVOICE' | 'REVERSAL';
}): MovementContext {
  return {
    movement: {
      id: 1,
      miroDocNumber: 'MIRO-1',
      contractCode: 'C1',
      measurementRefId: o.measurement === false ? null : 'B1',
      movementType: o.type ?? 'INVOICE',
      invoiceIssueDate: new Date('2025-01-10'),
      invoicedQuantity: D(o.invoicedQuantity ?? 100),
      chargedUnitPrice: D(o.charged ?? 100),
      movementTotal: D(o.total ?? 10000),
    },
    measurement:
      o.measurement === false
        ? null
        : {
            measurementId: 'B1',
            serviceItemCode: 'I1',
            serviceDate: new Date('2025-01-05'),
            measuredQuantity: D(o.measuredQuantity ?? 100),
            slaAchievedPct: D(o.sla ?? 100),
          },
    currentPrice: o.price === null ? null : D(o.price ?? 100),
    rules,
    termWindow: { startDate: new Date('2024-01-01'), originalEndDate: new Date('2030-01-01'), events: [] },
    cutoff: null,
  };
}

describe('E1 detectarPrecoDivergente', () => {
  it('cobrado acima da LPU', () => {
    const e = detectPriceMismatch(ctx({ charged: 101 }));
    expect(e?.code).toBe('E1');
    expect(e?.severity).toBe('MEDIUM');
    expect(e?.direction).toBe('ABOVE');
    expect(e?.difference?.equals(1)).toBe(true);
    expect(e?.memo.inputs.chargedUnitPrice).toBe('101');
    expect(e?.memo.inputs.currentPrice).toBe('100');
  });

  it('cobrado igual', () => {
    expect(detectPriceMismatch(ctx({ charged: 100 }))).toBeNull();
  });

  it('decimais de escala diferente e valor igual não geram E1', () => {
    expect(detectPriceMismatch(ctx({ charged: '100.0', price: '100.00' }))).toBeNull();
  });

  it('preserva quatro casas decimais', () => {
    const e = detectPriceMismatch(ctx({ charged: '10.1239', price: '10.1234' }));
    expect(e?.direction).toBe('ABOVE');
    expect(e?.chargedAmount?.toString()).toBe('10.1239');
    expect(e?.dueAmount?.toString()).toBe('10.1234');
    expect(e?.difference?.toString()).toBe('0.0005');
    expect(e?.memo.inputs.chargedUnitPrice).toBe('10.1239');
    expect(e?.memo.inputs.currentPrice).toBe('10.1234');
  });

  it('cobrado abaixo da LPU', () => {
    const e = detectPriceMismatch(ctx({ charged: 99 }));
    expect(e?.direction).toBe('BELOW');
    expect(e?.difference?.equals(1)).toBe(true);
  });

  it('sem preço vigente, sem boletim ou estorno', () => {
    expect(detectPriceMismatch(ctx({ charged: 101, price: null }))).toBeNull();
    expect(detectPriceMismatch(ctx({ charged: 101, measurement: false }))).toBeNull();
    expect(detectPriceMismatch(ctx({ charged: 101, type: 'REVERSAL' }))).toBeNull();
  });
});

describe('E4 detectarSlaAbaixoMeta', () => {
  it('total acima do devido', () => {
    const e = detectSlaBelowTarget(ctx({ sla: 93, total: 10000 }));
    expect(e?.code).toBe('E4');
    expect(e?.severity).toBe('MEDIUM');
    expect(e?.direction).toBe('ABOVE');
    expect(e?.chargedAmount?.equals('10000')).toBe(true);
    expect(e?.dueAmount?.equals('9489.80')).toBe(true);
    expect(e?.difference?.equals('510.20')).toBe(true);
    expect(e?.memo.inputs.roundedDueAmount).toBe('9489.80');
    expect(e?.memo.inputs.exactDueAmount).toBe(D(10000).mul(D(93).div(98)).toString());
    expect(e?.memo.steps.length).toBeGreaterThan(0);
  });

  it('total abaixo do devido', () => {
    const e = detectSlaBelowTarget(ctx({ sla: 93, total: 9000 }));
    expect(e?.direction).toBe('BELOW');
    expect(e?.difference?.equals('489.80')).toBe(true);
  });

  it('um centavo acima', () => {
    const e = detectSlaBelowTarget(ctx({ sla: 93, total: '9489.81' }));
    expect(e?.direction).toBe('ABOVE');
    expect(e?.difference?.equals('0.01')).toBe(true);
  });

  it('total igual ao devido', () => {
    expect(detectSlaBelowTarget(ctx({ sla: 93, total: '9489.80' }))).toBeNull();
  });

  it('SLA na meta ou acima', () => {
    expect(detectSlaBelowTarget(ctx({ sla: 98 }))).toBeNull();
    expect(detectSlaBelowTarget(ctx({ sla: 100 }))).toBeNull();
  });

  it('quantidade medida zero com total diferente de zero', () => {
    const e = detectSlaBelowTarget(ctx({ sla: 93, measuredQuantity: 0, total: 10000 }));
    expect(e?.direction).toBe('ABOVE');
    expect(e?.dueAmount?.equals(0)).toBe(true);
    expect(e?.difference?.equals(10000)).toBe(true);
  });

  it('sem preço vigente, sem boletim ou estorno', () => {
    expect(detectSlaBelowTarget(ctx({ sla: 93, price: null }))).toBeNull();
    expect(detectSlaBelowTarget(ctx({ sla: 93, measurement: false }))).toBeNull();
    expect(detectSlaBelowTarget(ctx({ sla: 93, type: 'REVERSAL' }))).toBeNull();
  });
});

describe('E7 detectarQuantidadeAcimaMedido', () => {
  it('faturado acima do medido', () => {
    const e = detectQuantityAboveMeasured(ctx({ invoicedQuantity: 120, measuredQuantity: 100 }));
    expect(e?.code).toBe('E7');
    expect(e?.severity).toBe('HIGH');
    expect(e?.memo.inputs.invoicedQuantity).toBe('120');
    expect(e?.memo.inputs.measuredQuantity).toBe('100');
  });

  it('quantidade medida zero com faturamento positivo', () => {
    const e = detectQuantityAboveMeasured(ctx({ invoicedQuantity: 5, measuredQuantity: 0 }));
    expect(e?.code).toBe('E7');
    expect(e?.memo.inputs.measuredQuantity).toBe('0');
  });

  it('faturado igual ao medido com escalas diferentes', () => {
    expect(detectQuantityAboveMeasured(ctx({ invoicedQuantity: '100.0', measuredQuantity: '100.00' }))).toBeNull();
  });

  it('faturado igual ao medido', () => {
    expect(detectQuantityAboveMeasured(ctx({ invoicedQuantity: 100, measuredQuantity: 100 }))).toBeNull();
  });

  it('sem boletim ou estorno', () => {
    expect(detectQuantityAboveMeasured(ctx({ invoicedQuantity: 120, measurement: false }))).toBeNull();
    expect(detectQuantityAboveMeasured(ctx({ invoicedQuantity: 120, type: 'REVERSAL' }))).toBeNull();
  });
});

describe('E5 detectarFaturaSemBoletim', () => {
  it('sem boletim', () => {
    const e = detectInvoiceWithoutMeasurement(ctx({ measurement: false }));
    expect(e?.code).toBe('E5');
    expect(e?.severity).toBe('LOW');
    expect(e?.memo.inputs.measurementRefId).toBe('nulo');
    expect(e?.memo.inputs.miroDocNumber).toBe('MIRO-1');
  });

  it('com boletim ou estorno', () => {
    expect(detectInvoiceWithoutMeasurement(ctx({}))).toBeNull();
    expect(detectInvoiceWithoutMeasurement(ctx({ measurement: false, type: 'REVERSAL' }))).toBeNull();
  });
});
