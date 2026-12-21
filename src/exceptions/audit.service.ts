import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { resolveRules } from '../domain/category-rules';
import { PrismaService } from '../prisma/prisma.service';
import { lockContracts, withRetry } from '../prisma/locks';
import { BalanceService } from '../balance/balance.service';
import { cutoffDate } from '../term/term';
import { currentPrice } from '../term/price';
import { runDetectors } from './run-detectors';
import { DetectorRegistry } from './detector-registry';
import { MovementContext, DetectedException } from './types';
import { ListExceptionsDto } from './dto/list-exceptions.dto';

export interface AuditResult {
  exceptions: DetectedException[];
  pendingItems: { movementId: number; reason: 'NO_PRICE_IN_FORCE' }[];
}

const key = (movementId: number, code: string): string => `${movementId}:${code}`;

@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly balance: BalanceService,
    private readonly registry: DetectorRegistry,
  ) {}

  audit(contractCode: string, region?: string): Promise<AuditResult> {
    return withRetry(() =>
      this.prisma.$transaction((tx) => this.auditIn(tx, contractCode, region), { timeout: 30000, maxWait: 10000 }),
    );
  }

  private async auditIn(tx: Prisma.TransactionClient, contractCode: string, region?: string): Promise<AuditResult> {
    await lockContracts(tx, [contractCode]);
    const contract = await tx.contract.findUnique({
      where: { contractCode },
      include: { category: true },
    });
    if (!contract || (region !== undefined && contract.regionCode !== region)) {
      throw new NotFoundException('contrato não encontrado');
    }
    const rules = resolveRules(contract.category);
    const [events, prices, measurements, movements] = await Promise.all([
      tx.contractEvent.findMany({ where: { contractCode, status: 'APPROVED' } }),
      tx.lpuPrice.findMany({ where: { contractCode } }),
      tx.measurement.findMany({ where: { contractCode } }),
      tx.invoiceMovement.findMany({ where: { contractCode } }),
    ]);
    const { totalCeiling, entries } = await this.balance.consolidate(contractCode, tx);

    const termWindow = { startDate: contract.startDate, originalEndDate: contract.originalEndDate, events };
    const cutoff = cutoffDate(events);
    const measurementsById = new Map(measurements.map((m) => [m.measurementId, m]));

    const contexts: MovementContext[] = [];
    const pendingItems: AuditResult['pendingItems'] = [];
    for (const movement of movements) {
      const measurement = (movement.measurementRefId && measurementsById.get(movement.measurementRefId)) || null;
      const price = measurement
        ? (currentPrice(prices, measurement.serviceItemCode, measurement.serviceDate)?.unitPrice ?? null)
        : null;
      if (measurement && price === null && movement.movementType === 'INVOICE') {
        pendingItems.push({ movementId: movement.id, reason: 'NO_PRICE_IN_FORCE' });
      }
      contexts.push({ movement, measurement, currentPrice: price, rules, termWindow, cutoff });
    }
    const exceptions = runDetectors(
      contexts,
      { totalCeiling, movements, entries },
      this.registry.detectorsFor(contract.categoryCode),
    );

    await this.persist(tx, contractCode, exceptions, pendingItems);
    return { exceptions, pendingItems };
  }

  private async persist(
    tx: Prisma.TransactionClient,
    contractCode: string,
    exceptions: DetectedException[],
    pendingItems: AuditResult['pendingItems'],
  ): Promise<void> {
    const detected = new Map(exceptions.map((e) => [key(e.movementId, e.code), e]));
    const existingEvents = await tx.exception.findMany({ where: { contractCode } });
    const byKey = new Map(existingEvents.map((e) => [key(e.movementId, e.code), e]));

    const notDetected = existingEvents
      .filter((e) => e.status === 'OPEN' && !detected.has(key(e.movementId, e.code)))
      .map((e) => e.id);
    await tx.exception.deleteMany({
      where: { id: { in: notDetected }, status: 'OPEN', decisions: { none: {} } },
    });
    await tx.exception.updateMany({
      where: { id: { in: notDetected }, status: 'OPEN' },
      data: { obsolete: true },
    });

    for (const [k, d] of detected) {
      const fields = {
        severity: d.severity,
        direction: d.direction,
        chargedAmount: d.chargedAmount,
        dueAmount: d.dueAmount,
        difference: d.difference,
        calculationMemo: d.memo as unknown as Prisma.InputJsonValue,
      };
      const current = byKey.get(k);
      if (!current) {
        await tx.exception.create({
          data: { contractCode, movementId: d.movementId, code: d.code, ...fields },
        });
      } else if (current.status === 'OPEN') {
        await tx.exception.updateMany({
          where: { id: current.id, status: 'OPEN' },
          data: { ...fields, obsolete: false },
        });
      } else if (current.obsolete) {
        await tx.exception.update({ where: { id: current.id }, data: { obsolete: false } });
      }
    }

    const ids = pendingItems.map((p) => p.movementId);
    await tx.pendingItem.deleteMany({ where: { contractCode, movementId: { notIn: ids } } });
    await tx.pendingItem.createMany({
      data: pendingItems.map((p) => ({ contractCode, movementId: p.movementId, reason: p.reason })),
      skipDuplicates: true,
    });
  }

  async list(filters: ListExceptionsDto) {
    return this.prisma.exception.findMany({
      where: {
        ...(filters.contractCode && { contractCode: filters.contractCode }),
        ...(filters.regionCode && { contract: { regionCode: filters.regionCode } }),
      },
      include: { contract: { select: { regionCode: true } } },
      orderBy: [{ severity: 'asc' }, { movementId: 'asc' }, { code: 'asc' }],
      take: 500,
    });
  }

  listPendingItems(filters: ListExceptionsDto) {
    return this.prisma.pendingItem.findMany({
      where: {
        ...(filters.contractCode && { contractCode: filters.contractCode }),
        ...(filters.regionCode && { contract: { regionCode: filters.regionCode } }),
      },
      include: { movement: true, contract: { select: { regionCode: true } } },
      orderBy: [{ contractCode: 'asc' }, { movementId: 'asc' }],
      take: 500,
    });
  }
}
