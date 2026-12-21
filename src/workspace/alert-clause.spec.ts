import {
  SourceClause,
  clauseForAlert,
  SourceEvent,
  CLAUSE_NOT_FOUND,
  OPERATIONAL_RULE_WITHOUT_CLAUSE,
} from './alert-clause';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const file = 'c-contrato.pdf';

const clauses: SourceClause[] = [
  { type: 'TERM', addendumNumber: null, text: 'prazo', fileName: file },
  { type: 'PRICE', addendumNumber: null, text: 'preço original', fileName: file },
  { type: 'PRICE', addendumNumber: 'ADITIVO-1', text: 'reajuste', fileName: file },
  { type: 'SLA', addendumNumber: null, text: 'sla', fileName: file },
  { type: 'CEILING', addendumNumber: null, text: 'teto', fileName: file },
];

const event = (partial: Partial<SourceEvent>): SourceEvent => ({
  type: 'SUSPENSION',
  status: 'APPROVED',
  startDate: d('2026-03-10'),
  endDate: d('2026-03-20'),
  literalExcerpt: 'suspensão',
  fileName: 'termo.pdf',
  ...partial,
});

const base = {
  reason: null,
  serviceDate: d('2026-03-15'),
  currentPrice: { sourceAddendumNumber: null },
  clauses,
  events: [],
};

describe('clauseForAlert', () => {
  it('E1 usa a cláusula do aditivo do preço vigente', () => {
    expect(
      clauseForAlert({ ...base, code: 'E1', currentPrice: { sourceAddendumNumber: 'ADITIVO-1' } }).clause?.text,
    ).toBe('reajuste');
    expect(clauseForAlert({ ...base, code: 'E1' }).clause?.text).toBe('preço original');
    expect(clauseForAlert({ ...base, code: 'E1', currentPrice: null }).noClauseReason).toBe(CLAUSE_NOT_FOUND);
  });

  it('devolve só tipo, texto e arquivo', () => {
    expect(clauseForAlert({ ...base, code: 'E4' }).clause).toEqual({ type: 'SLA', text: 'sla', fileName: file });
  });

  it.each([
    ['E3', 'teto'],
    ['E4', 'sla'],
  ] as const)('%s usa a cláusula %s', (code, text) => {
    expect(clauseForAlert({ ...base, code }).clause?.text).toBe(text);
  });

  it('E2 suspenso usa a suspensão aprovada que cobre a data', () => {
    const events = [
      event({ status: 'SUGGESTED', literalExcerpt: 'sugerida' }),
      event({ startDate: d('2026-04-01'), endDate: d('2026-04-05'), literalExcerpt: 'outra' }),
      event({}),
    ];
    expect(clauseForAlert({ ...base, code: 'E2', reason: 'SUSPENDED', events })).toEqual({
      clause: { type: 'SUSPENSION', text: 'suspensão', fileName: 'termo.pdf' },
      noClauseReason: null,
    });
  });

  it('E2 após corte e E8 usam o encerramento aprovado', () => {
    const events = [event({ type: 'EARLY_TERMINATION', startDate: null, literalExcerpt: 'corte' })];
    expect(clauseForAlert({ ...base, code: 'E2', reason: 'AFTER_CUTOFF', events }).clause?.text).toBe('corte');
    expect(clauseForAlert({ ...base, code: 'E8', events }).clause?.text).toBe('corte');
  });

  it('com dois encerramentos, usa o que define o corte', () => {
    const events = [
      event({ type: 'EARLY_TERMINATION', endDate: d('2026-08-31'), literalExcerpt: 'tardio' }),
      event({ type: 'EARLY_TERMINATION', endDate: d('2026-06-30'), literalExcerpt: 'corte' }),
    ];
    expect(clauseForAlert({ ...base, code: 'E8', events }).clause?.text).toBe('corte');
  });

  it('E2 com motivo desconhecido não chuta o prazo', () => {
    expect(clauseForAlert({ ...base, code: 'E2', reason: null }).noClauseReason).toBe(CLAUSE_NOT_FOUND);
  });

  it.each(['AFTER_END', 'BEFORE_START'])('E2 %s usa o prazo', (reason) => {
    expect(clauseForAlert({ ...base, code: 'E2', reason }).clause?.text).toBe('prazo');
  });

  it.each(['E5', 'E6', 'E7'] as const)('%s é regra operacional', (code) => {
    expect(clauseForAlert({ ...base, code })).toEqual({
      clause: null,
      noClauseReason: OPERATIONAL_RULE_WITHOUT_CLAUSE,
    });
  });

  it('sem cláusula cadastrada informa que não encontrou', () => {
    expect(clauseForAlert({ ...base, code: 'E4', clauses: [] })).toEqual({
      clause: null,
      noClauseReason: CLAUSE_NOT_FOUND,
    });
    expect(clauseForAlert({ ...base, code: 'E2', reason: 'SUSPENDED', events: [] }).noClauseReason).toBe(
      CLAUSE_NOT_FOUND,
    );
  });
});
