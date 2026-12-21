import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { AuditService } from '../exceptions/audit.service';
import { runSeed } from './seed';

describe('Casos de borda: reajuste retroativo e prorrogação sem verba', () => {
  const prisma = new PrismaService();
  const auditService = new AuditService(prisma, new BalanceService(prisma), new DetectorRegistry());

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

  const exceptions = (contractCode: string) =>
    prisma.exception.findMany({ where: { contractCode }, include: { movement: true } });

  const labels = async (contractCode: string): Promise<string[]> =>
    (await exceptions(contractCode)).map((e) => `${e.movement.miroDocNumber}/${e.movement.line}:${e.code}`).sort();

  const active = async (contractCode: string): Promise<string[]> =>
    (await exceptions(contractCode))
      .filter((e) => !e.obsolete)
      .map((e) => `${e.movement.miroDocNumber}/${e.movement.line}:${e.code}`)
      .sort();

  beforeEach(async () => {
    await clean();
    await runSeed(prisma);
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('reajuste retroativo que passa a cobrir abril tira o E1 de uma fatura já auditada', async () => {
    expect(await active('C-002')).toEqual(['MIRO-C002-03/1:E1']);
    const old = await prisma.lpuPrice.findFirstOrThrow({
      where: { contractCode: 'C-002', sourceAddendumNumber: null },
    });
    const newHash = await prisma.lpuPrice.findFirstOrThrow({
      where: { contractCode: 'C-002', sourceAddendumNumber: 'ADITIVO-1' },
    });
    await prisma.lpuPrice.update({ where: { seqId: newHash.seqId }, data: { termStartDate: new Date('2026-04-01') } });
    await prisma.lpuPrice.update({ where: { seqId: old.seqId }, data: { termEndDate: new Date('2026-03-31') } });
    await auditService.audit('C-002');
    expect(await active('C-002')).toEqual([]);
    expect((await exceptions('C-002')).every((e) => e.obsolete)).toBe(true);
  });

  it('reajuste retroativo para baixo gera E1 em faturas antigas que estavam certas', async () => {
    const newHash = await prisma.lpuPrice.findFirstOrThrow({
      where: { contractCode: 'C-002', sourceAddendumNumber: 'ADITIVO-1' },
    });
    await prisma.lpuPrice.update({ where: { seqId: newHash.seqId }, data: { unitPrice: '10.50' } });
    await auditService.audit('C-002');
    const may = (await exceptions('C-002')).filter((e) => !e.obsolete && e.movement.miroDocNumber !== 'MIRO-C002-03');
    expect(may.length).toBeGreaterThan(0);
    expect(may.every((e) => e.code === 'E1' && e.direction === 'ABOVE')).toBe(true);
  });

  it('prorrogação sem verba não aumenta o teto', async () => {
    const contract = await prisma.contract.findUniqueOrThrow({ where: { contractCode: 'C-005' } });
    const balance = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C-005' } });
    expect(balance.totalCeiling.toFixed(2)).toBe(contract.initialCeiling.toFixed(2));
  });

  it('serviço dentro da prorrogação sem verba consome o teto original e estoura com E3', async () => {
    await prisma.contract.update({ where: { contractCode: 'C-005' }, data: { initialCeiling: '20000.00' } });
    await auditService.audit('C-005');
    const labels = await active('C-005');
    expect(labels).toContain('MIRO-C005-04/1:E3');
    expect(labels).not.toContain('MIRO-C005-04/1:E2');
    expect(labels).toContain('MIRO-C005-05/1:E2');
  });
});
