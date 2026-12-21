import { Injectable } from '@nestjs/common';
import { Prisma, MovementType } from '@prisma/client';
import { parseSourceDate } from '../domain/source-date';
import { markPending } from '../extraction/extraction.service';
import { PrismaService } from '../prisma/prisma.service';
import { lockContracts, withRetry } from '../prisma/locks';

const MOVEMENT_TYPES = new Map<string, MovementType>([
  ['FATURA', 'INVOICE'],
  ['ESTORNO', 'REVERSAL'],
]);

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const parseDate = (text: string, table: string, key: string): Date => {
  try {
    return parseSourceDate(text);
  } catch (error) {
    throw new Error(`${table} ${key}: ${(error as Error).message}`);
  }
};

const optionalDate = (text: string | null, table: string, key: string): Date | null =>
  text === null ? null : parseDate(text, table, key);

const isPositive = (amount: Prisma.Decimal | null): amount is Prisma.Decimal =>
  amount !== null && amount.greaterThan(0);

@Injectable()
export class IngestionService {
  constructor(private readonly prisma: PrismaService) {}

  async ingest(): Promise<void> {
    await withRetry(() => this.prisma.$transaction((tx) => this.ingestIn(tx), { timeout: 120000 }));
  }

  private async ingestIn(tx: Prisma.TransactionClient): Promise<void> {
    const codes = await Promise.all([
      tx.sourceContract.findMany({ select: { contractCode: true } }),
      tx.contract.findMany({ select: { contractCode: true } }),
    ]);
    await lockContracts(
      tx,
      codes.flat().map((c) => c.contractCode),
    );
    await this.contracts(tx);
    await this.documents(tx);
    await markPending(tx);
    await this.prices(tx);
    await this.measurements(tx);
    await this.movements(tx);
  }

  private async contracts(tx: Prisma.TransactionClient): Promise<void> {
    const source = await tx.sourceContract.findMany();
    for (const c of source) {
      const key = c.contractCode;
      const table = 'tb_contratos_mestre';
      const startDate = parseDate(c.originalStartDate, table, key);
      const originalEndDate = parseDate(c.originalEndDate, table, key);
      const extensionDate = optionalDate(c.extensionEndDate, table, key);

      await tx.category.upsert({
        where: { categoryCode: c.categoryCode },
        create: { categoryCode: c.categoryCode, categoryName: c.categoryCode },
        update: {},
      });
      const fields = {
        categoryCode: c.categoryCode,
        regionCode: c.regionCode,
        startDate,
        originalEndDate,
        initialCeiling: c.initialCeiling,
      };
      await tx.contract.upsert({
        where: { contractCode: key },
        create: { contractCode: key, ...fields },
        update: fields,
      });

      await tx.contractEvent.deleteMany({ where: { contractCode: key, source: 'STRUCTURED' } });
      const base = { contractCode: key, source: 'STRUCTURED', status: 'APPROVED' } as const;
      const events: Prisma.ContractEventCreateManyInput[] = [];
      for (const amount of [c.addendum1Amount, c.addendum2Amount]) {
        if (isPositive(amount)) events.push({ ...base, type: 'FINANCIAL_ADDENDUM', amount });
      }
      if (extensionDate) events.push({ ...base, type: 'EXTENSION', endDate: extensionDate });
      await tx.contractEvent.createMany({ data: events });
    }
  }

  private async documents(tx: Prisma.TransactionClient): Promise<void> {
    for (const d of await tx.sourceGedAttachment.findMany()) {
      if (d.attachmentId.startsWith('OBS-')) {
        throw new Error(`tb_anexos_ged ${d.attachmentId}: prefixo OBS- é reservado para ds_obs_juridica`);
      }
      const fields = {
        contractCode: d.contractCode,
        documentType: d.documentType,
        fileName: d.fileName,
        uploadDate: parseDate(d.uploadDate, 'tb_anexos_ged', d.attachmentId),
        textContent: d.extractedText,
      };
      await tx.gedDocument.upsert({
        where: { attachmentId: d.attachmentId },
        create: { attachmentId: d.attachmentId, ...fields },
        update: fields,
      });
    }
    for (const c of await tx.sourceContract.findMany()) {
      const attachmentId = `OBS-${c.contractCode}`;
      const text = c.legalNotes?.trim() ? c.legalNotes : null;
      if (text === null) {
        await tx.gedDocument.updateMany({ where: { attachmentId }, data: { textContent: null } });
        continue;
      }
      const fields = {
        contractCode: c.contractCode,
        documentType: 'OBS_JURIDICA',
        fileName: 'ds_obs_juridica',
        uploadDate: parseDate(c.originalStartDate, 'tb_contratos_mestre', c.contractCode),
        textContent: text,
      };
      await tx.gedDocument.upsert({ where: { attachmentId }, create: { attachmentId, ...fields }, update: fields });
    }
  }

  private async prices(tx: Prisma.TransactionClient): Promise<void> {
    const source = await tx.sourceLpuItem.findMany();
    const rows = source.map((p) => ({
      p,
      start: parseDate(p.termStartDate, 'tb_itens_lpu_origem', String(p.seqId)),
      end: optionalDate(p.termEndDate, 'tb_itens_lpu_origem', String(p.seqId)),
    }));
    for (const { p, start, end } of rows) {
      const next = rows
        .filter(
          (o) => o.p.contractCode === p.contractCode && o.p.serviceItemCode === p.serviceItemCode && o.start > start,
        )
        .reduce<Date | null>((smallest, o) => (smallest === null || o.start < smallest ? o.start : smallest), null);
      const termEndDate = end ?? (next ? new Date(next.getTime() - ONE_DAY_MS) : null);
      const fields = {
        contractCode: p.contractCode,
        serviceItemCode: p.serviceItemCode,
        unitPrice: p.unitPrice,
        termStartDate: start,
        termEndDate,
        sourceAddendumNumber: p.sourceAddendumNumber,
      };
      await tx.lpuPrice.upsert({
        where: { seqId: p.seqId },
        create: { seqId: p.seqId, ...fields },
        update: fields,
      });
    }
  }

  private async measurements(tx: Prisma.TransactionClient): Promise<void> {
    for (const m of await tx.sourceFieldMeasurement.findMany()) {
      const fields = {
        contractCode: m.contractCode,
        serviceItemCode: m.serviceItemCode,
        serviceDate: parseDate(m.serviceDate, 'tb_medicoes_campo', m.measurementId),
        fieldApprovalDate: parseDate(m.fieldApprovalDate, 'tb_medicoes_campo', m.measurementId),
        measuredQuantity: m.measuredQuantity,
        slaAchievedPct: m.slaAchievedPct,
      };
      await tx.measurement.upsert({
        where: { measurementId: m.measurementId },
        create: { measurementId: m.measurementId, ...fields },
        update: fields,
      });
    }
  }

  private async movements(tx: Prisma.TransactionClient): Promise<void> {
    const source = await tx.sourceSapInvoice.findMany({ orderBy: { id: 'asc' } });
    const lineCounter = new Map<string, number>();
    for (const f of source) {
      const line = (lineCounter.get(f.miroDocNumber) ?? 0) + 1;
      lineCounter.set(f.miroDocNumber, line);
      const movementType = MOVEMENT_TYPES.get(f.movementType);
      if (!movementType) {
        throw new Error(`tb_faturas_sap ${f.miroDocNumber}/${line}: tp_movimento desconhecido: ${f.movementType}`);
      }
      const fields = {
        contractCode: f.contractCode,
        measurementRefId: f.measurementRefId,
        movementType,
        invoiceIssueDate: parseDate(f.invoiceIssueDate, 'tb_faturas_sap', `${f.miroDocNumber}/${line}`),
        invoicedQuantity: f.invoicedQuantity,
        chargedUnitPrice: f.chargedUnitPrice,
        movementTotal: f.movementTotal,
      };
      await tx.invoiceMovement.upsert({
        where: { miroDocNumber_line: { miroDocNumber: f.miroDocNumber, line } },
        create: { miroDocNumber: f.miroDocNumber, line, ...fields },
        update: fields,
      });
    }
  }
}
