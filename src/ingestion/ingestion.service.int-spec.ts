import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IngestionService } from './ingestion.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('IngestionService', () => {
  const prisma = new PrismaService();
  const service = new IngestionService(prisma);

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

  const sourceContract = (overrides: Partial<Prisma.SourceContractCreateInput> = {}) =>
    prisma.sourceContract.create({
      data: {
        contractCode: 'C1',
        categoryCode: 'LIMPEZA',
        regionCode: 'SUL',
        originalStartDate: '01/01/2024',
        originalEndDate: '31/12/2024',
        initialCeiling: 100000,
        ...overrides,
      },
    });

  beforeEach(clean);
  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('gera contrato e eventos estruturados de aditivo e prorrogação', async () => {
    await sourceContract({
      addendum1Amount: 20000,
      addendum2Amount: 0,
      extensionEndDate: '30/06/2025',
    });

    await service.ingest();

    const contract = await prisma.contract.findUniqueOrThrow({ where: { contractCode: 'C1' } });
    expect(contract.startDate).toEqual(utc('2024-01-01'));
    expect(contract.originalEndDate).toEqual(utc('2024-12-31'));
    const events = await prisma.contractEvent.findMany({ orderBy: { type: 'asc' } });
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.type)).toEqual(['FINANCIAL_ADDENDUM', 'EXTENSION']);
    expect(events.every((e) => e.source === 'STRUCTURED' && e.status === 'APPROVED')).toBe(true);
    expect(events[0].amount?.toString()).toBe('20000');
    expect(events[1].endDate).toEqual(utc('2025-06-30'));
  });

  it('cria categoria inexistente com padrões e não altera a existente', async () => {
    await prisma.category.create({
      data: { categoryCode: 'VIGILANCIA', categoryName: 'Vigilância', slaTargetPct: 95 },
    });
    await sourceContract();
    await sourceContract({ contractCode: 'C2', categoryCode: 'VIGILANCIA' });

    await service.ingest();

    const created = await prisma.category.findUniqueOrThrow({ where: { categoryCode: 'LIMPEZA' } });
    expect(created.slaTargetPct.toString()).toBe('98');
    expect(created.slaDiscountRule).toBe('PROPORTIONAL');
    expect(created.roundingRule).toBe('HALF_UP');
    expect(created.residualPeriodDays).toBe(90);
    const existing = await prisma.category.findUniqueOrThrow({ where: { categoryCode: 'VIGILANCIA' } });
    expect(existing.slaTargetPct.toString()).toBe('95');
    expect(existing.categoryName).toBe('Vigilância');
  });

  it('fecha a vigência de preços abertos no dia anterior ao próximo início', async () => {
    await sourceContract();
    await prisma.sourceLpuItem.createMany({
      data: [
        { seqId: 1, contractCode: 'C1', serviceItemCode: 'I1', unitPrice: 10, termStartDate: '01/01/2024' },
        { seqId: 2, contractCode: 'C1', serviceItemCode: 'I1', unitPrice: 12, termStartDate: '01/05/2024' },
        {
          seqId: 3,
          contractCode: 'C1',
          serviceItemCode: 'I2',
          unitPrice: 5,
          termStartDate: '01/01/2024',
          termEndDate: '31/03/2024',
        },
        { seqId: 4, contractCode: 'C1', serviceItemCode: 'I2', unitPrice: 6, termStartDate: '01/06/2024' },
      ],
    });

    await service.ingest();

    const prices = await prisma.lpuPrice.findMany({ orderBy: { seqId: 'asc' } });
    expect(prices[0].termEndDate).toEqual(utc('2024-04-30'));
    expect(prices[1].termEndDate).toBeNull();
    expect(prices[2].termEndDate).toEqual(utc('2024-03-31'));
    expect(prices[3].termEndDate).toBeNull();
  });

  it('mantém estorno positivo com tipo ESTORNO e deriva a linha por documento', async () => {
    await sourceContract();
    await prisma.sourceSapInvoice.createMany({
      data: [
        {
          miroDocNumber: 'M1',
          contractCode: 'C1',
          movementType: 'FATURA',
          invoiceIssueDate: '10/02/2024',
          invoicedQuantity: 10,
          chargedUnitPrice: 10,
          movementTotal: 100,
        },
        {
          miroDocNumber: 'M1',
          contractCode: 'C1',
          movementType: 'ESTORNO',
          invoiceIssueDate: '11/02/2024',
          invoicedQuantity: 2,
          chargedUnitPrice: 10,
          movementTotal: 20,
        },
      ],
    });

    await service.ingest();

    const movements = await prisma.invoiceMovement.findMany({ orderBy: { line: 'asc' } });
    expect(movements.map((m) => [m.line, m.movementType])).toEqual([
      [1, 'INVOICE'],
      [2, 'REVERSAL'],
    ]);
    expect(movements[1].movementTotal.toString()).toBe('20');
  });

  it('lança erro citando o cd_contrato quando a data é inválida', async () => {
    await sourceContract({ originalStartDate: '31/02/2024' });

    await expect(service.ingest()).rejects.toThrow(/tb_contratos_mestre.*C1/);
    expect(await prisma.contract.count()).toBe(0);
  });

  it.each(['XYZ', 'toString'])('rejeita tp_movimento %s citando a linha da origem', async (tp) => {
    await sourceContract();
    await prisma.sourceSapInvoice.create({
      data: {
        miroDocNumber: 'M9',
        contractCode: 'C1',
        movementType: tp,
        invoiceIssueDate: '10/02/2024',
        invoicedQuantity: 1,
        chargedUnitPrice: 1,
        movementTotal: 1,
      },
    });
    await expect(service.ingest()).rejects.toThrow(`tb_faturas_sap M9/1: tp_movimento desconhecido: ${tp}`);
  });

  it('observação jurídica vira documento OBS- na fila; sem observação, nenhum', async () => {
    await sourceContract({ legalNotes: 'Contrato suspenso de 10/03/2024 a 20/03/2024.' });
    await prisma.sourceContract.create({
      data: {
        contractCode: 'C2',
        categoryCode: 'LIMPEZA',
        regionCode: 'SUL',
        originalStartDate: '01/01/2024',
        originalEndDate: '31/12/2024',
        initialCeiling: 1000,
      },
    });
    await service.ingest();
    const documents = await prisma.gedDocument.findMany({ where: { documentType: 'OBS_JURIDICA' } });
    expect(documents.map((d) => [d.attachmentId, d.fileName, d.textContent])).toEqual([
      ['OBS-C1', 'ds_obs_juridica', 'Contrato suspenso de 10/03/2024 a 20/03/2024.'],
    ]);
    expect((await prisma.documentExtraction.findUniqueOrThrow({ where: { attachmentId: 'OBS-C1' } })).status).toBe(
      'PENDING',
    );
    await prisma.sourceContract.update({ where: { contractCode: 'C1' }, data: { legalNotes: null } });
    await service.ingest();
    expect((await prisma.gedDocument.findUniqueOrThrow({ where: { attachmentId: 'OBS-C1' } })).textContent).toBeNull();
  });

  it('anexo do GED com prefixo OBS- falha citando o id', async () => {
    await sourceContract();
    await prisma.sourceGedAttachment.create({
      data: {
        attachmentId: 'OBS-C1',
        contractCode: 'C1',
        documentType: 'TERMO',
        fileName: 'x.pdf',
        uploadDate: '01/01/2024',
        extractedText: 'texto',
      },
    });
    await expect(service.ingest()).rejects.toThrow('tb_anexos_ged OBS-C1');
  });

  it('é idempotente e preserva eventos de IA', async () => {
    await sourceContract({ addendum1Amount: 20000, extensionEndDate: '30/06/2025' });
    await prisma.sourceLpuItem.create({
      data: { seqId: 1, contractCode: 'C1', serviceItemCode: 'I1', unitPrice: 10, termStartDate: '01/01/2024' },
    });
    await prisma.sourceFieldMeasurement.create({
      data: {
        measurementId: 'B1',
        contractCode: 'C1',
        serviceItemCode: 'I1',
        serviceDate: '05/02/2024',
        fieldApprovalDate: '06/02/2024',
        measuredQuantity: 10,
        slaAchievedPct: 99,
      },
    });
    await prisma.sourceGedAttachment.create({
      data: {
        attachmentId: 'A1',
        contractCode: 'C1',
        documentType: 'ADITIVO',
        fileName: 'a.pdf',
        uploadDate: '07/02/2024',
      },
    });
    await prisma.sourceSapInvoice.create({
      data: {
        miroDocNumber: 'M1',
        contractCode: 'C1',
        measurementRefId: 'B1',
        movementType: 'FATURA',
        invoiceIssueDate: '10/02/2024',
        invoicedQuantity: 10,
        chargedUnitPrice: 10,
        movementTotal: 100,
      },
    });

    await service.ingest();
    await prisma.contractEvent.create({
      data: { contractCode: 'C1', type: 'SUSPENSION', source: 'AI', status: 'SUGGESTED' },
    });
    await service.ingest();

    expect(await prisma.contract.count()).toBe(1);
    expect(await prisma.lpuPrice.count()).toBe(1);
    expect(await prisma.measurement.count()).toBe(1);
    expect(await prisma.gedDocument.count()).toBe(1);
    expect(await prisma.invoiceMovement.count()).toBe(1);
    expect(await prisma.contractEvent.count({ where: { source: 'STRUCTURED' } })).toBe(2);
    expect(await prisma.contractEvent.count({ where: { source: 'AI' } })).toBe(1);
  });
});
