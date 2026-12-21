import { Injectable, NotFoundException } from '@nestjs/common';
import { LpuPrice } from '@prisma/client';
import { money, publicException } from '../exceptions/public-exception';
import { PrismaService } from '../prisma/prisma.service';
import { currentPrice } from '../term/price';
import { cutoffDate, effectiveEnd, isSuspendedOn } from '../term/term';
import { clauseForAlert } from './alert-clause';

const MAX_ID = 2147483647;

const day = (data: Date | null): string | null => (data ? data.toISOString().slice(0, 10) : null);

const reasonOf = (memo: unknown): string | null => {
  const reason = (memo as { inputs?: { reason?: unknown } } | null)?.inputs?.reason;
  return typeof reason === 'string' ? reason : null;
};

const publicPrice = (p: LpuPrice) => ({
  seqId: p.seqId,
  unitPrice: money(p.unitPrice),
  termStartDate: day(p.termStartDate),
  termEndDate: day(p.termEndDate),
  sourceAddendumNumber: p.sourceAddendumNumber,
});

@Injectable()
export class WorkspaceService {
  constructor(private readonly prisma: PrismaService) {}

  async build(id: number, region?: string) {
    if (!Number.isInteger(id) || id < 1 || id > MAX_ID) throw new NotFoundException('exceção não encontrada');
    const exception = await this.prisma.exception.findFirst({
      where: { id, ...(region !== undefined && { contract: { regionCode: region } }) },
      include: { contract: true, movement: { include: { measurement: true } } },
    });
    if (!exception) throw new NotFoundException('exceção não encontrada');
    const { contract } = exception;
    const measurement = exception.movement.measurement;
    const serviceDate = measurement?.serviceDate ?? null;

    const [events, prices, clauses] = await Promise.all([
      this.prisma.contractEvent.findMany({
        where: { contractCode: contract.contractCode, status: { not: 'OBSOLETE' } },
        include: { document: { select: { fileName: true } } },
        orderBy: [{ id: 'asc' }],
      }),
      measurement
        ? this.prisma.lpuPrice.findMany({
            where: { contractCode: contract.contractCode, serviceItemCode: measurement.serviceItemCode },
            orderBy: [{ termStartDate: 'asc' }, { seqId: 'asc' }],
          })
        : Promise.resolve([]),
      this.prisma.clause.findMany({
        where: { contractCode: contract.contractCode },
        include: { document: { select: { fileName: true } } },
        orderBy: { id: 'asc' },
      }),
    ]);

    const sorted = [...events].sort((a, b) => {
      const ta = (a.startDate ?? a.endDate)?.getTime() ?? Number.POSITIVE_INFINITY;
      const tb = (b.startDate ?? b.endDate)?.getTime() ?? Number.POSITIVE_INFINITY;
      return ta - tb || a.id - b.id;
    });
    const termWindow = { startDate: contract.startDate, originalEndDate: contract.originalEndDate, events };
    const price = measurement && serviceDate ? currentPrice(prices, measurement.serviceItemCode, serviceDate) : null;

    const termAtServiceDate = serviceDate && {
      effectiveEnd: day(effectiveEnd(termWindow)),
      cutoffDate: day(cutoffDate(events)),
      suspended: isSuspendedOn(events, serviceDate),
      appliedEventIds: events
        .filter((e) => e.status === 'APPROVED' && (e.type !== 'SUSPENSION' || isSuspendedOn([e], serviceDate)))
        .map((e) => e.id),
      currentPrice: price && publicPrice(price),
    };

    const { clause, noClauseReason } = clauseForAlert({
      code: exception.code,
      reason: reasonOf(exception.calculationMemo),
      serviceDate,
      currentPrice: price,
      clauses: clauses.map((c) => ({
        type: c.type,
        addendumNumber: c.addendumNumber,
        text: c.text,
        fileName: c.document.fileName,
      })),
      events: events.map((e) => ({
        type: e.type,
        status: e.status,
        startDate: e.startDate,
        endDate: e.endDate,
        literalExcerpt: e.literalExcerpt,
        fileName: e.document?.fileName ?? null,
      })),
    });

    return {
      exception: publicException(exception),
      serviceDate: day(serviceDate),
      timeline: {
        startDate: day(contract.startDate),
        originalEndDate: day(contract.originalEndDate),
        events: sorted.map((e) => ({
          id: e.id,
          type: e.type,
          source: e.source,
          status: e.status,
          startDate: day(e.startDate),
          endDate: day(e.endDate),
          amount: money(e.amount),
          literalExcerpt: e.literalExcerpt,
        })),
        prices: prices.map(publicPrice),
        termAtServiceDate,
      },
      clause,
      noClauseReason,
    };
  }
}
