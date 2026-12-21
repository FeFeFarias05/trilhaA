import { DiscardReason, Suggestion, EVENT_TYPES } from './suggestion';

export interface ExistingEvent {
  type: string;
  status: string;
  startDate: Date | null;
  endDate: Date | null;
  amount: { toFixed(places: number): string } | null;
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const TYPE_KEYWORD: Record<Suggestion['type'], RegExp> = {
  SUSPENSION: /suspens/i,
  EXTENSION: /prorrog/i,
  EARLY_TERMINATION: /encerr|rescis/i,
  FINANCIAL_ADDENDUM: /acr[eé]sc/i,
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const AMOUNT = /^\d{1,15}(\.\d{1,2})?$/;

const collapseSpaces = (text: string): string => text.replace(/\s+/g, ' ').trim();

const isValidDate = (v: string): boolean => {
  if (!ISO.test(v)) return false;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

function hasValidFormat(s: Suggestion): boolean {
  const dates = [s.startDate, s.endDate].filter((d): d is string => d !== null);
  if (!EVENT_TYPES.includes(s.type) || typeof s.excerpt !== 'string' || !s.excerpt.trim()) return false;
  if (dates.some((d) => !isValidDate(d)) || (s.amount !== null && !AMOUNT.test(s.amount))) return false;
  if (s.type === 'SUSPENSION') return s.startDate !== null && s.endDate !== null;
  if (s.type === 'FINANCIAL_ADDENDUM') return s.amount !== null;
  return s.endDate !== null;
}

function dateForms(iso: string): string[] {
  const [year, month, day] = iso.split('-');
  const d = Number(day);
  const longForm = `${MONTHS[Number(month) - 1]} de ${year}`;
  return [
    `${day}/${month}/${year}`,
    `${day}.${month}.${year}`,
    `${d} de ${longForm}`,
    `${day} de ${longForm}`,
    ...(d === 1 ? [`1º de ${longForm}`] : []),
  ];
}

function amountForms(amount: string): string[] {
  const [integer, cents = '00'] = amount.split('.');
  const fraction = cents.padEnd(2, '0');
  const thousands = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return [`${thousands},${fraction}`, `${integer},${fraction}`, ...(fraction === '00' ? [thousands, integer] : [])];
}

const escapeDots = (f: string): string => f.replace(/[.]/g, '\\.');

const contains = (excerpt: string, forms: string[]): boolean =>
  forms.some((f) => new RegExp(`(^|[^\\d.,/])${escapeDots(f)}(?!\\d|[.,/]\\d)`, 'i').test(excerpt));

const containsAmount = (excerpt: string, forms: string[]): boolean =>
  forms.some((f) => new RegExp(`R\\$\\s?${escapeDots(f)}(?!\\d|[.,]\\d)`).test(excerpt));

const day = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

const isDuplicate = (s: Suggestion, existingEvents: ExistingEvent[]): boolean =>
  existingEvents.some(
    (e) =>
      e.status !== 'REJECTED' &&
      e.status !== 'OBSOLETE' &&
      e.type === s.type &&
      day(e.startDate) === s.startDate &&
      day(e.endDate) === s.endDate &&
      (e.amount ? e.amount.toFixed(2) : null) === (s.amount === null ? null : Number(s.amount).toFixed(2)),
  );

export function verify(
  suggestions: Suggestion[],
  text: string,
  existingEvents: ExistingEvent[],
): { accepted: Suggestion[]; discards: Partial<Record<DiscardReason, number>> } {
  const normalizedText = collapseSpaces(text);
  const accepted: Suggestion[] = [];
  const discards: Partial<Record<DiscardReason, number>> = {};
  const discard = (reason: DiscardReason) => {
    discards[reason] = (discards[reason] ?? 0) + 1;
  };
  for (const s of suggestions) {
    if (!hasValidFormat(s)) discard('FORMAT');
    else if (s.startDate && s.endDate && s.startDate > s.endDate) discard('INVALID_DATES');
    else if (!normalizedText.includes(collapseSpaces(s.excerpt))) discard('EXCERPT_MISSING');
    else if (!TYPE_KEYWORD[s.type].test(s.excerpt)) discard('TYPE_NOT_IN_EXCERPT');
    else if (
      [s.startDate, s.endDate].some((d) => d !== null && !contains(s.excerpt, dateForms(d))) ||
      (s.amount !== null && !containsAmount(s.excerpt, amountForms(s.amount)))
    )
      discard('DATA_NOT_IN_EXCERPT');
    else if (isDuplicate(s, [...existingEvents, ...accepted.map(toExisting)])) discard('DUPLICATE');
    else accepted.push({ ...s, excerpt: collapseSpaces(s.excerpt) });
  }
  return { accepted, discards };
}

const toExisting = (s: Suggestion): ExistingEvent => ({
  type: s.type,
  status: 'SUGGESTED',
  startDate: s.startDate ? new Date(`${s.startDate}T00:00:00.000Z`) : null,
  endDate: s.endDate ? new Date(`${s.endDate}T00:00:00.000Z`) : null,
  amount: s.amount === null ? null : { toFixed: (c: number) => Number(s.amount).toFixed(c) },
});
