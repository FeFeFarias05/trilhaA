import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from './balance.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('BalanceService', () => {
  const prisma = new PrismaService();
  const service = new BalanceService(prisma);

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

  const movement = (
    miroDocNumber: string,
    invoiceIssueDate: string,
    amount: number,
    movementType: 'INVOICE' | 'REVERSAL' = 'INVOICE',
  ) =>
    prisma.invoiceMovement.create({
      data: {
        miroDocNumber,
        line: 1,
        contractCode: 'C1',
        movementType,
        invoiceIssueDate: utc(invoiceIssueDate),
        invoicedQuantity: 1,
        chargedUnitPrice: amount,
        movementTotal: amount,
      },
    });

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
        initialCeiling: 100000,
      },
    });
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('grava lançamentos, consumido, teto com aditivos aprovados e sobe a versão', async () => {
    const event = (amount: number, status: 'APPROVED' | 'SUGGESTED') =>
      prisma.contractEvent.create({
        data: {
          contractCode: 'C1',
          type: 'FINANCIAL_ADDENDUM',
          amount,
          source: 'STRUCTURED',
          status,
        },
      });
    await event(20000, 'APPROVED');
    await event(5000, 'SUGGESTED');
    await movement('M1', '2024-04-10', 70000);
    await movement('M2', '2024-03-10', 60000);
    await movement('M3', '2024-05-01', 3000, 'REVERSAL');

    const r = await service.consolidate('C1');

    expect(r.totalCeiling.toString()).toBe('120000');
    expect(r.consumed.toString()).toBe('127000');
    expect(r.entries.map((l) => l.sequence)).toEqual([1, 2, 3]);

    const balance = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C1' } });
    expect(balance.totalCeiling.toString()).toBe('120000');
    expect(balance.consumed.toString()).toBe('127000');
    expect(balance.version).toBe(1);

    const balanceEntries = await prisma.balanceEntry.findMany({ orderBy: { sequence: 'asc' } });
    expect(balanceEntries.map((l) => l.balanceAfter.toString())).toEqual(['60000', '130000', '127000']);
    expect(balanceEntries[2].signedAmount.toString()).toBe('-3000');

    await service.consolidate('C1');
    const after = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C1' } });
    expect(after.version).toBe(2);
    expect(await prisma.balanceEntry.count()).toBe(3);
  });

  it('20 chamadas simultâneas terminam sem erro e sem duplicar lançamentos', async () => {
    for (let i = 1; i <= 5; i++) {
      await movement(`M${i}`, `2024-03-${String(i).padStart(2, '0')}`, 1000 * i);
    }

    const results = await Promise.all(Array.from({ length: 20 }, () => service.consolidate('C1')));

    expect(results).toHaveLength(20);
    expect(await prisma.balanceEntry.count()).toBe(5);
    const balance = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C1' } });
    expect(balance.consumed.toString()).toBe('15000');
    expect(balance.version).toBe(20);
  });

  it('fatura atrasada com emissão anterior reordena lançamentos e saldos', async () => {
    await movement('M1', '2024-04-10', 70000);
    await service.consolidate('C1');

    await movement('M2', '2024-03-10', 60000);
    const r = await service.consolidate('C1');

    expect(r.entries.map((l) => [l.sequence, l.balanceAfter.toString()])).toEqual([
      [1, '60000'],
      [2, '130000'],
    ]);
    const balanceEntries = await prisma.balanceEntry.findMany({
      orderBy: { sequence: 'asc' },
      include: { movement: true },
    });
    expect(balanceEntries.map((l) => l.movement.miroDocNumber)).toEqual(['M2', 'M1']);
    expect(balanceEntries.map((l) => l.balanceAfter.toString())).toEqual(['60000', '130000']);
  });

  it('contrato sem movimentos fica com consumido zero', async () => {
    const r = await service.consolidate('C1');

    expect(r.consumed.toString()).toBe('0');
    expect(r.entries).toEqual([]);
  });

  it('lança NotFoundException para contrato inexistente', async () => {
    await expect(service.consolidate('X')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('usa Prisma.Decimal', async () => {
    await movement('M1', '2024-03-10', 10);
    const r = await service.consolidate('C1');
    expect(r.consumed).toBeInstanceOf(Prisma.Decimal);
  });
});
