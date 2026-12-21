import { ContractContext, ContractDetector, MovementDetector } from './detector';
import { MovementContext, DetectedException } from './types';

export function runDetectors(
  contexts: MovementContext[],
  contractCtx: ContractContext,
  detectors: { movement: MovementDetector[]; contract: ContractDetector[] },
): DetectedException[] {
  const exceptions: DetectedException[] = [];
  for (const ctx of contexts) {
    for (const detector of detectors.movement) {
      const hit = detector.detect(ctx);
      if (hit) exceptions.push(hit);
    }
  }
  for (const detector of detectors.contract) exceptions.push(...detector.detect(contractCtx));
  return exceptions;
}
