import { Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parseSourceDate } from '../domain/source-date';
import { DetectorRegistry } from '../exceptions/detector-registry';
import { AuditService } from '../exceptions/audit.service';
import { ExtractionService } from '../extraction/extraction.service';
import { IngestionService } from '../ingestion/ingestion.service';
import { PrismaService } from '../prisma/prisma.service';
import { BalanceService } from '../balance/balance.service';
import { CATEGORIES, CONTRACTS } from './data';
import { priceAddendum, clausesOf, contractDocumentId, itemOf, contractText } from './clauses';

const logger = new Logger('Seed');

async function insertSource(prisma: PrismaService): Promise<void> {
  let seqId = 0;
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
    skipDuplicates: true,
  });
  await prisma.sourceLpuItem.createMany({
    data: CONTRACTS.flatMap((c) =>
      c.prices.map((p, i) => ({
        seqId: ++seqId,
        sourceAddendumNumber: priceAddendum(i),
        contractCode: c.contractCode,
        serviceItemCode: itemOf(c.categoryCode),
        unitPrice: p.amount,
        termStartDate: p.start,
        termEndDate: null,
      })),
    ),
    skipDuplicates: true,
  });
  await prisma.sourceFieldMeasurement.createMany({
    data: CONTRACTS.flatMap((c) =>
      c.movements.flatMap((m) =>
        m.serviceDate
          ? [
              {
                measurementId: `B-${m.doc}`,
                contractCode: c.contractCode,
                serviceItemCode: itemOf(c.categoryCode),
                serviceDate: m.serviceDate,
                fieldApprovalDate: m.serviceDate,
                measuredQuantity: m.measuredQuantity ?? m.qty,
                slaAchievedPct: m.sla ?? '100',
              },
            ]
          : [],
      ),
    ),
    skipDuplicates: true,
  });
  await prisma.sourceGedAttachment.createMany({
    data: CONTRACTS.flatMap((c) =>
      c.attachment
        ? [
            {
              attachmentId: c.attachment.attachmentId,
              contractCode: c.contractCode,
              documentType: c.attachment.documentType,
              fileName: c.attachment.fileName,
              uploadDate: c.attachment.uploadDate,
              extractedText: c.attachment.text,
            },
          ]
        : [],
    ),
    skipDuplicates: true,
  });
  if ((await prisma.sourceSapInvoice.count()) === 0) {
    await prisma.sourceSapInvoice.createMany({
      data: CONTRACTS.flatMap((c) =>
        c.movements.map((m) => ({
          miroDocNumber: m.doc,
          contractCode: c.contractCode,
          measurementRefId: m.serviceDate ? `B-${m.doc}` : (m.measurementRef ?? null),
          movementType: m.reversal ? 'ESTORNO' : 'FATURA',
          invoiceIssueDate: m.issueDate,
          invoicedQuantity: m.qty,
          chargedUnitPrice: m.unitPrice,
          movementTotal: new Prisma.Decimal(m.qty).mul(m.unitPrice),
        })),
      ),
    });
  }
}

async function seedClauses(prisma: PrismaService): Promise<void> {
  if ((await prisma.clause.count()) > 0) return;
  await prisma.sourceGedAttachment.createMany({
    data: CONTRACTS.map((c) => ({
      attachmentId: contractDocumentId(c.contractCode),
      contractCode: c.contractCode,
      documentType: 'CONTRATO',
      fileName: `${c.contractCode.toLowerCase()}-contrato.pdf`,
      uploadDate: c.start,
      extractedText: contractText(c),
    })),
    skipDuplicates: true,
  });
  await new IngestionService(prisma).ingest();
  await prisma.clause.createMany({
    data: CONTRACTS.flatMap((c) =>
      clausesOf(c).map((k) => ({
        ...k,
        contractCode: c.contractCode,
        attachmentId: contractDocumentId(c.contractCode),
      })),
    ),
  });
}

async function extractWithMock(prisma: PrismaService): Promise<void> {
  await new ExtractionService(prisma, { mode: 'mock', model: 'mock', retryDelaysMs: [0, 0] }).processPending();
}

async function approveOldDecisions(prisma: PrismaService): Promise<void> {
  for (const c of CONTRACTS) {
    if (c.aiEvent?.status !== 'APPROVED') continue;
    const pendingEvents = await prisma.contractEvent.findMany({
      where: { contractCode: c.contractCode, source: 'AI', type: c.aiEvent.type, status: 'SUGGESTED' },
      select: { id: true },
    });
    for (const { id } of pendingEvents) {
      await prisma.$transaction([
        prisma.contractEvent.update({
          where: { id },
          data: { status: 'APPROVED', decidedBy: 'seed', decidedAt: new Date() },
        }),
        prisma.suggestionDecision.create({ data: { eventId: id, decider: 'seed', decision: 'APPROVE' } }),
      ]);
    }
  }
}

export async function runSeed(prisma: PrismaService): Promise<void> {
  if ((await prisma.contractBalance.count()) >= CONTRACTS.length) {
    await new IngestionService(prisma).ingest();
    await seedClauses(prisma);
    logger.log('Source already populated, seed skipped');
    return;
  }
  for (const { categoryCode, ...fields } of CATEGORIES) {
    await prisma.category.upsert({
      where: { categoryCode },
      create: { categoryCode, ...fields },
      update: fields,
    });
  }
  await insertSource(prisma);
  await new IngestionService(prisma).ingest();

  await seedClauses(prisma);
  await extractWithMock(prisma);
  await approveOldDecisions(prisma);
  const auditService = new AuditService(prisma, new BalanceService(prisma), new DetectorRegistry());
  for (const c of CONTRACTS) await auditService.audit(c.contractCode);
  logger.log(`Seed finished: ${CONTRACTS.length} contracts audited`);
}
