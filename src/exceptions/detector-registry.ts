import { Injectable } from '@nestjs/common';
import { ContractDetector, MovementDetector } from './detector';
import {
  detectInvoiceWithoutMeasurement,
  detectPriceMismatch,
  detectQuantityAboveMeasured,
  detectSlaBelowTarget,
} from './detectors/item';
import { detectInconsistentReversal, detectBalanceOverrun } from './detectors/balance';
import { detectOutOfTerm, detectLateResidual } from './detectors/term';

const movement = (detect: MovementDetector['detect']): MovementDetector => ({
  type: 'MOVEMENT',
  detect,
});

const COMMON_MOVEMENT_DETECTORS: MovementDetector[] = [
  movement(detectPriceMismatch),
  movement(detectSlaBelowTarget),
  movement(detectQuantityAboveMeasured),
  movement(detectInvoiceWithoutMeasurement),
  movement(detectOutOfTerm),
  movement(detectLateResidual),
];

const COMMON_CONTRACT_DETECTORS: ContractDetector[] = [
  {
    type: 'CONTRACT',
    detect: (ctx) => detectBalanceOverrun(ctx.totalCeiling, ctx.movements, ctx.entries),
  },
  {
    type: 'CONTRACT',
    detect: (ctx) => detectInconsistentReversal(ctx.movements),
  },
];

@Injectable()
export class DetectorRegistry {
  private readonly extras = new Map<string, (MovementDetector | ContractDetector)[]>();

  register(categoryCode: string, detector: MovementDetector | ContractDetector): void {
    this.extras.set(categoryCode, [...(this.extras.get(categoryCode) ?? []), detector]);
  }

  detectorsFor(categoryCode: string): {
    movement: MovementDetector[];
    contract: ContractDetector[];
  } {
    const extras = this.extras.get(categoryCode) ?? [];
    return {
      movement: [...COMMON_MOVEMENT_DETECTORS, ...extras.filter((d): d is MovementDetector => d.type === 'MOVEMENT')],
      contract: [...COMMON_CONTRACT_DETECTORS, ...extras.filter((d): d is ContractDetector => d.type === 'CONTRACT')],
    };
  }
}
