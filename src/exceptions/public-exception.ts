import { Exception, Prisma } from '@prisma/client';

export const money = (v: Prisma.Decimal | null): string | null =>
  v === null ? null : v.decimalPlaces() <= 2 ? v.toFixed(2) : v.toString();

export const publicException = (e: Exception & { contract: { regionCode: string } }) => ({
  id: e.id,
  contractCode: e.contractCode,
  regionCode: e.contract.regionCode,
  movementId: e.movementId,
  code: e.code,
  severity: e.severity,
  direction: e.direction,
  chargedAmount: money(e.chargedAmount),
  dueAmount: money(e.dueAmount),
  difference: money(e.difference),
  status: e.status,
  obsolete: e.obsolete,
  calculationMemo: e.calculationMemo,
});
