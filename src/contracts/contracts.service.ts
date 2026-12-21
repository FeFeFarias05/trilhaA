import { Injectable, NotFoundException } from '@nestjs/common';
import { money } from '../exceptions/public-exception';
import { CODE_PATTERN } from '../exceptions/dto/list-exceptions.dto';
import { PrismaService } from '../prisma/prisma.service';
import { cutoffDate, effectiveEnd } from '../term/term';

export const LIMITS = { events: 200, prices: 500, clauses: 50, exceptions: 100 } as const;

const day = (data: Date | null): string | null => (data ? data.toISOString().slice(0, 10) : null);

const notFound = () => new NotFoundException('contrato não encontrado');

@Injectable()
export class ContractsService {
  constructor(private readonly prisma: PrismaService) {}

  async context(contractCode: string, region?: string) {
    if (!CODE_PATTERN.test(contractCode)) throw notFound();
    const contract = await this.prisma.contract.findFirst({
      where: { contractCode, ...(region !== undefined && { regionCode: region }) },
      include: { balance: true },
    });
    if (!contract) throw notFound();

    const [term, events, prices, clauses, exceptions] = await Promise.all([
      this.prisma.contractEvent.findMany({
        where: { contractCode, status: 'APPROVED', type: { in: ['EXTENSION', 'EARLY_TERMINATION'] } },
        select: { type: true, status: true, startDate: true, endDate: true },
      }),
      this.prisma.contractEvent.findMany({
        where: { contractCode, status: 'APPROVED' },
        orderBy: [{ startDate: 'asc' }, { endDate: 'asc' }, { id: 'asc' }],
        take: LIMITS.events + 1,
      }),
      this.prisma.lpuPrice.findMany({
        where: { contractCode },
        orderBy: [{ serviceItemCode: 'asc' }, { termStartDate: 'asc' }, { seqId: 'asc' }],
        take: LIMITS.prices + 1,
      }),
      this.prisma.clause.findMany({ where: { contractCode }, orderBy: { id: 'asc' }, take: LIMITS.clauses + 1 }),
      this.prisma.exception.findMany({
        where: { contractCode, status: 'OPEN' },
        include: { movement: { include: { measurement: true } } },
        orderBy: { id: 'asc' },
        take: LIMITS.exceptions + 1,
      }),
    ]);

    const truncated = (
      [
        ['events', events],
        ['prices', prices],
        ['clauses', clauses],
        ['exceptions', exceptions],
      ] as const
    )
      .filter(([name, list]) => list.length > LIMITS[name])
      .map(([name]) => name);
    const { balance } = contract;

    return {
      contract: {
        contractCode: contract.contractCode,
        categoryCode: contract.categoryCode,
        regionCode: contract.regionCode,
        startDate: day(contract.startDate),
        originalEndDate: day(contract.originalEndDate),
        effectiveEndDate: day(
          cutoffDate(term) ?? effectiveEnd({ originalEndDate: contract.originalEndDate, events: term }),
        ),
        initialCeiling: money(contract.initialCeiling),
        balance: balance && {
          totalCeiling: money(balance.totalCeiling),
          consumed: money(balance.consumed),
          available: money(balance.totalCeiling.minus(balance.consumed)),
        },
      },
      events: events.slice(0, LIMITS.events).map((e) => ({
        type: e.type,
        source: e.source,
        startDate: day(e.startDate),
        endDate: day(e.endDate),
        amount: money(e.amount),
        literalExcerpt: e.literalExcerpt,
      })),
      prices: prices.slice(0, LIMITS.prices).map((p) => ({
        serviceItemCode: p.serviceItemCode,
        unitPrice: money(p.unitPrice),
        termStartDate: day(p.termStartDate),
        termEndDate: day(p.termEndDate),
        sourceAddendumNumber: p.sourceAddendumNumber,
      })),
      clauses: clauses.slice(0, LIMITS.clauses).map((c) => ({
        type: c.type,
        addendumNumber: c.addendumNumber,
        text: c.text,
      })),
      exceptions: exceptions.slice(0, LIMITS.exceptions).map((e) => ({
        code: e.code,
        serviceDate: day(e.movement.measurement?.serviceDate ?? null),
        chargedAmount: money(e.chargedAmount),
        dueAmount: money(e.dueAmount),
        difference: money(e.difference),
        direction: e.direction,
      })),
      truncated,
    };
  }
}
