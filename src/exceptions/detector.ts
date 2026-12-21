import { Prisma } from '@prisma/client';
import { CalculatedEntry } from '../balance/entries';
import { MovementContext, DetectedException, InvoiceMovementData } from './types';

export interface ContractContext {
  totalCeiling: Prisma.Decimal;
  movements: InvoiceMovementData[];
  entries: CalculatedEntry[];
}

export interface MovementDetector {
  type: 'MOVEMENT';
  detect(ctx: MovementContext): DetectedException | null;
}

export interface ContractDetector {
  type: 'CONTRACT';
  detect(ctx: ContractContext): DetectedException[];
}
