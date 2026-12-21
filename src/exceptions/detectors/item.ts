import { Prisma } from '@prisma/client';
import { SEVERITY_BY_CODE } from '../severity';
import { ExceptionCode, MovementContext, DetectedException, CalculationMemo, Direction } from '../types';

function compare(
  code: ExceptionCode,
  ctx: MovementContext,
  charged: Prisma.Decimal,
  due: Prisma.Decimal,
  memo: CalculationMemo,
): DetectedException | null {
  if (charged.equals(due)) return null;
  const direction: Direction = charged.gt(due) ? 'ABOVE' : 'BELOW';
  return {
    code,
    severity: SEVERITY_BY_CODE[code],
    movementId: ctx.movement.id,
    direction,
    chargedAmount: charged,
    dueAmount: due,
    difference: charged.minus(due).abs(),
    memo,
  };
}

export function detectPriceMismatch(ctx: MovementContext): DetectedException | null {
  const { movement, measurement, currentPrice } = ctx;
  if (movement.movementType !== 'INVOICE' || !measurement || !currentPrice) return null;
  const charged = movement.chargedUnitPrice;
  const difference = charged.minus(currentPrice).abs();
  return compare('E1', ctx, charged, currentPrice, {
    rule: 'Preço unitário cobrado diferente do preço da LPU vigente na data de execução',
    inputs: {
      chargedUnitPrice: charged.toString(),
      currentPrice: currentPrice.toString(),
    },
    steps: [
      `Preço unitário cobrado: ${charged.toString()}`,
      `Preço vigente da LPU: ${currentPrice.toString()}`,
      `Diferença absoluta: ${difference.toString()}`,
    ],
    result: `Preço unitário cobrado ${charged.gt(currentPrice) ? 'acima' : 'abaixo'} da LPU em ${difference.toString()}`,
  });
}

export function detectSlaBelowTarget(ctx: MovementContext): DetectedException | null {
  const { movement, measurement, currentPrice, rules } = ctx;
  if (movement.movementType !== 'INVOICE' || !measurement || !currentPrice) return null;
  if (!measurement.slaAchievedPct.lt(rules.slaTargetPct)) return null;
  const base = measurement.measuredQuantity.mul(currentPrice);
  const { exact, rounded } = rules.dueAmount(base, measurement.slaAchievedPct);
  const charged = movement.movementTotal;
  return compare('E4', ctx, charged, rounded, {
    rule: 'Valor cobrado diferente do valor devido após desconto proporcional por SLA abaixo da meta',
    inputs: {
      measuredQuantity: measurement.measuredQuantity.toString(),
      currentPrice: currentPrice.toString(),
      slaAchievedPct: measurement.slaAchievedPct.toString(),
      slaTargetPct: rules.slaTargetPct.toString(),
      exactDueAmount: exact.toString(),
      roundedDueAmount: rounded.toFixed(2),
      movementTotal: charged.toFixed(2),
    },
    steps: [
      `Base: ${measurement.measuredQuantity.toString()} x ${currentPrice.toString()} = ${base.toString()}`,
      `Valor devido exato com SLA ${measurement.slaAchievedPct.toString()} e meta ${rules.slaTargetPct.toString()}: ${exact.toString()}`,
      `Valor devido arredondado em centavos: ${rounded.toFixed(2)}`,
      `Valor cobrado no movimento: ${charged.toFixed(2)}`,
      `Diferença absoluta: ${charged.minus(rounded).abs().toFixed(2)}`,
    ],
    result: `Valor cobrado ${charged.gt(rounded) ? 'acima' : 'abaixo'} do devido com SLA abaixo da meta`,
  });
}

export function detectQuantityAboveMeasured(ctx: MovementContext): DetectedException | null {
  const { movement, measurement } = ctx;
  if (movement.movementType !== 'INVOICE' || !measurement) return null;
  if (!movement.invoicedQuantity.gt(measurement.measuredQuantity)) return null;
  const surplus = movement.invoicedQuantity.minus(measurement.measuredQuantity);
  return {
    code: 'E7',
    severity: SEVERITY_BY_CODE.E7,
    movementId: movement.id,
    direction: null,
    chargedAmount: null,
    dueAmount: null,
    difference: null,
    memo: {
      rule: 'Quantidade faturada maior que a quantidade medida no boletim',
      inputs: {
        invoicedQuantity: movement.invoicedQuantity.toString(),
        measuredQuantity: measurement.measuredQuantity.toString(),
      },
      steps: [
        `Quantidade faturada: ${movement.invoicedQuantity.toString()}`,
        `Quantidade medida: ${measurement.measuredQuantity.toString()}`,
        `Excedente: ${surplus.toString()}`,
      ],
      result: `Faturado ${surplus.toString()} acima do medido`,
    },
  };
}

export function detectInvoiceWithoutMeasurement(ctx: MovementContext): DetectedException | null {
  const { movement, measurement } = ctx;
  if (movement.movementType !== 'INVOICE' || measurement) return null;
  return {
    code: 'E5',
    severity: SEVERITY_BY_CODE.E5,
    movementId: movement.id,
    direction: null,
    chargedAmount: null,
    dueAmount: null,
    difference: null,
    memo: {
      rule: 'Fatura sem boletim de medição de referência',
      inputs: { measurementRefId: 'nulo', miroDocNumber: movement.miroDocNumber },
      steps: ['O movimento não referencia nenhum boletim de medição'],
      result: 'Fatura emitida sem boletim de medição',
    },
  };
}
