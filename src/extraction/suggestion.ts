import { EventType } from '@prisma/client';

export interface Suggestion {
  type: EventType;
  startDate: string | null;
  endDate: string | null;
  amount: string | null;
  excerpt: string;
}

export const EVENT_TYPES: readonly EventType[] = ['SUSPENSION', 'EXTENSION', 'EARLY_TERMINATION', 'FINANCIAL_ADDENDUM'];

export type DiscardReason =
  'FORMAT' | 'INVALID_DATES' | 'EXCERPT_MISSING' | 'TYPE_NOT_IN_EXCERPT' | 'DATA_NOT_IN_EXCERPT' | 'DUPLICATE';

export class ExtractionFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
