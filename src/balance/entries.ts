import { Prisma } from '@prisma/client';

export interface BalanceMovement {
  id: number;
  movementType: 'INVOICE' | 'REVERSAL';
  invoiceIssueDate: Date;
  movementTotal: Prisma.Decimal;
}

export interface CalculatedEntry {
  movementId: number;
  signedAmount: Prisma.Decimal;
  balanceAfter: Prisma.Decimal;
  sequence: number;
}

export function calculateEntries(movements: BalanceMovement[]): CalculatedEntry[] {
  const sorted = [...movements].sort(
    (a, b) => a.invoiceIssueDate.getTime() - b.invoiceIssueDate.getTime() || a.id - b.id,
  );
  let runningTotal = new Prisma.Decimal(0);
  return sorted.map((m, i) => {
    const signedAmount = m.movementType === 'REVERSAL' ? m.movementTotal.neg() : m.movementTotal;
    runningTotal = runningTotal.plus(signedAmount);
    return { movementId: m.id, signedAmount, balanceAfter: runningTotal, sequence: i + 1 };
  });
}
