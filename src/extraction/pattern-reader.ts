import { EventType } from '@prisma/client';
import { Suggestion } from './suggestion';

export const MOCK_SOURCE = 'mock: leitor de padrões';

const DATE = '(\\d{2}/\\d{2}/\\d{4})';

const PATTERNS: {
  type: EventType;
  regex: RegExp;
  build: (m: RegExpExecArray) => Omit<Suggestion, 'type' | 'excerpt'>;
}[] = [
  {
    type: 'SUSPENSION',
    regex: new RegExp(`suspens\\w*[^.]{0,300}?\\bde ${DATE} a ${DATE}`, 'i'),
    build: (m) => ({ startDate: iso(m[1]), endDate: iso(m[2]), amount: null }),
  },
  {
    type: 'EXTENSION',
    regex: new RegExp(`prorrogad\\w*[^.]{0,300}?\\baté ${DATE}`, 'i'),
    build: (m) => ({ startDate: null, endDate: iso(m[1]), amount: null }),
  },
  {
    type: 'EARLY_TERMINATION',
    regex: new RegExp(`encerrad\\w* antecipadamente em ${DATE}`, 'i'),
    build: (m) => ({ startDate: null, endDate: iso(m[1]), amount: null }),
  },
  {
    type: 'FINANCIAL_ADDENDUM',
    regex: /acr[eé]sc\w*[^.]{0,300}?R\$\s?(\d{1,3}(?:\.\d{3})*,\d{2})/i,
    build: (m) => ({
      startDate: null,
      endDate: null,
      amount: m[1].replace(/\./g, '').replace(',', '.'),
    }),
  },
];

function iso(date: string): string {
  const [day, month, year] = date.split('/');
  return `${year}-${month}-${day}`;
}

const sentences = (text: string): string[] =>
  text
    .split(/(?<=[.;])\s+(?=[A-ZÀ-Ú])/)
    .map((f) => f.trim())
    .filter(Boolean);

export function readPatterns(text: string): Suggestion[] {
  return sentences(text).flatMap((excerpt) =>
    PATTERNS.flatMap(({ type, regex, build }) => {
      const m = regex.exec(excerpt);
      return m ? [{ type, ...build(m), excerpt }] : [];
    }),
  );
}
