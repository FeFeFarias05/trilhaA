export function currentPrice<T extends { serviceItemCode: string; termStartDate: Date; termEndDate: Date | null }>(
  prices: T[],
  serviceItemCode: string,
  serviceDate: Date,
): T | null {
  const t = serviceDate.getTime();
  let best: T | null = null;
  for (const p of prices) {
    if (p.serviceItemCode !== serviceItemCode) continue;
    if (p.termStartDate.getTime() > t) continue;
    if (p.termEndDate !== null && p.termEndDate.getTime() < t) continue;
    if (best === null || p.termStartDate.getTime() > best.termStartDate.getTime()) {
      best = p;
    }
  }
  return best;
}
