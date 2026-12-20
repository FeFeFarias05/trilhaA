import { Prisma } from '@prisma/client';

export function arredondarCentavos(valor: Prisma.Decimal): Prisma.Decimal {
  return valor.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
