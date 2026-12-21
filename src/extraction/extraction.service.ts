import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { EnvVars } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';
import { lockContracts, withRetry } from '../prisma/locks';
import { verify } from './verify';
import { extractWithGemini } from './gemini';
import { readPatterns, MOCK_SOURCE } from './pattern-reader';
import { mask } from './mask';
import { ExtractionFailure, Suggestion } from './suggestion';

export interface ExtractionConfig {
  mode: 'mock' | 'real';
  key?: string;
  model: string;
  retryDelaysMs: number[];
}

export const configFromEnv = (config: ConfigService<EnvVars, true>): ExtractionConfig => ({
  mode: config.get('GEMINI_MODE', { infer: true }),
  key: config.get('GEMINI_API_KEY', { infer: true }),
  model: config.get('GEMINI_MODEL', { infer: true }),
  retryDelaysMs: [2000, 4000],
});

const CLAIM_TIMEOUT_MS = 5 * 60 * 1000;

const shouldRetry = (code: string): boolean => !/^HTTP_4\d\d$/.test(code) || code === 'HTTP_408' || code === 'HTTP_429';

class ClaimLost extends Error {}

interface Claim {
  attachmentId: string;
  textHash: string;
  status: 'PROCESSING';
}

const hash = (text: string): string => createHash('sha256').update(text).digest('hex');

export async function markPending(tx: Prisma.TransactionClient): Promise<void> {
  const documents = await tx.gedDocument.findMany({
    orderBy: { attachmentId: 'asc' },
    select: {
      attachmentId: true,
      contractCode: true,
      textContent: true,
      extraction: { select: { textHash: true } },
    },
  });
  for (const d of documents) {
    const text = d.textContent?.trim();
    const newHash = text ? hash(text) : null;
    if ((d.extraction?.textHash ?? null) === newHash) continue;
    const pending = {
      textHash: newHash ?? '',
      status: 'PENDING' as const,
      attempts: 0,
      error: null,
      suggestedCount: 0,
      discards: {},
    };
    const pendingEvents = await tx.contractEvent.findMany({
      where: { attachmentId: d.attachmentId, source: 'AI', status: 'SUGGESTED' },
      select: { id: true },
    });
    await tx.contractEvent.updateMany({
      where: { id: { in: pendingEvents.map((p) => p.id) } },
      data: { status: 'OBSOLETE' },
    });
    await tx.suggestionDecision.createMany({
      data: pendingEvents.map((p) => ({
        eventId: p.id,
        decider: 'sistema',
        decision: 'MARK_OBSOLETE' as const,
        comment: 'o texto do documento mudou',
      })),
    });
    if (newHash === null) {
      await tx.documentExtraction.delete({ where: { attachmentId: d.attachmentId } });
      continue;
    }
    await tx.documentExtraction.upsert({
      where: { attachmentId: d.attachmentId },
      create: { attachmentId: d.attachmentId, ...pending },
      update: pending,
    });
  }
}

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ExtractionConfig,
  ) {}

  get source(): string {
    return this.config.mode === 'real' ? this.config.model : MOCK_SOURCE;
  }

  async releaseStuck(): Promise<void> {
    await this.prisma.documentExtraction.updateMany({
      where: {
        status: 'PROCESSING',
        updatedAt: { lt: new Date(Date.now() - CLAIM_TIMEOUT_MS) },
      },
      data: { status: 'PENDING' },
    });
  }

  async processPending(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (let r = await this.claimNext(); r; r = await this.claimNext()) await this.processClaim(r);
    } finally {
      this.running = false;
    }
  }

  async failures(region?: string) {
    const rows = await this.prisma.documentExtraction.findMany({
      where: {
        status: 'FAILED',
        ...(region !== undefined && {
          document: { contract: { regionCode: region } },
        }),
      },
      include: {
        document: { include: { contract: { select: { regionCode: true } } } },
      },
      orderBy: { attachmentId: 'asc' },
    });
    return rows.map((l) => ({
      attachmentId: l.attachmentId,
      contractCode: l.document.contractCode,
      regionCode: l.document.contract.regionCode,
      fileName: l.document.fileName,
      attempts: l.attempts,
      error: l.error,
      updatedAt: l.updatedAt,
    }));
  }

  async retry(attachmentId: string, region?: string) {
    const exists = await this.prisma.documentExtraction.findFirst({
      where: {
        attachmentId,
        ...(region !== undefined && {
          document: { contract: { regionCode: region } },
        }),
      },
      select: { attachmentId: true },
    });
    if (!exists) throw new NotFoundException('documento não encontrado');
    const { count } = await this.prisma.documentExtraction.updateMany({
      where: { attachmentId, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, error: null },
    });
    if (count === 0) throw new ConflictException('o documento não está com falha');
    this.processPending().catch((error: unknown) =>
      this.logger.error(`extraction processor failed: ${error instanceof Error ? error.name : 'unknown'}`),
    );
    return { attachmentId, status: 'PENDING' as const };
  }

  private async claimNext(): Promise<Claim | null> {
    for (;;) {
      const next = await this.prisma.documentExtraction.findFirst({
        where: { status: 'PENDING' },
        orderBy: [{ updatedAt: 'asc' }, { attachmentId: 'asc' }],
        select: { attachmentId: true, textHash: true },
      });
      if (!next) return null;
      const { count } = await this.prisma.documentExtraction.updateMany({
        where: { ...next, status: 'PENDING' },
        data: { status: 'PROCESSING' },
      });
      if (count === 1) return { ...next, status: 'PROCESSING' };
    }
  }

  private async extract(text: string): Promise<Suggestion[]> {
    if (this.config.mode !== 'real') return readPatterns(text);
    return extractWithGemini(this.config.key ?? '', this.config.model, text);
  }

  private async processClaim(claim: Claim): Promise<void> {
    const { attachmentId } = claim;
    try {
      await this.extractDocument(attachmentId, claim);
    } catch (error) {
      if (error instanceof ClaimLost) return;
      this.logger.error(
        `extraction of ${attachmentId} failed: INTERNAL (${error instanceof Error ? error.name : 'unknown'})`,
      );
      await this.prisma.documentExtraction.updateMany({
        where: claim,
        data: { status: 'FAILED', error: 'INTERNAL' },
      });
    }
  }

  private async extractDocument(attachmentId: string, claim: Claim): Promise<void> {
    const document = await this.prisma.gedDocument.findUniqueOrThrow({
      where: { attachmentId },
    });
    const text = mask(document.textContent ?? '');
    let suggestions: Suggestion[] | null = null;
    let code = 'UNKNOWN';
    let attempts = 0;
    while (suggestions === null && attempts < this.config.retryDelaysMs.length + 1) {
      if (attempts > 0) await sleep(this.config.retryDelaysMs[attempts - 1]);
      attempts += 1;
      try {
        suggestions = await this.extract(text);
      } catch (error) {
        code = error instanceof ExtractionFailure ? error.code : 'UNKNOWN';
        if (!shouldRetry(code)) break;
      }
    }
    if (suggestions === null) {
      this.logger.warn(`extraction of ${attachmentId} failed: ${code}`);
      await this.prisma.documentExtraction.updateMany({
        where: claim,
        data: {
          status: 'FAILED',
          attempts,
          error: code,
          model: this.source,
        },
      });
      return;
    }
    const foundSuggestions = suggestions;
    await withRetry(() =>
      this.prisma.$transaction(
        async (tx) => {
          await lockContracts(tx, [document.contractCode]);
          const { count } = await tx.documentExtraction.updateMany({
            where: claim,
            data: {
              status: 'EXTRACTED',
              attempts,
              error: null,
              model: this.source,
            },
          });
          if (count === 0) throw new ClaimLost();
          const existingEvents = await tx.contractEvent.findMany({
            where: { contractCode: document.contractCode },
          });
          const { accepted, discards } = verify(foundSuggestions, text, existingEvents);
          await tx.contractEvent.createMany({
            data: accepted.map((s) => ({
              contractCode: document.contractCode,
              attachmentId,
              type: s.type,
              startDate: s.startDate ? new Date(`${s.startDate}T00:00:00.000Z`) : null,
              endDate: s.endDate ? new Date(`${s.endDate}T00:00:00.000Z`) : null,
              amount: s.amount,
              source: 'AI' as const,
              status: 'SUGGESTED' as const,
              extractionSource: this.source,
              literalExcerpt: s.excerpt,
            })),
          });
          await tx.documentExtraction.update({
            where: { attachmentId },
            data: { suggestedCount: accepted.length, discards },
          });
        },
        { timeout: 30000, maxWait: 10000 },
      ),
    );
  }
}
