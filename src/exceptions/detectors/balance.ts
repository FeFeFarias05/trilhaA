import { Prisma } from '@prisma/client';
import { CalculatedEntry } from '../../balance/entries';
import { SEVERITY_BY_CODE } from '../severity';
import { DetectedException, InvoiceMovementData } from '../types';

const iso = (date: Date): string => date.toISOString().slice(0, 10);

export function detectBalanceOverrun(
  totalCeiling: Prisma.Decimal,
  movements: InvoiceMovementData[],
  entries: CalculatedEntry[],
): DetectedException[] {
  const byId = new Map(movements.map((m) => [m.id, m]));
  const result: DetectedException[] = [];
  for (const entry of [...entries].sort((a, b) => a.sequence - b.sequence)) {
    const movement = byId.get(entry.movementId);
    if (!movement || movement.movementType !== 'INVOICE') continue;
    if (!entry.balanceAfter.greaterThan(totalCeiling)) continue;
    const excess = entry.balanceAfter.minus(totalCeiling);
    result.push({
      code: 'E3',
      severity: SEVERITY_BY_CODE.E3,
      movementId: movement.id,
      direction: 'ABOVE',
      chargedAmount: movement.movementTotal,
      dueAmount: null,
      difference: excess,
      memo: {
        rule: 'Saldo contratual acumulado acima do teto total do contrato',
        inputs: {
          totalCeiling: totalCeiling.toFixed(2),
          balanceAfter: entry.balanceAfter.toFixed(2),
          sequence: String(entry.sequence),
          invoiceIssueDate: iso(movement.invoiceIssueDate),
          movementTotal: movement.movementTotal.toFixed(2),
        },
        steps: [
          `Saldo acumulado após a nota (ordem ${entry.sequence}): ${entry.balanceAfter.toFixed(2)}`,
          `Teto total do contrato: ${totalCeiling.toFixed(2)}`,
          `Excesso sobre o teto: ${excess.toFixed(2)}`,
        ],
        result: `Saldo excede o teto em ${excess.toFixed(2)}`,
      },
    });
  }
  return result;
}

export function detectInconsistentReversal(movements: InvoiceMovementData[]): DetectedException[] {
  const groups = new Map<string, InvoiceMovementData[]>();
  for (const m of movements) {
    const key = JSON.stringify([m.contractCode, m.miroDocNumber]);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const sum = (list: InvoiceMovementData[]): Prisma.Decimal =>
    list.reduce((acc, m) => acc.plus(m.movementTotal), new Prisma.Decimal(0));
  const result: DetectedException[] = [];
  for (const group of groups.values()) {
    const invoices = group.filter((m) => m.movementType === 'INVOICE');
    const reversals = group.filter((m) => m.movementType === 'REVERSAL');
    const invoicesTotal = sum(invoices);
    const reversalsTotal = sum(reversals);
    const withoutInvoice = invoices.length === 0;
    if (!withoutInvoice && !reversalsTotal.greaterThan(invoicesTotal)) continue;
    const reason = withoutInvoice
      ? 'sem fatura original no documento'
      : 'estornos somam mais que as faturas do documento';
    for (const reversal of reversals) {
      const difference = withoutInvoice ? reversal.movementTotal : reversalsTotal.minus(invoicesTotal);
      result.push({
        code: 'E6',
        severity: SEVERITY_BY_CODE.E6,
        movementId: reversal.id,
        direction: null,
        chargedAmount: reversal.movementTotal,
        dueAmount: invoicesTotal,
        difference,
        memo: {
          rule: 'Estorno inconsistente com as faturas do mesmo documento e contrato',
          inputs: {
            miroDocNumber: reversal.miroDocNumber,
            contractCode: reversal.contractCode,
            invoicesTotal: invoicesTotal.toFixed(2),
            reversalsTotal: reversalsTotal.toFixed(2),
            reason,
          },
          steps: [
            `Soma das faturas do documento: ${invoicesTotal.toFixed(2)}`,
            `Soma dos estornos do documento: ${reversalsTotal.toFixed(2)}`,
            `Motivo: ${reason}`,
          ],
          result: `Estorno inconsistente: ${reason}`,
        },
      });
    }
  }
  return result.sort((a, b) => a.movementId - b.movementId);
}
