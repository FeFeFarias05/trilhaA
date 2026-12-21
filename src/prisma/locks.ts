import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { setTimeout as sleep } from 'node:timers/promises';

const MAX_ATTEMPTS = 3;
const RETRYABLE = new Set(['40P01', '40001']);
const LOCK_NOT_AVAILABLE = '55P03';

const postgresCode = (error: unknown): string | undefined => {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return undefined;
  if (error.code === 'P2034') return '40001';
  const code = error.meta?.code;
  return typeof code === 'string' ? code : undefined;
};

export async function lockContracts(tx: Prisma.TransactionClient, codes: string[]): Promise<void> {
  await tx.$executeRaw`SET LOCAL lock_timeout = '10s'`;
  for (const code of [...new Set(codes)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${code}))`;
  }
}

export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const code = postgresCode(error);
      if (code === LOCK_NOT_AVAILABLE) throw new ConflictException('contrato ocupado, tente de novo');
      if (code === undefined || !RETRYABLE.has(code) || attempt >= MAX_ATTEMPTS) throw error;
      await sleep(20 + Math.random() * 100);
    }
  }
}
