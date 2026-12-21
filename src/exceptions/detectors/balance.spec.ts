import { Prisma } from '@prisma/client';
import { calculateEntries } from '../../balance/entries';
import { InvoiceMovementData } from '../types';
import { detectInconsistentReversal, detectBalanceOverrun } from './balance';

const D = (v: string | number) => new Prisma.Decimal(v);

function mov(o: {
  id: number;
  doc?: string;
  contract?: string;
  type?: 'INVOICE' | 'REVERSAL';
  total: number;
  date?: string;
}): InvoiceMovementData {
  return {
    id: o.id,
    miroDocNumber: o.doc ?? `D${o.id}`,
    contractCode: o.contract ?? 'C1',
    measurementRefId: null,
    movementType: o.type ?? 'INVOICE',
    invoiceIssueDate: new Date(o.date ?? '2025-01-10'),
    invoicedQuantity: D(1),
    chargedUnitPrice: D(o.total),
    movementTotal: D(o.total),
  };
}

describe('detectBalanceOverrun', () => {
  const b = mov({ id: 1, total: 60000, date: '2025-01-05' });
  const a = mov({ id: 2, total: 70000, date: '2025-01-10' });

  it('gera E3 na nota que ultrapassa o teto e não na anterior', () => {
    const r = detectBalanceOverrun(D(120000), [a, b], calculateEntries([a, b]));
    expect(r).toHaveLength(1);
    expect(r[0].code).toBe('E3');
    expect(r[0].severity).toBe('HIGH');
    expect(r[0].direction).toBe('ABOVE');
    expect(r[0].movementId).toBe(2);
    expect(r[0].difference?.toFixed(2)).toBe('10000.00');
    expect(r[0].chargedAmount?.toFixed(2)).toBe('70000.00');
    expect(r[0].dueAmount).toBeNull();
    expect(r[0].memo.inputs.invoiceIssueDate).toBe('2025-01-10');
    expect(r[0].memo.inputs.balanceAfter).toBe('130000.00');
  });

  it('saldo igual ao teto não gera exceção', () => {
    expect(detectBalanceOverrun(D(130000), [a, b], calculateEntries([a, b]))).toEqual([]);
  });

  it('estorno nunca gera E3', () => {
    const e = mov({ id: 3, type: 'REVERSAL', total: 500, date: '2025-01-11' });
    const all = [a, b, e];
    const r = detectBalanceOverrun(D(120000), all, calculateEntries(all));
    expect(r.map((x) => x.movementId)).toEqual([2]);
  });

  it('faturas consecutivas acima do teto são todas marcadas', () => {
    const c = mov({ id: 3, total: 1000, date: '2025-01-12' });
    const r = detectBalanceOverrun(D(120000), [a, b, c], calculateEntries([a, b, c]));
    expect(r.map((x) => x.movementId)).toEqual([2, 3]);
  });

  it('estorno que devolve o saldo abaixo do teto evita E3 na fatura seguinte', () => {
    const e = mov({ id: 3, type: 'REVERSAL', total: 20000, date: '2025-01-11' });
    const c = mov({ id: 4, total: 5000, date: '2025-01-12' });
    const all = [a, b, e, c];
    const r = detectBalanceOverrun(D(120000), all, calculateEntries(all));
    expect(r.map((x) => x.movementId)).toEqual([2]);
  });

  it('fatura sem lançamento é ignorada', () => {
    expect(detectBalanceOverrun(D(1), [a], [])).toEqual([]);
  });
});

describe('detectInconsistentReversal', () => {
  it('estorno menor que a fatura do documento não gera exceção', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '5001', total: 10000 }),
      mov({ id: 2, doc: '5001', type: 'REVERSAL', total: 3000 }),
    ]);
    expect(r).toEqual([]);
  });

  it('estorno sem fatura no documento gera E6', () => {
    const r = detectInconsistentReversal([mov({ id: 1, doc: '5002', type: 'REVERSAL', total: 500 })]);
    expect(r).toHaveLength(1);
    expect(r[0].code).toBe('E6');
    expect(r[0].severity).toBe('MEDIUM');
    expect(r[0].direction).toBeNull();
    expect(r[0].chargedAmount?.toFixed(2)).toBe('500.00');
    expect(r[0].dueAmount?.toFixed(2)).toBe('0.00');
    expect(r[0].difference?.toFixed(2)).toBe('500.00');
    expect(r[0].memo.inputs.miroDocNumber).toBe('5002');
  });

  it('estornos acima das faturas geram E6', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '5003', total: 1000 }),
      mov({ id: 2, doc: '5003', type: 'REVERSAL', total: 1500 }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].movementId).toBe(2);
    expect(r[0].dueAmount?.toFixed(2)).toBe('1000.00');
    expect(r[0].difference?.toFixed(2)).toBe('500.00');
    expect(r[0].memo.inputs.invoicesTotal).toBe('1000.00');
    expect(r[0].memo.inputs.reversalsTotal).toBe('1500.00');
  });

  it('duas faturas e dois estornos somam e todos os estornos são marcados', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '6001', total: 1000 }),
      mov({ id: 2, doc: '6001', total: 500 }),
      mov({ id: 3, doc: '6001', type: 'REVERSAL', total: 900 }),
      mov({ id: 4, doc: '6001', type: 'REVERSAL', total: 800 }),
    ]);
    expect(r.map((x) => x.movementId)).toEqual([3, 4]);
    expect(r[0].difference?.toFixed(2)).toBe('200.00');
    expect(r[0].memo.inputs.invoicesTotal).toBe('1500.00');
    expect(r[0].memo.inputs.reversalsTotal).toBe('1700.00');
  });

  it('duas faturas e dois estornos dentro da soma não geram E6', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '6002', total: 1000 }),
      mov({ id: 2, doc: '6002', total: 500 }),
      mov({ id: 3, doc: '6002', type: 'REVERSAL', total: 900 }),
      mov({ id: 4, doc: '6002', type: 'REVERSAL', total: 600 }),
    ]);
    expect(r).toEqual([]);
  });

  it('estorno igual à fatura não gera E6', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '6003', total: 1000 }),
      mov({ id: 2, doc: '6003', type: 'REVERSAL', total: 1000 }),
    ]);
    expect(r).toEqual([]);
  });

  it('ordena a saída por id entre documentos', () => {
    const r = detectInconsistentReversal([
      mov({ id: 9, doc: '7002', type: 'REVERSAL', total: 10 }),
      mov({ id: 2, doc: '7001', type: 'REVERSAL', total: 10 }),
    ]);
    expect(r.map((x) => x.movementId)).toEqual([2, 9]);
  });

  it('fatura de outro contrato com o mesmo documento não cobre o estorno', () => {
    const r = detectInconsistentReversal([
      mov({ id: 1, doc: '5004', contract: 'C2', total: 10000 }),
      mov({ id: 2, doc: '5004', contract: 'C1', type: 'REVERSAL', total: 300 }),
    ]);
    expect(r.map((x) => x.movementId)).toEqual([2]);
  });
});
