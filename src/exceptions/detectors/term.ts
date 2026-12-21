import { evaluateTerm } from '../../term/term';
import { SEVERITY_BY_CODE } from '../severity';
import { MovementContext, DetectedException } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

const iso = (date: Date): string => date.toISOString().slice(0, 10);

const REASON_DESCRIPTION = {
  BEFORE_START: 'a execução ocorreu antes do início da vigência do contrato',
  AFTER_END: 'a execução ocorreu após o fim da vigência do contrato',
  SUSPENDED: 'a execução ocorreu durante uma suspensão aprovada do contrato',
  AFTER_CUTOFF: 'a execução ocorreu após o encerramento antecipado do contrato',
} as const;

export function detectOutOfTerm(ctx: MovementContext): DetectedException | null {
  const { movement, measurement, termWindow } = ctx;
  if (movement.movementType !== 'INVOICE' || !measurement) return null;
  const evaluation = evaluateTerm(termWindow, measurement.serviceDate);
  if (evaluation.inForce) return null;
  const description = REASON_DESCRIPTION[evaluation.reason];
  return {
    code: 'E2',
    severity: SEVERITY_BY_CODE.E2,
    movementId: movement.id,
    direction: null,
    chargedAmount: movement.movementTotal,
    dueAmount: null,
    difference: null,
    memo: {
      rule: 'Serviço executado fora da vigência do contrato',
      inputs: {
        reason: evaluation.reason,
        serviceDate: iso(measurement.serviceDate),
        measurementId: measurement.measurementId,
      },
      steps: [
        `Data de execução do serviço: ${iso(measurement.serviceDate)}`,
        `Avaliação da vigência do contrato: ${description}`,
      ],
      result: `Serviço fora da vigência: ${description}`,
    },
  };
}

export function detectLateResidual(ctx: MovementContext): DetectedException | null {
  const { movement, measurement, cutoff, rules } = ctx;
  const residualPeriodDays = rules.residualPeriodDays;
  if (movement.movementType !== 'INVOICE' || !measurement || !cutoff) return null;
  if (measurement.serviceDate.getTime() > cutoff.getTime()) return null;
  const limit = new Date(cutoff.getTime() + residualPeriodDays * DAY_MS);
  if (movement.invoiceIssueDate.getTime() <= limit.getTime()) return null;
  return {
    code: 'E8',
    severity: SEVERITY_BY_CODE.E8,
    movementId: movement.id,
    direction: null,
    chargedAmount: movement.movementTotal,
    dueAmount: null,
    difference: null,
    memo: {
      rule: 'Faturamento residual emitido após o prazo contado do encerramento antecipado',
      inputs: {
        cutoff: iso(cutoff),
        residualPeriodDays: String(residualPeriodDays),
        residualLimit: iso(limit),
        invoiceIssueDate: iso(movement.invoiceIssueDate),
        serviceDate: iso(measurement.serviceDate),
      },
      steps: [
        `Data de corte do encerramento antecipado: ${iso(cutoff)}`,
        `Prazo residual: ${residualPeriodDays} dias corridos, limite em ${iso(limit)}`,
        `Data de emissão da nota fiscal: ${iso(movement.invoiceIssueDate)}`,
      ],
      result: `Nota emitida em ${iso(movement.invoiceIssueDate)}, após o limite residual de ${iso(limit)}`,
    },
  };
}
