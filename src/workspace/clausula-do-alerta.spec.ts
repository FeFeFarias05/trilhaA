import {
  ClausulaFonte,
  clausulaDoAlerta,
  EventoFonte,
  SEM_CLAUSULA_ENCONTRADA,
  SEM_CLAUSULA_OPERACIONAL,
} from './clausula-do-alerta';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const arquivo = 'c-contrato.pdf';

const clausulas: ClausulaFonte[] = [
  { tipo: 'PRAZO', nrAditivo: null, texto: 'prazo', nmArquivo: arquivo },
  { tipo: 'PRECO', nrAditivo: null, texto: 'preço original', nmArquivo: arquivo },
  { tipo: 'PRECO', nrAditivo: 'ADITIVO-1', texto: 'reajuste', nmArquivo: arquivo },
  { tipo: 'SLA', nrAditivo: null, texto: 'sla', nmArquivo: arquivo },
  { tipo: 'TETO', nrAditivo: null, texto: 'teto', nmArquivo: arquivo },
];

const evento = (parcial: Partial<EventoFonte>): EventoFonte => ({
  tipo: 'SUSPENSAO',
  status: 'APROVADO',
  dtInicio: d('2026-03-10'),
  dtFim: d('2026-03-20'),
  trechoLiteral: 'suspensão',
  nmArquivo: 'termo.pdf',
  ...parcial,
});

const base = { motivo: null, competencia: d('2026-03-15'), precoVigente: { nrAditivoOrigem: null }, clausulas, eventos: [] };

describe('clausulaDoAlerta', () => {
  it('E1 usa a cláusula do aditivo do preço vigente', () => {
    expect(
      clausulaDoAlerta({ ...base, codigo: 'E1', precoVigente: { nrAditivoOrigem: 'ADITIVO-1' } }).clausula?.texto,
    ).toBe('reajuste');
    expect(clausulaDoAlerta({ ...base, codigo: 'E1' }).clausula?.texto).toBe('preço original');
    expect(clausulaDoAlerta({ ...base, codigo: 'E1', precoVigente: null }).semClausula).toBe(SEM_CLAUSULA_ENCONTRADA);
  });

  it('devolve só tipo, texto e arquivo', () => {
    expect(clausulaDoAlerta({ ...base, codigo: 'E4' }).clausula).toEqual({ tipo: 'SLA', texto: 'sla', nmArquivo: arquivo });
  });

  it.each([
    ['E3', 'teto'],
    ['E4', 'sla'],
  ] as const)('%s usa a cláusula %s', (codigo, texto) => {
    expect(clausulaDoAlerta({ ...base, codigo }).clausula?.texto).toBe(texto);
  });

  it('E2 suspenso usa a suspensão aprovada que cobre a data', () => {
    const eventos = [
      evento({ status: 'SUGERIDO', trechoLiteral: 'sugerida' }),
      evento({ dtInicio: d('2026-04-01'), dtFim: d('2026-04-05'), trechoLiteral: 'outra' }),
      evento({}),
    ];
    expect(clausulaDoAlerta({ ...base, codigo: 'E2', motivo: 'SUSPENSO', eventos })).toEqual({
      clausula: { tipo: 'SUSPENSAO', texto: 'suspensão', nmArquivo: 'termo.pdf' },
      semClausula: null,
    });
  });

  it('E2 após corte e E8 usam o encerramento aprovado', () => {
    const eventos = [evento({ tipo: 'ENCERRAMENTO_ANTECIPADO', dtInicio: null, trechoLiteral: 'corte' })];
    expect(clausulaDoAlerta({ ...base, codigo: 'E2', motivo: 'APOS_CORTE', eventos }).clausula?.texto).toBe('corte');
    expect(clausulaDoAlerta({ ...base, codigo: 'E8', eventos }).clausula?.texto).toBe('corte');
  });

  it('com dois encerramentos, usa o que define o corte', () => {
    const eventos = [
      evento({ tipo: 'ENCERRAMENTO_ANTECIPADO', dtFim: d('2026-08-31'), trechoLiteral: 'tardio' }),
      evento({ tipo: 'ENCERRAMENTO_ANTECIPADO', dtFim: d('2026-06-30'), trechoLiteral: 'corte' }),
    ];
    expect(clausulaDoAlerta({ ...base, codigo: 'E8', eventos }).clausula?.texto).toBe('corte');
  });

  it('E2 com motivo desconhecido não chuta o prazo', () => {
    expect(clausulaDoAlerta({ ...base, codigo: 'E2', motivo: null }).semClausula).toBe(SEM_CLAUSULA_ENCONTRADA);
  });

  it.each(['APOS_FIM', 'ANTES_DO_INICIO'])('E2 %s usa o prazo', (motivo) => {
    expect(clausulaDoAlerta({ ...base, codigo: 'E2', motivo }).clausula?.texto).toBe('prazo');
  });

  it.each(['E5', 'E6', 'E7'] as const)('%s é regra operacional', (codigo) => {
    expect(clausulaDoAlerta({ ...base, codigo })).toEqual({ clausula: null, semClausula: SEM_CLAUSULA_OPERACIONAL });
  });

  it('sem cláusula cadastrada informa que não encontrou', () => {
    expect(clausulaDoAlerta({ ...base, codigo: 'E4', clausulas: [] })).toEqual({
      clausula: null,
      semClausula: SEM_CLAUSULA_ENCONTRADA,
    });
    expect(clausulaDoAlerta({ ...base, codigo: 'E2', motivo: 'SUSPENSO', eventos: [] }).semClausula).toBe(
      SEM_CLAUSULA_ENCONTRADA,
    );
  });
});
