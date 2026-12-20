import { Prisma } from '@prisma/client';
import { calcularLancamentos } from '../../saldo/lancamentos';
import { MovimentoFaturaDado } from '../tipos';
import { detectarEstornoInconsistente, detectarEstouroSaldo } from './saldo';

const D = (v: string | number) => new Prisma.Decimal(v);

function mov(o: {
  id: number;
  doc?: string;
  contrato?: string;
  tipo?: 'FATURA' | 'ESTORNO';
  total: number;
  data?: string;
}): MovimentoFaturaDado {
  return {
    id: o.id,
    nrDocMiro: o.doc ?? `D${o.id}`,
    cdContrato: o.contrato ?? 'C1',
    idBoletimRef: null,
    tpMovimento: o.tipo ?? 'FATURA',
    dtEmissaoNf: new Date(o.data ?? '2025-01-10'),
    qtdFaturada: D(1),
    vlUnitarioCobrado: D(o.total),
    vlTotalMovimento: D(o.total),
  };
}

describe('detectarEstouroSaldo', () => {
  const b = mov({ id: 1, total: 60000, data: '2025-01-05' });
  const a = mov({ id: 2, total: 70000, data: '2025-01-10' });

  it('gera E3 na nota que ultrapassa o teto e não na anterior', () => {
    const r = detectarEstouroSaldo(D(120000), [a, b], calcularLancamentos([a, b]));
    expect(r).toHaveLength(1);
    expect(r[0].codigo).toBe('E3');
    expect(r[0].gravidade).toBe('ALTA');
    expect(r[0].sentido).toBe('A_MAIOR');
    expect(r[0].idMovimento).toBe(2);
    expect(r[0].diferenca?.toFixed(2)).toBe('10000.00');
    expect(r[0].valorCobrado?.toFixed(2)).toBe('70000.00');
    expect(r[0].valorDevido).toBeNull();
    expect(r[0].memoria.entradas.dtEmissaoNf).toBe('2025-01-10');
    expect(r[0].memoria.entradas.saldoApos).toBe('130000.00');
  });

  it('saldo igual ao teto não gera exceção', () => {
    expect(detectarEstouroSaldo(D(130000), [a, b], calcularLancamentos([a, b]))).toEqual([]);
  });

  it('estorno nunca gera E3', () => {
    const e = mov({ id: 3, tipo: 'ESTORNO', total: 500, data: '2025-01-11' });
    const todos = [a, b, e];
    const r = detectarEstouroSaldo(D(120000), todos, calcularLancamentos(todos));
    expect(r.map((x) => x.idMovimento)).toEqual([2]);
  });

  it('faturas consecutivas acima do teto são todas marcadas', () => {
    const c = mov({ id: 3, total: 1000, data: '2025-01-12' });
    const r = detectarEstouroSaldo(D(120000), [a, b, c], calcularLancamentos([a, b, c]));
    expect(r.map((x) => x.idMovimento)).toEqual([2, 3]);
  });

  it('estorno que devolve o saldo abaixo do teto evita E3 na fatura seguinte', () => {
    const e = mov({ id: 3, tipo: 'ESTORNO', total: 20000, data: '2025-01-11' });
    const c = mov({ id: 4, total: 5000, data: '2025-01-12' });
    const todos = [a, b, e, c];
    const r = detectarEstouroSaldo(D(120000), todos, calcularLancamentos(todos));
    expect(r.map((x) => x.idMovimento)).toEqual([2]);
  });

  it('fatura sem lançamento é ignorada', () => {
    expect(detectarEstouroSaldo(D(1), [a], [])).toEqual([]);
  });
});

describe('detectarEstornoInconsistente', () => {
  it('estorno menor que a fatura do documento não gera exceção', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '5001', total: 10000 }),
      mov({ id: 2, doc: '5001', tipo: 'ESTORNO', total: 3000 }),
    ]);
    expect(r).toEqual([]);
  });

  it('estorno sem fatura no documento gera E6', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '5002', tipo: 'ESTORNO', total: 500 }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].codigo).toBe('E6');
    expect(r[0].gravidade).toBe('MEDIA');
    expect(r[0].sentido).toBeNull();
    expect(r[0].valorCobrado?.toFixed(2)).toBe('500.00');
    expect(r[0].valorDevido?.toFixed(2)).toBe('0.00');
    expect(r[0].diferenca?.toFixed(2)).toBe('500.00');
    expect(r[0].memoria.entradas.nrDocMiro).toBe('5002');
  });

  it('estornos acima das faturas geram E6', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '5003', total: 1000 }),
      mov({ id: 2, doc: '5003', tipo: 'ESTORNO', total: 1500 }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].idMovimento).toBe(2);
    expect(r[0].valorDevido?.toFixed(2)).toBe('1000.00');
    expect(r[0].diferenca?.toFixed(2)).toBe('500.00');
    expect(r[0].memoria.entradas.somaFaturas).toBe('1000.00');
    expect(r[0].memoria.entradas.somaEstornos).toBe('1500.00');
  });

  it('duas faturas e dois estornos somam e todos os estornos são marcados', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '6001', total: 1000 }),
      mov({ id: 2, doc: '6001', total: 500 }),
      mov({ id: 3, doc: '6001', tipo: 'ESTORNO', total: 900 }),
      mov({ id: 4, doc: '6001', tipo: 'ESTORNO', total: 800 }),
    ]);
    expect(r.map((x) => x.idMovimento)).toEqual([3, 4]);
    expect(r[0].diferenca?.toFixed(2)).toBe('200.00');
    expect(r[0].memoria.entradas.somaFaturas).toBe('1500.00');
    expect(r[0].memoria.entradas.somaEstornos).toBe('1700.00');
  });

  it('duas faturas e dois estornos dentro da soma não geram E6', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '6002', total: 1000 }),
      mov({ id: 2, doc: '6002', total: 500 }),
      mov({ id: 3, doc: '6002', tipo: 'ESTORNO', total: 900 }),
      mov({ id: 4, doc: '6002', tipo: 'ESTORNO', total: 600 }),
    ]);
    expect(r).toEqual([]);
  });

  it('estorno igual à fatura não gera E6', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '6003', total: 1000 }),
      mov({ id: 2, doc: '6003', tipo: 'ESTORNO', total: 1000 }),
    ]);
    expect(r).toEqual([]);
  });

  it('ordena a saída por id entre documentos', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 9, doc: '7002', tipo: 'ESTORNO', total: 10 }),
      mov({ id: 2, doc: '7001', tipo: 'ESTORNO', total: 10 }),
    ]);
    expect(r.map((x) => x.idMovimento)).toEqual([2, 9]);
  });

  it('fatura de outro contrato com o mesmo documento não cobre o estorno', () => {
    const r = detectarEstornoInconsistente([
      mov({ id: 1, doc: '5004', contrato: 'C2', total: 10000 }),
      mov({ id: 2, doc: '5004', contrato: 'C1', tipo: 'ESTORNO', total: 300 }),
    ]);
    expect(r.map((x) => x.idMovimento)).toEqual([2]);
  });
});
