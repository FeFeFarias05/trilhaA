import { Prisma } from '@prisma/client';
import { roundCents } from './money';

export interface CategoryRules {
  slaTargetPct: Prisma.Decimal;
  residualPeriodDays: number;
  dueAmount(base: Prisma.Decimal, slaPct: Prisma.Decimal): { exact: Prisma.Decimal; rounded: Prisma.Decimal };
}

type Discount = (base: Prisma.Decimal, slaPct: Prisma.Decimal, target: Prisma.Decimal) => Prisma.Decimal;
type Rounding = (amount: Prisma.Decimal) => Prisma.Decimal;

const discounts: Record<string, Discount> = {
  PROPORTIONAL: (base, slaPct, target) => base.mul(Prisma.Decimal.max(0, Prisma.Decimal.min(1, slaPct.div(target)))),
};

const roundings: Record<string, Rounding> = {
  HALF_UP: roundCents,
};

function lookup<T>(map: Record<string, T>, name: string, type: string): T {
  if (!Object.prototype.hasOwnProperty.call(map, name)) {
    throw new Error(`${type} desconhecida: ${name}`);
  }
  return map[name];
}

export function resolveRules(config: {
  slaTargetPct: Prisma.Decimal;
  slaDiscountRule: string;
  roundingRule: string;
  residualPeriodDays: number;
}): CategoryRules {
  if (!config.slaTargetPct.greaterThan(0)) {
    throw new Error(`Meta de SLA deve ser maior que zero: ${config.slaTargetPct.toString()}`);
  }
  const discount = lookup(discounts, config.slaDiscountRule, 'Regra de desconto de SLA');
  const round = lookup(roundings, config.roundingRule, 'Regra de arredondamento');
  return {
    slaTargetPct: config.slaTargetPct,
    residualPeriodDays: config.residualPeriodDays,
    dueAmount(base, slaPct) {
      const exact = discount(base, slaPct, config.slaTargetPct);
      return { exact, rounded: round(exact) };
    },
  };
}
