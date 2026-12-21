import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { DetectorRegistry } from './detector-registry';
import { AuditService } from './audit.service';
import { lockContracts } from '../prisma/locks';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('AuditService', () => {
  const prisma = new PrismaService();
  const registry = new DetectorRegistry();
  const service = new AuditService(prisma, new BalanceService(prisma), registry);

  const clean = async (): Promise<void> => {
    await prisma.exceptionDecision.deleteMany();
    await prisma.pendingItem.deleteMany();
    await prisma.exception.deleteMany();
    await prisma.balanceEntry.deleteMany();
    await prisma.invoiceMovement.deleteMany();
    await prisma.contractBalance.deleteMany();
    await prisma.measurement.deleteMany();
    await prisma.lpuPrice.deleteMany();
    await prisma.suggestionDecision.deleteMany();
    await prisma.contractEvent.deleteMany();
    await prisma.documentExtraction.deleteMany();
    await prisma.clause.deleteMany();
    await prisma.gedDocument.deleteMany();
    await prisma.contract.deleteMany();
    await prisma.category.deleteMany();
  };

  const measurement = (measurementId: string, serviceItemCode: string) =>
    prisma.measurement.create({
      data: {
        measurementId,
        contractCode: 'C1',
        serviceItemCode,
        serviceDate: utc('2024-03-10'),
        fieldApprovalDate: utc('2024-03-11'),
        measuredQuantity: 10,
        slaAchievedPct: 100,
      },
    });

  const invoice = (miroDocNumber: string, measurementRefId: string, unitPrice: number) =>
    prisma.invoiceMovement.create({
      data: {
        miroDocNumber,
        line: 1,
        contractCode: 'C1',
        measurementRefId,
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 10,
        chargedUnitPrice: unitPrice,
        movementTotal: unitPrice * 10,
      },
    });

  const persisted = () =>
    prisma.exception.findMany({ where: { contractCode: 'C1' }, orderBy: [{ movementId: 'asc' }, { code: 'asc' }] });

  beforeEach(async () => {
    await clean();
    await prisma.category.create({ data: { categoryCode: 'LIMPEZA', categoryName: 'Limpeza' } });
    await prisma.contract.create({
      data: {
        contractCode: 'C1',
        categoryCode: 'LIMPEZA',
        regionCode: 'SUL',
        startDate: utc('2024-01-01'),
        originalEndDate: utc('2024-12-31'),
        initialCeiling: 100,
      },
    });
    await prisma.lpuPrice.create({
      data: { seqId: 1, contractCode: 'C1', serviceItemCode: 'I1', unitPrice: 10, termStartDate: utc('2024-01-01') },
    });
    await measurement('B1', 'I1');
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('grava estouro e preço divergente com gravidade', async () => {
    await invoice('D1', 'B1', 12);
    const result = await service.audit('C1');
    expect(result.pendingItems).toEqual([]);
    expect(result.exceptions.map((e) => e.code).sort()).toEqual(['E1', 'E3']);
    const rows = await persisted();
    expect(rows.map((l) => [l.code, l.severity, l.status])).toEqual([
      ['E1', 'MEDIUM', 'OPEN'],
      ['E3', 'HIGH', 'OPEN'],
    ]);
  });

  it('reauditar não duplica', async () => {
    await invoice('D1', 'B1', 12);
    await service.audit('C1');
    const first = await persisted();
    await service.audit('C1');
    await service.audit('C1');
    expect(await persisted()).toEqual(first);
  });

  it('preserva exceção aprovada', async () => {
    await invoice('D1', 'B1', 12);
    await service.audit('C1');
    const e1 = (await persisted()).find((l) => l.code === 'E1')!;
    await prisma.exception.update({ where: { id: e1.id }, data: { status: 'APPROVED', difference: 99 } });
    await service.audit('C1');
    const after = await prisma.exception.findUniqueOrThrow({ where: { id: e1.id } });
    expect(after.status).toBe('APPROVED');
    expect(after.difference?.toFixed(2)).toBe('99.00');
  });

  it('remove exceção aberta que deixou de valer', async () => {
    const mov = await invoice('D1', 'B1', 12);
    await service.audit('C1');
    expect(await persisted()).toHaveLength(2);
    await prisma.invoiceMovement.update({
      where: { id: mov.id },
      data: { chargedUnitPrice: 10, movementTotal: 100 },
    });
    await service.audit('C1');
    expect(await persisted()).toEqual([]);
  });

  it('boletim sem preço vigente vira pendência', async () => {
    await measurement('B2', 'I2');
    const mov = await invoice('D2', 'B2', 5);
    const result = await service.audit('C1');
    expect(result.pendingItems).toEqual([{ movementId: mov.id, reason: 'NO_PRICE_IN_FORCE' }]);
    expect(result.exceptions.filter((e) => e.movementId === mov.id)).toEqual([]);
    expect(await prisma.exception.count({ where: { movementId: mov.id } })).toBe(0);
  });

  it('grava pendência sem exceção, não duplica, remove com preço e preserva outro contrato', async () => {
    await prisma.category.create({ data: { categoryCode: 'OUTRA', categoryName: 'Outra' } });
    await prisma.contract.create({
      data: {
        contractCode: 'C2',
        categoryCode: 'OUTRA',
        regionCode: 'NORTE',
        startDate: utc('2024-01-01'),
        originalEndDate: utc('2024-12-31'),
        initialCeiling: 100,
      },
    });
    await prisma.measurement.create({
      data: {
        measurementId: 'B9',
        contractCode: 'C2',
        serviceItemCode: 'I9',
        serviceDate: utc('2024-03-10'),
        fieldApprovalDate: utc('2024-03-11'),
        measuredQuantity: 10,
        slaAchievedPct: 100,
      },
    });
    const another = await prisma.invoiceMovement.create({
      data: {
        miroDocNumber: 'D9',
        line: 1,
        contractCode: 'C2',
        measurementRefId: 'B9',
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 10,
        chargedUnitPrice: 5,
        movementTotal: 50,
      },
    });
    await prisma.pendingItem.create({
      data: { contractCode: 'C2', movementId: another.id, reason: 'NO_PRICE_IN_FORCE' },
    });
    await measurement('B2', 'I2');
    const mov = await invoice('D2', 'B2', 5);
    await service.audit('C1');
    await service.audit('C1');
    const pendingItems = () => prisma.pendingItem.findMany({ where: { contractCode: 'C1' } });
    expect((await pendingItems()).map((p) => [p.movementId, p.reason])).toEqual([[mov.id, 'NO_PRICE_IN_FORCE']]);
    expect(await prisma.exception.count({ where: { movementId: mov.id } })).toBe(0);
    await prisma.lpuPrice.create({
      data: { seqId: 2, contractCode: 'C1', serviceItemCode: 'I2', unitPrice: 5, termStartDate: utc('2024-01-01') },
    });
    await service.audit('C1');
    expect(await pendingItems()).toEqual([]);
    expect(await prisma.pendingItem.count({ where: { contractCode: 'C2' } })).toBe(1);
  });

  it('lista pendências por contrato e regional na ordem', async () => {
    await measurement('B2', 'I2');
    await measurement('B3', 'I3');
    const m3 = await invoice('D3', 'B3', 5);
    const m2 = await invoice('D2', 'B2', 5);
    await service.audit('C1');
    const all = await service.listPendingItems({});
    expect(all.map((p) => p.movementId)).toEqual([m3.id, m2.id].sort((a, b) => a - b));
    expect(all[0]).toMatchObject({ contractCode: 'C1', reason: 'NO_PRICE_IN_FORCE', movement: { line: 1 } });
    expect(all.every((p) => p.contract.regionCode === 'SUL')).toBe(true);
    expect(await service.listPendingItems({ contractCode: 'C1' })).toHaveLength(2);
    expect(await service.listPendingItems({ contractCode: 'ZZ' })).toEqual([]);
    expect(await service.listPendingItems({ regionCode: 'SUL' })).toHaveLength(2);
    expect(await service.listPendingItems({ regionCode: 'NORTE' })).toEqual([]);
  });

  it('contrato desconhecido lança NotFoundException sem ecoar a entrada', async () => {
    await expect(service.audit('X<script>')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.audit('X<script>')).rejects.toThrow('contrato não encontrado');
  });

  it('contrato de outra regional lança o mesmo NotFoundException e não grava', async () => {
    await expect(service.audit('X')).rejects.toThrow('contrato não encontrado');
    await expect(service.audit('C1', 'NORTE')).rejects.toThrow('contrato não encontrado');
    expect(await persisted()).toEqual([]);
    await expect(service.audit('C1', 'SUL')).resolves.toBeDefined();
  });

  it('persiste a memória de cálculo', async () => {
    await invoice('D1', 'B1', 12);
    await service.audit('C1');
    const e1 = (await persisted()).find((l) => l.code === 'E1')!;
    const memo = e1.calculationMemo as { rule: string; inputs: Record<string, string> };
    expect(memo.rule).toContain('Preço unitário cobrado diferente');
    expect(memo.inputs.chargedUnitPrice).toBe('12');
    expect(memo.inputs.currentPrice).toBe('10');
  });

  it('persiste e lê de volta valores com quatro casas decimais', async () => {
    await prisma.lpuPrice.create({
      data: {
        seqId: 3,
        contractCode: 'C1',
        serviceItemCode: 'I3',
        unitPrice: '10.1234',
        termStartDate: utc('2024-01-01'),
      },
    });
    await measurement('B3', 'I3');
    await prisma.invoiceMovement.create({
      data: {
        miroDocNumber: 'D3',
        line: 1,
        contractCode: 'C1',
        measurementRefId: 'B3',
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 10,
        chargedUnitPrice: '10.1239',
        movementTotal: '50',
      },
    });
    await service.audit('C1');
    const e1 = (await persisted()).find((l) => l.code === 'E1')!;
    expect(e1.chargedAmount?.toString()).toBe('10.1239');
    expect(e1.dueAmount?.toString()).toBe('10.1234');
    expect(e1.difference?.toString()).toBe('0.0005');
    expect(e1.direction).toBe('ABOVE');
  });

  it('cinco auditorias concorrentes do mesmo contrato não falham nem duplicam', async () => {
    await invoice('D1', 'B1', 12);
    await service.audit('C1');
    const expected = (await persisted()).map((l) => [l.movementId, l.code]);
    await Promise.all(Array.from({ length: 5 }, () => service.audit('C1')));
    const rows = await persisted();
    expect(rows.map((l) => [l.movementId, l.code])).toEqual(expected);
  });

  it('concorrentes a partir de um contrato nunca auditado não falham', async () => {
    await invoice('D1', 'B1', 12);
    await Promise.all(Array.from({ length: 5 }, () => service.audit('C1')));
    expect(await persisted()).toHaveLength(2);
  });

  const holdLock = async () => {
    let release = (): void => undefined;
    const released = new Promise<void>((r) => (release = r));
    let acquired = (): void => undefined;
    const locked = new Promise<void>((r) => (acquired = r));
    const done = prisma.$transaction(
      async (tx) => {
        await lockContracts(tx, ['C1']);
        acquired();
        await released;
      },
      { timeout: 15000 },
    );
    await locked;
    return { release, done };
  };

  it('auditoria que esperava a trava lê o estado gravado depois, sem sobrescrever o mais novo', async () => {
    await invoice('D1', 'B1', 12);
    const lock = await holdLock();
    const first = service.audit('C1');
    await new Promise((r) => setTimeout(r, 200));
    await prisma.contractEvent.create({
      data: { contractCode: 'C1', type: 'FINANCIAL_ADDENDUM', amount: 50, source: 'AI', status: 'APPROVED' },
    });
    const second = service.audit('C1');
    lock.release();
    await lock.done;
    const [a, b] = await Promise.all([first, second]);
    expect(a.exceptions.map((e) => e.code)).toEqual(['E1']);
    expect(b.exceptions.map((e) => e.code)).toEqual(['E1']);
    expect((await persisted()).map((l) => l.code)).toEqual(['E1']);
  });

  it('duas faturas que juntas passam o teto: só uma consome e a outra gera E3', async () => {
    await invoice('D1', 'B1', 6);
    const second = await invoice('D2', 'B1', 6);
    await Promise.all([service.audit('C1'), service.audit('C1')]);
    const e3 = (await persisted()).filter((l) => l.code === 'E3');
    expect(e3.map((l) => l.movementId)).toEqual([second.id]);
  });

  it('lista com filtro regional pela relação e ordem por gravidade, movimento e código', async () => {
    const m1 = await invoice('D1', 'B1', 12);
    const m2 = await invoice('D2', 'B1', 12);
    await prisma.contract.create({
      data: {
        contractCode: 'C2',
        categoryCode: 'LIMPEZA',
        regionCode: 'NORTE',
        startDate: utc('2024-01-01'),
        originalEndDate: utc('2024-12-31'),
        initialCeiling: 100000,
      },
    });
    const m3 = await prisma.invoiceMovement.create({
      data: {
        miroDocNumber: 'D9',
        line: 1,
        contractCode: 'C2',
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 1,
        chargedUnitPrice: 1,
        movementTotal: 1,
      },
    });
    await service.audit('C1');
    await service.audit('C2');

    const south = await service.list({ regionCode: 'SUL' });
    expect(south.map((e) => [e.movementId, e.code])).toEqual([
      [m1.id, 'E3'],
      [m2.id, 'E3'],
      [m1.id, 'E1'],
      [m2.id, 'E1'],
    ]);
    expect(south.every((e) => e.contract.regionCode === 'SUL')).toBe(true);
    const north = await service.list({ regionCode: 'NORTE' });
    expect(north.map((e) => [e.movementId, e.code])).toEqual([[m3.id, 'E5']]);
    const all = await service.list({});
    expect(all.map((e) => e.severity)).toEqual(['HIGH', 'HIGH', 'MEDIUM', 'MEDIUM', 'LOW']);
    expect(north[0].contract.regionCode).toBe('NORTE');
    expect(all.map((e) => e.contract.regionCode).sort()).toEqual(['NORTE', 'SUL', 'SUL', 'SUL', 'SUL']);
    expect(await service.list({ contractCode: 'C2' })).toHaveLength(1);
  });

  it('executa o detector extra registrado só para a categoria do contrato', async () => {
    registry.register('ESPECIAL', {
      type: 'MOVEMENT',
      detect: (ctx) => ({
        code: 'E5',
        severity: 'HIGH',
        movementId: ctx.movement.id,
        direction: null,
        chargedAmount: null,
        dueAmount: null,
        difference: null,
        memo: { rule: 'extra', inputs: {}, steps: [], result: 'extra' },
      }),
    });
    await prisma.category.create({ data: { categoryCode: 'ESPECIAL', categoryName: 'Especial' } });
    await prisma.contract.create({
      data: {
        contractCode: 'C2',
        categoryCode: 'ESPECIAL',
        regionCode: 'SUL',
        startDate: utc('2024-01-01'),
        originalEndDate: utc('2024-12-31'),
        initialCeiling: 100000,
      },
    });
    await prisma.invoiceMovement.create({
      data: {
        miroDocNumber: 'D9',
        line: 1,
        contractCode: 'C2',
        measurementRefId: null,
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 1,
        chargedUnitPrice: 1,
        movementTotal: 1,
      },
    });
    await invoice('D1', 'B1', 10);
    const special = await service.audit('C2');
    const common = await service.audit('C1');
    expect(special.exceptions.map((e) => e.memo.rule)).toContain('extra');
    expect(common.exceptions.map((e) => e.memo.rule)).not.toContain('extra');
  });
});
