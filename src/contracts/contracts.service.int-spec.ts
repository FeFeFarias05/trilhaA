import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { runSeed } from '../seed/seed';
import { ContractsService } from './contracts.service';

describe('ContratosService.contexto com o seed', () => {
  const prisma = new PrismaService();
  const service = new ContractsService(prisma);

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
    await prisma.sourceSapInvoice.deleteMany();
    await prisma.sourceFieldMeasurement.deleteMany();
    await prisma.sourceLpuItem.deleteMany();
    await prisma.sourceGedAttachment.deleteMany();
    await prisma.sourceContract.deleteMany();
  };

  beforeAll(async () => {
    await clean();
    await runSeed(prisma);
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('devolve os cinco blocos do contrato da regional', async () => {
    const c = await service.context('C-002', 'Sul');
    expect(c.contract).toMatchObject({ contractCode: 'C-002', regionCode: 'Sul' });
    expect(c.prices.map((p) => [p.unitPrice, p.sourceAddendumNumber])).toEqual([
      ['10.00', null],
      ['11.00', 'ADITIVO-1'],
    ]);
    expect(c.clauses.length).toBeGreaterThan(0);
    expect(c.exceptions.map((e) => e.code)).toContain('E1');
    expect(c.truncated).toEqual([]);
  });

  it('auditor de outra regional, contrato inexistente e código inválido viram 404', async () => {
    await expect(service.context('C-002', 'Nordeste')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.context('C-999')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.context('C 002; drop')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('gestor vê qualquer regional', async () => {
    expect((await service.context('C-007')).contract.regionCode).toBe('Sudeste');
  });

  it('encerramento aprovado define o fim efetivo e só eventos aprovados entram', async () => {
    const c = await service.context('C-007');
    expect(c.contract.effectiveEndDate).toBe('2026-06-30');
    expect(c.events.map((e) => e.type)).toEqual(['EARLY_TERMINATION']);
    const suggested = await prisma.contractEvent.create({
      data: {
        contractCode: 'C-007',
        type: 'EXTENSION',
        source: 'AI',
        status: 'SUGGESTED',
        endDate: new Date('2027-12-31'),
      },
    });
    expect((await service.context('C-007')).events).toHaveLength(1);
    await prisma.contractEvent.delete({ where: { id: suggested.id } });
  });

  it('saldo igual ao guardado pelo serviço de saldo', async () => {
    const c = await service.context('C-002');
    const s = await prisma.contractBalance.findUnique({ where: { contractCode: 'C-002' } });
    expect(c.contract.balance?.consumed).toBe(s ? s.consumed.toFixed(2) : undefined);
  });
});
