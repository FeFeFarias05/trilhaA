import { NotFoundException } from '@nestjs/common';
import { AuditService } from '../exceptions/audit.service';
import { containsPersonalData } from '../exceptions/privacy';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { runSeed } from '../seed/seed';
import { OPERATIONAL_RULE_WITHOUT_CLAUSE } from './alert-clause';
import { WorkspaceService } from './workspace.service';

describe('WorkspaceService com o seed', () => {
  const prisma = new PrismaService();
  const service = new WorkspaceService(prisma);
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

  const idOf = async (contractCode: string, code: 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E8', miroDocNumber?: string) =>
    (
      await prisma.exception.findFirstOrThrow({
        where: { contractCode, code, ...(miroDocNumber && { movement: { miroDocNumber } }) },
        orderBy: { id: 'asc' },
      })
    ).id;

  beforeAll(async () => {
    await clean();
    await runSeed(prisma);
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('E1 do C-002: preço vigente de abril e cláusula do contrato original', async () => {
    const w = await service.build(await idOf('C-002', 'E1'));
    expect(w.serviceDate?.slice(5, 7)).toBe('04');
    expect(w.timeline.prices.map((p) => [p.unitPrice, p.sourceAddendumNumber])).toEqual([
      ['10.00', null],
      ['11.00', 'ADITIVO-1'],
    ]);
    expect(w.timeline.termAtServiceDate?.currentPrice).toMatchObject({
      unitPrice: '10.00',
      sourceAddendumNumber: null,
    });
    expect(w.clause?.type).toBe('PRICE');
    expect(w.clause?.text).toContain('R$ 10,00');
    expect(w.clause?.fileName).toBe('c-002-contrato.pdf');
  });

  it('E2 do C-007: trecho do encerramento e data de corte', async () => {
    const w = await service.build(await idOf('C-007', 'E2'));
    expect(w.clause?.type).toBe('EARLY_TERMINATION');
    expect(w.clause?.text).toContain('encerrado antecipadamente em 30/06/2026');
    expect(w.timeline.termAtServiceDate?.cutoffDate).toBe('2026-06-30');
  });

  it('E8 do C-008 usa o encerramento', async () => {
    const w = await service.build(await idOf('C-008', 'E8'));
    expect(w.clause?.type).toBe('EARLY_TERMINATION');
  });

  it('E3 do C-009 usa o teto e E4 do C-003 usa o SLA', async () => {
    expect((await service.build(await idOf('C-009', 'E3'))).clause?.text).toContain('R$ 120.000,00');
    const sla = await service.build(await idOf('C-003', 'E4'));
    expect(sla.clause?.type).toBe('SLA');
    expect(sla.clause?.text).toContain('98%');
  });

  it('E5 do C-010: sem competência e regra operacional', async () => {
    const w = await service.build(await idOf('C-010', 'E5'));
    expect(w.serviceDate).toBeNull();
    expect(w.timeline.termAtServiceDate).toBeNull();
    expect(w.timeline.prices).toEqual([]);
    expect(w).toMatchObject({ clause: null, noClauseReason: OPERATIONAL_RULE_WITHOUT_CLAUSE });
  });

  it('linha do tempo traz eventos sugeridos e, depois de aprovar a suspensão, E2 do C-006 mostra o trecho', async () => {
    const suggested = await prisma.contractEvent.findFirstOrThrow({
      where: { contractCode: 'C-006', source: 'AI', status: 'SUGGESTED' },
    });
    await prisma.contractEvent.update({
      where: { id: suggested.id },
      data: { status: 'APPROVED', decidedBy: 'teste' },
    });
    await auditService.audit('C-006');
    const w = await service.build(await idOf('C-006', 'E2'));
    expect(w.clause?.type).toBe('SUSPENSION');
    expect(w.clause?.fileName).toBe('c-006-termo.pdf');
    expect(w.timeline.termAtServiceDate?.suspended).toBe(true);
    expect(w.timeline.termAtServiceDate?.appliedEventIds).toContain(suggested.id);
    expect(w.timeline.events.find((e) => e.id === suggested.id)).toMatchObject({
      type: 'SUSPENSION',
      source: 'AI',
      startDate: '2026-03-10',
      endDate: '2026-03-20',
    });
  });

  it('outra regional e id inexistente respondem 404; gestor lê qualquer regional', async () => {
    const id = await idOf('C-003', 'E4');
    await expect(service.build(id, 'Sul')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.build(999999)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.build(0)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.build(id, 'Nordeste')).resolves.toMatchObject({ exception: { id, regionCode: 'Nordeste' } });
    await expect(service.build(id)).resolves.toMatchObject({ exception: { id } });
  });

  it('cláusulas do seed são trechos literais do documento e sem dados pessoais', async () => {
    const clauses = await prisma.clause.findMany({ include: { document: true } });
    expect(clauses.length).toBeGreaterThanOrEqual(13 * 4);
    for (const c of clauses) {
      expect(c.document.textContent).toContain(c.text);
      expect(containsPersonalData(c.text)).toBe(false);
    }
  });

  it('rodar o seed de novo não duplica cláusulas', async () => {
    const before = await prisma.clause.count();
    await runSeed(prisma);
    expect(await prisma.clause.count()).toBe(before);
  });
});
