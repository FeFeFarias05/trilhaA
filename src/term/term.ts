export interface TermEvent {
  type: 'FINANCIAL_ADDENDUM' | 'EXTENSION' | 'SUSPENSION' | 'EARLY_TERMINATION';
  status: 'SUGGESTED' | 'APPROVED' | 'REJECTED' | 'OBSOLETE';
  startDate: Date | null;
  endDate: Date | null;
}

type OutOfTermReason = 'BEFORE_START' | 'AFTER_END' | 'SUSPENDED' | 'AFTER_CUTOFF';

function approved(events: TermEvent[], type: TermEvent['type']): TermEvent[] {
  return events.filter((e) => e.type === type && e.status === 'APPROVED');
}

function endTimes(events: TermEvent[]): number[] {
  return events.flatMap((e) => (e.endDate ? [e.endDate.getTime()] : []));
}

export function cutoffDate(events: TermEvent[]): Date | null {
  const ends = endTimes(approved(events, 'EARLY_TERMINATION'));
  return ends.length ? new Date(Math.min(...ends)) : null;
}

export function effectiveEnd(termWindow: { originalEndDate: Date; events: TermEvent[] }): Date {
  return new Date(
    Math.max(termWindow.originalEndDate.getTime(), ...endTimes(approved(termWindow.events, 'EXTENSION'))),
  );
}

export function isSuspendedOn(events: TermEvent[], date: Date): boolean {
  const t = date.getTime();
  return approved(events, 'SUSPENSION').some(
    (e) => e.startDate && e.endDate && e.startDate.getTime() <= t && t <= e.endDate.getTime(),
  );
}

export function evaluateTerm(
  termWindow: { startDate: Date; originalEndDate: Date; events: TermEvent[] },
  serviceDate: Date,
): { inForce: true } | { inForce: false; reason: OutOfTermReason } {
  const t = serviceDate.getTime();
  const cutoff = cutoffDate(termWindow.events);
  const end = effectiveEnd(termWindow).getTime();
  const suspended = isSuspendedOn(termWindow.events, serviceDate);

  if (t < termWindow.startDate.getTime()) return { inForce: false, reason: 'BEFORE_START' };
  if (cutoff && t > cutoff.getTime()) return { inForce: false, reason: 'AFTER_CUTOFF' };
  if (t > end) return { inForce: false, reason: 'AFTER_END' };
  if (suspended) return { inForce: false, reason: 'SUSPENDED' };
  return { inForce: true };
}
