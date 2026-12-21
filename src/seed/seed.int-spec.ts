import { PrismaService } from '../prisma/prisma.service';
import { CONTRACTS } from './data';
import { runSeed } from './seed';

describe('Seed interrompido', () => {
  const prisma = new PrismaService();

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

  beforeAll(clean);
  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('completa o estado esperado quando só os contratos de origem existem', async () => {
    await prisma.sourceContract.createMany({
      data: CONTRACTS.map((c) => ({
        contractCode: c.contractCode,
        categoryCode: c.categoryCode,
        regionCode: c.regionCode,
        originalStartDate: c.start,
        originalEndDate: c.end,
        extensionEndDate: c.extension ?? null,
        initialCeiling: c.ceiling,
        addendum1Amount: c.addendum1 ?? null,
        legalNotes: c.notes,
      })),
    });

    await runSeed(prisma);

    const movements = CONTRACTS.reduce((total, c) => total + c.movements.length, 0);
    expect(await prisma.sourceContract.count()).toBe(CONTRACTS.length);
    expect(await prisma.sourceSapInvoice.count()).toBe(movements);
    expect(await prisma.invoiceMovement.count()).toBe(movements);
    expect(await prisma.contract.count()).toBe(CONTRACTS.length);
    expect(await prisma.contractBalance.count()).toBe(CONTRACTS.length);
    expect(await prisma.sourceGedAttachment.count()).toBe(
      CONTRACTS.filter((c) => c.attachment).length + CONTRACTS.length,
    );
    expect(await prisma.contractEvent.count({ where: { source: 'AI' } })).toBe(3);
    expect(await prisma.exception.count()).toBe(12);
    expect(await prisma.pendingItem.count()).toBe(1);
  });
});
