import { EventoVigencia, avaliarVigencia, dataCorte } from './vigencia';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const evento = (
  tipo: EventoVigencia['tipo'],
  dtInicio: string | null,
  dtFim: string | null,
  status: EventoVigencia['status'] = 'APROVADO',
): EventoVigencia => ({
  tipo,
  status,
  dtInicio: dtInicio ? d(dtInicio) : null,
  dtFim: dtFim ? d(dtFim) : null,
});

const janela = (eventos: EventoVigencia[]) => ({
  dtInicio: d('2026-01-01'),
  dtFimOriginal: d('2026-03-31'),
  eventos,
});

describe('avaliarVigencia', () => {
  it('vigente dentro da janela original', () => {
    expect(avaliarVigencia(janela([]), d('2026-02-01'))).toEqual({ vigente: true });
  });

  it('ANTES_DO_INICIO', () => {
    expect(avaliarVigencia(janela([]), d('2025-12-31'))).toEqual({
      vigente: false,
      motivo: 'ANTES_DO_INICIO',
    });
  });

  it('prorrogação aprovada estende o fim', () => {
    const j = janela([evento('PRORROGACAO', null, '2026-06-30')]);
    expect(avaliarVigencia(j, d('2026-05-15'))).toEqual({ vigente: true });
    expect(avaliarVigencia(j, d('2026-07-02'))).toEqual({ vigente: false, motivo: 'APOS_FIM' });
  });

  it('usa a maior prorrogação aprovada', () => {
    const j = janela([
      evento('PRORROGACAO', null, '2026-06-30'),
      evento('PRORROGACAO', null, '2026-09-30'),
    ]);
    expect(avaliarVigencia(j, d('2026-08-01'))).toEqual({ vigente: true });
  });

  it('suspensão aprovada inclui as duas pontas', () => {
    const j = janela([evento('SUSPENSAO', '2026-03-10', '2026-03-20')]);
    const suspenso = { vigente: false, motivo: 'SUSPENSO' };
    expect(avaliarVigencia(j, d('2026-03-10'))).toEqual(suspenso);
    expect(avaliarVigencia(j, d('2026-03-20'))).toEqual(suspenso);
    expect(avaliarVigencia(j, d('2026-03-09'))).toEqual({ vigente: true });
    expect(avaliarVigencia(j, d('2026-03-21'))).toEqual({ vigente: true });
  });

  it.each(['SUGERIDO', 'REJEITADO'] as const)('ignora suspensão %s', (status) => {
    const j = janela([evento('SUSPENSAO', '2026-03-10', '2026-03-20', status)]);
    expect(avaliarVigencia(j, d('2026-03-15'))).toEqual({ vigente: true });
  });

  it('ignora prorrogação não aprovada', () => {
    const j = janela([evento('PRORROGACAO', null, '2026-06-30', 'SUGERIDO')]);
    expect(avaliarVigencia(j, d('2026-05-15'))).toEqual({ vigente: false, motivo: 'APOS_FIM' });
  });

  it('suspensão dentro da prorrogação dá SUSPENSO e depois dela dá APOS_FIM', () => {
    const j = janela([
      evento('PRORROGACAO', null, '2026-06-30'),
      evento('SUSPENSAO', '2026-05-10', '2026-05-20'),
      evento('SUSPENSAO', '2026-07-10', '2026-07-20'),
    ]);
    expect(avaliarVigencia(j, d('2026-05-15'))).toEqual({ vigente: false, motivo: 'SUSPENSO' });
    expect(avaliarVigencia(j, d('2026-07-15'))).toEqual({ vigente: false, motivo: 'APOS_FIM' });
  });

  it('execução após corte e fim dá APOS_CORTE', () => {
    const j = janela([evento('ENCERRAMENTO_ANTECIPADO', null, '2026-02-28')]);
    expect(avaliarVigencia(j, d('2026-05-01'))).toEqual({ vigente: false, motivo: 'APOS_CORTE' });
  });

  it('ANTES_DO_INICIO prevalece sobre suspensão coincidente', () => {
    const j = janela([evento('SUSPENSAO', '2025-12-01', '2026-01-10')]);
    expect(avaliarVigencia(j, d('2025-12-15'))).toEqual({ vigente: false, motivo: 'ANTES_DO_INICIO' });
  });

  it('ignora prorrogação rejeitada', () => {
    const j = janela([evento('PRORROGACAO', null, '2026-06-30', 'REJEITADO')]);
    expect(avaliarVigencia(j, d('2026-05-15'))).toEqual({ vigente: false, motivo: 'APOS_FIM' });
  });

  it('corte aprovado permite o próprio dia e bloqueia o seguinte', () => {
    const j = janela([
      evento('PRORROGACAO', null, '2026-12-31'),
      evento('ENCERRAMENTO_ANTECIPADO', null, '2026-06-30'),
    ]);
    expect(avaliarVigencia(j, d('2026-06-30'))).toEqual({ vigente: true });
    expect(avaliarVigencia(j, d('2026-07-01'))).toEqual({ vigente: false, motivo: 'APOS_CORTE' });
  });
});

describe('dataCorte', () => {
  it('null sem encerramento aprovado', () => {
    expect(dataCorte([])).toBeNull();
    expect(dataCorte([evento('ENCERRAMENTO_ANTECIPADO', null, '2026-06-30', 'SUGERIDO')])).toBeNull();
  });

  it('devolve o dtFim do encerramento aprovado', () => {
    expect(dataCorte([evento('ENCERRAMENTO_ANTECIPADO', null, '2026-06-30')])).toEqual(d('2026-06-30'));
  });

  it('com vários, vale o mais cedo', () => {
    const eventos = [
      evento('ENCERRAMENTO_ANTECIPADO', null, '2026-06-30'),
      evento('ENCERRAMENTO_ANTECIPADO', null, '2026-05-31'),
    ];
    expect(dataCorte(eventos)).toEqual(d('2026-05-31'));
  });
});
