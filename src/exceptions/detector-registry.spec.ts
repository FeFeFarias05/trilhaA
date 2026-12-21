import { Prisma } from '@prisma/client';
import { resolveRules } from '../domain/category-rules';
import { ContractContext, ContractDetector, MovementDetector } from './detector';
import { runDetectors } from './run-detectors';
import { DetectorRegistry } from './detector-registry';
import { MovementContext, DetectedException } from './types';

const D = (v: number) => new Prisma.Decimal(v);

const movement = (id: number, type: 'INVOICE' | 'REVERSAL' = 'INVOICE') => ({
  id,
  miroDocNumber: `MIRO-${id}`,
  contractCode: 'C1',
  measurementRefId: null,
  movementType: type,
  invoiceIssueDate: new Date('2025-01-10'),
  invoicedQuantity: D(1),
  chargedUnitPrice: D(1),
  movementTotal: D(1),
});

const movementCtx = (id: number): MovementContext => ({
  movement: movement(id),
  measurement: null,
  currentPrice: null,
  rules: resolveRules({
    slaTargetPct: D(98),
    slaDiscountRule: 'PROPORTIONAL',
    roundingRule: 'HALF_UP',
    residualPeriodDays: 90,
  }),
  termWindow: {
    startDate: new Date('2024-01-01'),
    originalEndDate: new Date('2030-01-01'),
    events: [],
  },
  cutoff: null,
});

const contractCtx: ContractContext = {
  totalCeiling: D(1000),
  movements: [],
  entries: [],
};

const exception = (movementId: number): DetectedException => ({
  code: 'E5',
  severity: 'HIGH',
  movementId,
  direction: null,
  chargedAmount: null,
  dueAmount: null,
  difference: null,
  memo: { rule: 'fake', inputs: {}, steps: [], result: 'fake' },
});

const extraMovement: MovementDetector = {
  type: 'MOVEMENT',
  detect: (ctx) => exception(ctx.movement.id),
};
const extraContract: ContractDetector = {
  type: 'CONTRACT',
  detect: () => [exception(99)],
};

describe('DetectorRegistry', () => {
  it('categoria sem extras recebe só os 8 comuns', () => {
    const d = new DetectorRegistry().detectorsFor('LIMPEZA');
    expect(d.movement).toHaveLength(6);
    expect(d.contract).toHaveLength(2);
  });

  it('categoria com extras recebe os 8 comuns e depois os extras', () => {
    const registry = new DetectorRegistry();
    const commons = registry.detectorsFor('X');
    registry.register('A', extraMovement);
    registry.register('A', extraContract);
    const d = registry.detectorsFor('A');
    expect(d.movement).toHaveLength(7);
    expect(d.contract).toHaveLength(3);
    expect(d.movement.slice(0, 6)).toEqual(commons.movement);
    expect(d.contract.slice(0, 2)).toEqual(commons.contract);
    expect(d.movement[6]).toBe(extraMovement);
    expect(d.contract[2]).toBe(extraContract);
  });

  it('extra de uma categoria não aparece em outra', () => {
    const registry = new DetectorRegistry();
    registry.register('A', extraMovement);
    registry.register('A', extraContract);
    const b = registry.detectorsFor('B');
    expect(b.movement).not.toContain(extraMovement);
    expect(b.contract).not.toContain(extraContract);
    expect(b.movement).toHaveLength(6);
    expect(b.contract).toHaveLength(2);
  });
});

describe('runDetectors', () => {
  it('junta as exceções dos extras depois das dos comuns, movimentos antes de contrato', () => {
    const commonMovement: MovementDetector = {
      type: 'MOVEMENT',
      detect: (ctx) => ({ ...exception(ctx.movement.id), code: 'E1' }),
    };
    const commonContract: ContractDetector = {
      type: 'CONTRACT',
      detect: () => [{ ...exception(98), code: 'E3' }],
    };
    const r = runDetectors([movementCtx(1), movementCtx(2)], contractCtx, {
      movement: [commonMovement, extraMovement],
      contract: [commonContract, extraContract],
    });
    expect(r.map((e) => `${e.movementId}:${e.code}`)).toEqual(['1:E1', '1:E5', '2:E1', '2:E5', '98:E3', '99:E5']);
  });

  it('ignora detectores de movimento que não detectam nada', () => {
    const nullDetector: MovementDetector = { type: 'MOVEMENT', detect: () => null };
    expect(
      runDetectors([movementCtx(1)], contractCtx, {
        movement: [nullDetector],
        contract: [],
      }),
    ).toEqual([]);
  });
});
