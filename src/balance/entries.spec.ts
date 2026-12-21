import { Prisma } from '@prisma/client';
import { calculateEntries, BalanceMovement } from './entries';

const mov = (
  id: number,
  movementType: 'INVOICE' | 'REVERSAL',
  invoiceIssueDate: string,
  amount: number,
): BalanceMovement => ({
  id,
  movementType,
  invoiceIssueDate: new Date(`${invoiceIssueDate}T00:00:00.000Z`),
  movementTotal: new Prisma.Decimal(amount),
});

describe('calculateEntries', () => {
  it('ordena por data de emissão e acumula o saldo', () => {
    const r = calculateEntries([mov(1, 'INVOICE', '2024-04-10', 70000), mov(2, 'INVOICE', '2024-03-10', 60000)]);

    expect(r.map((l) => l.movementId)).toEqual([2, 1]);
    expect(r.map((l) => l.sequence)).toEqual([1, 2]);
    expect(r[0].balanceAfter.toString()).toBe('60000');
    expect(r[1].balanceAfter.toString()).toBe('130000');
  });

  it('estorno entra negativo e reduz o saldo', () => {
    const r = calculateEntries([mov(1, 'INVOICE', '2024-03-10', 60000), mov(2, 'REVERSAL', '2024-03-20', 3000)]);

    expect(r[1].signedAmount.toString()).toBe('-3000');
    expect(r[1].balanceAfter.toString()).toBe('57000');
  });

  it('desempata pela data usando o id', () => {
    const r = calculateEntries([mov(5, 'INVOICE', '2024-03-10', 10), mov(3, 'INVOICE', '2024-03-10', 20)]);

    expect(r.map((l) => l.movementId)).toEqual([3, 5]);
  });

  it('retorna vazio sem movimentos', () => {
    expect(calculateEntries([])).toEqual([]);
  });
});
