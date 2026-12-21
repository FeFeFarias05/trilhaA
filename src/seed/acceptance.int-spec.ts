import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { AuditService } from '../exceptions/audit.service';
import { containsPersonalData } from '../exceptions/privacy';
import { runSeed } from './seed';

describe('Seed dos 13 contratos', () => {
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

  const single = async (contractCode: string, code: string) => {
    const list = (await exceptions(contractCode)).filter((e) => e.code === code);
    expect(list).toHaveLength(1);
    return list[0];
  };

  const reason = (memo: unknown): string => (memo as { inputs: { reason: string } }).inputs.reason;

  const counts = async (): Promise<number[]> =>
    Promise.all([
      prisma.sourceContract.count(),
      prisma.sourceLpuItem.count(),
      prisma.sourceFieldMeasurement.count(),
      prisma.sourceSapInvoice.count(),
      prisma.sourceGedAttachment.count(),
      prisma.contract.count(),
      prisma.invoiceMovement.count(),
      prisma.contractEvent.count(),
      prisma.exception.count(),
      prisma.balanceEntry.count(),
      prisma.pendingItem.count(),
    ]);

  beforeAll(async () => {
    await clean();
    await runSeed(prisma);
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('cria 13 contratos e cerca de 50 linhas de fatura', async () => {
    expect(await prisma.contract.count()).toBe(13);
    const invoices = await prisma.sourceSapInvoice.count();
    expect(invoices).toBeGreaterThanOrEqual(45);
    expect(invoices).toBeLessThanOrEqual(55);
    const regions = await prisma.contract.findMany({ distinct: ['regionCode'], select: { regionCode: true } });
    expect(regions.map((r) => r.regionCode).sort()).toEqual(['Nordeste', 'Sudeste', 'Sul']);
  });

  it('configura as categorias', async () => {
    const categories = await prisma.category.findMany({ orderBy: { categoryCode: 'asc' } });
    expect(categories.map((c) => [c.categoryCode, c.slaTargetPct.toFixed(2), c.residualPeriodDays])).toEqual([
      ['ELET', '95.00', 90],
      ['LIMP', '98.00', 90],
      ['VIGI', '98.00', 60],
    ]);
  });

  it('contratos de controle sem exceção', async () => {
    for (const c of ['C-001', 'C-004', 'C-012']) {
      expect(await labels(c)).toEqual([]);
    }
  });

  it('C-002: E1 só no serviço de abril', async () => {
    expect(await labels('C-002')).toEqual(['MIRO-C002-03/1:E1']);
    const e1 = await single('C-002', 'E1');
    expect(e1.severity).toBe('MEDIUM');
    expect(e1.direction).toBe('ABOVE');
    expect(e1.chargedAmount?.toFixed(2)).toBe('11.00');
    expect(e1.dueAmount?.toFixed(2)).toBe('10.00');
    expect(e1.difference?.toFixed(2)).toBe('1.00');
  });

  it('C-003: três E4 com SLA 93', async () => {
    expect(await labels('C-003')).toEqual(['MIRO-C003-01/1:E4', 'MIRO-C003-02/1:E4', 'MIRO-C003-03/1:E4']);
    const list = (await exceptions('C-003')).sort((a, b) =>
      a.movement.miroDocNumber.localeCompare(b.movement.miroDocNumber),
    );
    expect(
      list.map((e) => [
        e.severity,
        e.direction,
        e.chargedAmount?.toFixed(2),
        e.dueAmount?.toFixed(2),
        e.difference?.toFixed(2),
      ]),
    ).toEqual([
      ['MEDIUM', 'ABOVE', '10000.00', '9489.80', '510.20'],
      ['MEDIUM', 'BELOW', '9000.00', '9489.80', '489.80'],
      ['MEDIUM', 'ABOVE', '9489.81', '9489.80', '0.01'],
    ]);
  });

  it('C-005: E2 só no serviço de julho', async () => {
    expect(await labels('C-005')).toEqual(['MIRO-C005-05/1:E2']);
    expect(reason((await single('C-005', 'E2')).calculationMemo)).toBe('AFTER_END');
  });

  it('C-007: E2 no serviço de 05/07 e residual de 10/07 válido', async () => {
    expect(await labels('C-007')).toEqual(['MIRO-C007-04/1:E2']);
    expect(reason((await single('C-007', 'E2')).calculationMemo)).toBe('AFTER_CUTOFF');
  });

  it('C-008: E8 na nota de 15/12', async () => {
    expect(await labels('C-008')).toEqual(['MIRO-C008-04/1:E8']);
    const e8 = await single('C-008', 'E8');
    expect(e8.severity).toBe('MEDIUM');
    expect(e8.movement.invoiceIssueDate.toISOString().slice(0, 10)).toBe('2026-12-15');
    expect((e8.calculationMemo as { inputs: { residualLimit: string } }).inputs.residualLimit).toBe('2026-08-29');
  });

  it('C-009: E3 na nota A e consumido de 130000', async () => {
    expect(await labels('C-009')).toEqual(['MIRO-C009-A/1:E3']);
    const e3 = await single('C-009', 'E3');
    expect(e3.severity).toBe('HIGH');
    expect(e3.direction).toBe('ABOVE');
    expect(e3.chargedAmount?.toFixed(2)).toBe('70000.00');
    expect(e3.difference?.toFixed(2)).toBe('10000.00');
    const balance = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C-009' } });
    expect(balance.totalCeiling.toFixed(2)).toBe('120000.00');
    expect(balance.consumed.toFixed(2)).toBe('130000.00');
  });

  it('C-010: E5 e E7 em movimentos distintos', async () => {
    expect(await labels('C-010')).toEqual(['MIRO-C010-03/1:E5', 'MIRO-C010-04/1:E7']);
    expect((await single('C-010', 'E5')).severity).toBe('LOW');
    expect((await single('C-010', 'E7')).severity).toBe('HIGH');
  });

  it('C-011: E6 nos documentos 5002 e 5003 e estorno devolve saldo', async () => {
    expect(await labels('C-011')).toEqual(['5002/1:E6', '5003/2:E6']);
    const reversal = await prisma.invoiceMovement.findUniqueOrThrow({
      where: { miroDocNumber_line: { miroDocNumber: '5001', line: 2 } },
      include: { entry: true },
    });
    expect(reversal.movementType).toBe('REVERSAL');
    expect(reversal.entry?.signedAmount.toFixed(2)).toBe('-3000.00');
  });

  it('C-012: aditivo evita E3 e texto vazio não gera evento de IA', async () => {
    const balance = await prisma.contractBalance.findUniqueOrThrow({ where: { contractCode: 'C-012' } });
    expect(balance.totalCeiling.toFixed(2)).toBe('140000.00');
    expect(balance.consumed.toFixed(2)).toBe('130000.00');
    expect(await prisma.contractEvent.count({ where: { contractCode: 'C-012', source: 'AI' } })).toBe(0);
  });

  it('C-013: sem exceção e uma pendência por falta de preço vigente', async () => {
    expect(await labels('C-013')).toEqual([]);
    const pendingItems = await auditService.listPendingItems({ contractCode: 'C-013' });
    expect(pendingItems.map((p) => [p.movement.miroDocNumber, p.reason])).toEqual([
      ['MIRO-C013-01', 'NO_PRICE_IN_FORCE'],
    ]);
    expect(await prisma.exception.count()).toBe(12);
    expect(await prisma.pendingItem.count()).toBe(1);
  });

  it('memória de cálculo de exceções e pendências não contém dado pessoal', async () => {
    const generatedExceptions = await auditService.list({});
    const generatedPendingItems = await auditService.listPendingItems({});
    expect(generatedExceptions).toHaveLength(12);
    expect(generatedPendingItems).toHaveLength(1);
    for (const e of generatedExceptions) {
      expect(containsPersonalData(JSON.stringify(e.calculationMemo))).toBe(false);
    }
    for (const p of generatedPendingItems) {
      expect(containsPersonalData(JSON.stringify(p))).toBe(false);
    }
  });

  it('eventos de IA de C-006, C-007 e C-008 citam o anexo e o trecho literal', async () => {
    const events = await prisma.contractEvent.findMany({
      where: { source: 'AI' },
      include: { document: true },
      orderBy: { contractCode: 'asc' },
    });
    expect(events.map((e) => [e.contractCode, e.type, e.status, e.decidedBy])).toEqual([
      ['C-006', 'SUSPENSION', 'SUGGESTED', null],
      ['C-007', 'EARLY_TERMINATION', 'APPROVED', 'seed'],
      ['C-008', 'EARLY_TERMINATION', 'APPROVED', 'seed'],
    ]);
    for (const e of events) {
      expect(e.literalExcerpt).toBeTruthy();
      expect(e.document?.textContent).toContain(e.literalExcerpt);
    }
  });

  it('listagem começa pelas de gravidade ALTA', async () => {
    const sequence = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    const list = await auditService.list({});
    expect(list[0].severity).toBe('HIGH');
    const ranks = list.map((e) => sequence[e.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('rodar o seed de novo não muda nada', async () => {
    const before = await counts();
    await runSeed(prisma);
    expect(await counts()).toEqual(before);
  });

  it('C-006: sem exceção enquanto sugerida e E2 depois de aprovada', async () => {
    expect(await labels('C-006')).toEqual([]);
    const suggested = await prisma.contractEvent.findFirstOrThrow({
      where: { contractCode: 'C-006', source: 'AI', status: 'SUGGESTED' },
    });
    await prisma.contractEvent.update({
      where: { id: suggested.id },
      data: { status: 'APPROVED', decidedBy: 'teste' },
    });
    await auditService.audit('C-006');
    expect(await labels('C-006')).toEqual(['MIRO-C006-02/1:E2']);
    expect(reason((await single('C-006', 'E2')).calculationMemo)).toBe('SUSPENDED');
  });
});
