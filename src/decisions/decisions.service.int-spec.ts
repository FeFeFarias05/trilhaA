import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { AuditService } from '../exceptions/audit.service';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { DecisionsService } from './decisions.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const JUSTIFICATION = 'justificativa com tamanho suficiente';

describe('DecisionsService', () => {
  const prisma = new PrismaService();
  const service = new DecisionsService(prisma);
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
  };

  const e1 = async () => (await prisma.exception.findFirstOrThrow({ where: { code: 'E1' } })).id;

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
        initialCeiling: 1000,
      },
    });
    await prisma.lpuPrice.create({
      data: { seqId: 1, contractCode: 'C1', serviceItemCode: 'I1', unitPrice: 10, termStartDate: utc('2024-01-01') },
    });
    await prisma.measurement.create({
      data: {
        measurementId: 'B1',
        contractCode: 'C1',
        serviceItemCode: 'I1',
        serviceDate: utc('2024-03-10'),
        fieldApprovalDate: utc('2024-03-11'),
        measuredQuantity: 10,
        slaAchievedPct: 100,
      },
    });
    await prisma.invoiceMovement.create({
      data: {
        miroDocNumber: 'D1',
        line: 1,
        contractCode: 'C1',
        measurementRefId: 'B1',
        movementType: 'INVOICE',
        invoiceIssueDate: utc('2024-04-01'),
        invoicedQuantity: 10,
        chargedUnitPrice: 12,
        movementTotal: 120,
      },
    });
    await auditService.audit('C1');
  });

  afterAll(async () => {
    await clean();
    await prisma.$disconnect();
  });

  it('aprova, reabre e rejeita, guardando o histórico em ordem', async () => {
    const id = await e1();
    await expect(service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u1', 'SUL')).resolves.toMatchObject(
      {
        status: 'APPROVED',
        regionCode: 'SUL',
        decision: { action: 'APPROVE', reason: null, comment: null, decider: 'u1' },
      },
    );
    await service.decide(id, { action: 'REOPEN', expectedStatus: 'APPROVED', comment: JUSTIFICATION }, 'u2', 'SUL');
    await service.decide(
      id,
      { action: 'REJECT', expectedStatus: 'OPEN', reason: 'ADDENDUM_NOT_RECORDED', comment: `  ${JUSTIFICATION}  ` },
      'u2',
      'SUL',
    );
    const history = await service.history(id);
    expect(history.status).toBe('REJECTED');
    expect(history.decisions.map((d) => [d.action, d.reason, d.comment, d.decider])).toEqual([
      ['APPROVE', null, null, 'u1'],
      ['REOPEN', null, JUSTIFICATION, 'u2'],
      ['REJECT', 'ADDENDUM_NOT_RECORDED', JUSTIFICATION, 'u2'],
    ]);
  });

  it('reabre uma rejeitada', async () => {
    const id = await e1();
    await service.decide(
      id,
      { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: JUSTIFICATION },
      'u',
      'SUL',
    );
    await expect(
      service.decide(id, { action: 'REOPEN', expectedStatus: 'REJECTED', comment: JUSTIFICATION }, 'u', 'SUL'),
    ).resolves.toMatchObject({ status: 'OPEN' });
  });

  it('formato inválido responde 400 sem gravar', async () => {
    const id = await e1();
    await expect(
      service.decide(id, { action: 'REJECT', expectedStatus: 'OPEN', comment: JUSTIFICATION }, 'u', 'SUL'),
    ).rejects.toBeInstanceOf(BadRequestException);
    for (const request of [
      { action: 'APPROVE', expectedStatus: 'OPEN', reason: 'OTHER' },
      { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: 'x'.repeat(501) },
      { action: 'REOPEN', expectedStatus: 'APPROVED', comment: 'curto' },
    ] as const) {
      await expect(service.decide(id, request, 'u', 'SUL')).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(await prisma.exceptionDecision.count()).toBe(0);
  });

  it('limites exatos do comentário são aceitos', async () => {
    const id = await e1();
    await service.decide(
      id,
      { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: 'x'.repeat(10) },
      'u',
      'SUL',
    );
    await expect(
      service.decide(id, { action: 'REOPEN', expectedStatus: 'REJECTED', comment: 'x'.repeat(500) }, 'u', 'SUL'),
    ).resolves.toMatchObject({ status: 'OPEN' });
  });

  it('outra regional ou id inexistente responde 404', async () => {
    const id = await e1();
    for (const [target, region] of [
      [id, 'NORDESTE'],
      [999999, 'SUL'],
      [0, undefined],
      [2147483648, undefined],
    ] as const) {
      await expect(
        service.decide(target, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u', region),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.history(target, region)).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(await prisma.exceptionDecision.count()).toBe(0);
  });

  it('status esperado desatualizado ou ação inválida respondem 409 sem gravar', async () => {
    const id = await e1();
    await service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u', 'SUL');
    await expect(service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u', 'SUL')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      service.decide(id, { action: 'REOPEN', expectedStatus: 'REJECTED', comment: JUSTIFICATION }, 'u', 'SUL'),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.decide(id, { action: 'APPROVE', expectedStatus: 'APPROVED' }, 'u', 'SUL'),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(await prisma.exceptionDecision.count()).toBe(1);
  });

  it('duas decisões em paralelo: uma vale e a outra recebe 409', async () => {
    const id = await e1();
    const results = await Promise.allSettled([
      service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u1', 'SUL'),
      service.decide(
        id,
        { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: JUSTIFICATION },
        'u2',
        'SUL',
      ),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find((r) => r.status === 'rejected');
    expect(failure?.status === 'rejected' && failure.reason).toBeInstanceOf(ConflictException);
    expect(await prisma.exceptionDecision.count()).toBe(1);
  });

  describe('reauditoria', () => {
    const fixInvoice = () => prisma.invoiceMovement.updateMany({ data: { chargedUnitPrice: 10, movementTotal: 100 } });
    const restoreInvoice = () =>
      prisma.invoiceMovement.updateMany({ data: { chargedUnitPrice: 12, movementTotal: 120 } });

    it('aberta sem histórico que some é apagada', async () => {
      await fixInvoice();
      await auditService.audit('C1');
      expect(await prisma.exception.count({ where: { code: 'E1' } })).toBe(0);
    });

    it('reaberta que some fica obsoleta com histórico e volta ao ser detectada', async () => {
      const id = await e1();
      await service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u', 'SUL');
      await service.decide(id, { action: 'REOPEN', expectedStatus: 'APPROVED', comment: JUSTIFICATION }, 'u', 'SUL');
      await fixInvoice();
      await auditService.audit('C1');
      await expect(prisma.exception.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({
        status: 'OPEN',
        obsolete: true,
      });
      expect(await prisma.exceptionDecision.count({ where: { exceptionId: id } })).toBe(2);
      await restoreInvoice();
      await auditService.audit('C1');
      await expect(prisma.exception.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({ obsolete: false });
    });

    it('decidida depois de obsoleta perde a marca quando volta a ser detectada', async () => {
      const id = await e1();
      await service.decide(id, { action: 'APPROVE', expectedStatus: 'OPEN' }, 'u', 'SUL');
      await service.decide(id, { action: 'REOPEN', expectedStatus: 'APPROVED', comment: JUSTIFICATION }, 'u', 'SUL');
      await fixInvoice();
      await auditService.audit('C1');
      await service.decide(
        id,
        { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: JUSTIFICATION },
        'u',
        'SUL',
      );
      await restoreInvoice();
      await auditService.audit('C1');
      await expect(prisma.exception.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({
        status: 'REJECTED',
        obsolete: false,
      });
    });
  });
});
