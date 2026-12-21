import { Prisma } from '@prisma/client';
import { CategoryRules } from '../domain/category-rules';
import { evaluateTerm } from '../term/term';

export type ExceptionCode = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6' | 'E7' | 'E8';
export type Severity = 'HIGH' | 'MEDIUM' | 'LOW';
export type Direction = 'ABOVE' | 'BELOW';

export interface CalculationMemo {
  rule: string;
  inputs: Record<string, string>;
  steps: string[];
  result: string;
}

export interface DetectedException {
  code: ExceptionCode;
  severity: Severity;
  movementId: number;
  direction: Direction | null;
  chargedAmount: Prisma.Decimal | null;
  dueAmount: Prisma.Decimal | null;
  difference: Prisma.Decimal | null;
  memo: CalculationMemo;
}

export interface InvoiceMovementData {
  id: number;
  miroDocNumber: string;
  contractCode: string;
  measurementRefId: string | null;
  movementType: 'INVOICE' | 'REVERSAL';
  invoiceIssueDate: Date;
  invoicedQuantity: Prisma.Decimal;
  chargedUnitPrice: Prisma.Decimal;
  movementTotal: Prisma.Decimal;
}

export interface MeasurementData {
  measurementId: string;
  serviceItemCode: string;
  serviceDate: Date;
  measuredQuantity: Prisma.Decimal;
  slaAchievedPct: Prisma.Decimal;
}

export interface MovementContext {
  movement: InvoiceMovementData;
  measurement: MeasurementData | null;
  currentPrice: Prisma.Decimal | null;
  rules: CategoryRules;
  termWindow: Parameters<typeof evaluateTerm>[0];
  cutoff: Date | null;
}
