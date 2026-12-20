import { Prisma } from '@prisma/client';
import { EventoVigencia } from '../../vigencia/vigencia';
import { resolverRegras } from '../../dominio/regras-categoria';
import { ContextoMovimento, MedicaoDado, MovimentoFaturaDado } from '../tipos';
import * as vigencia from './vigencia';

const regrasCom = (prazoResidualDias: number) =>
  resolverRegras({
    slaMetaPct: new Prisma.Decimal(98),
    regraDescontoSla: 'PROPORCIONAL',
    regraArredondamento: 'MEIO_PARA_CIMA',
    prazoResidualDias,
  });

const semJanela = { dtInicio: new Date('2000-01-01'), dtFimOriginal: new Date('2100-01-01'), eventos: [] };

const detectarForaVigencia = (c: {
  movimento: MovimentoFaturaDado;
  boletim: MedicaoDado | null;
  janela: ContextoMovimento['janela'];
}) => vigencia.detectarForaVigencia({ ...c, precoVigente: null, regras: regrasCom(0), corte: null });

const detectarResidualForaDoPrazo = (c: {
  movimento: MovimentoFaturaDado;
  boletim: MedicaoDado | null;
  corte: Date | null;
  prazoResidualDias: number;
}) =>
  vigencia.detectarResidualForaDoPrazo({
    movimento: c.movimento,
    boletim: c.boletim,
    corte: c.corte,
    precoVigente: null,
    regras: regrasCom(c.prazoResidualDias),
    janela: semJanela,
  });

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const movimento = (emissao: string, tipo: 'FATURA' | 'ESTORNO' = 'FATURA'): MovimentoFaturaDado => ({
  id: 1,
  nrDocMiro: 'MIRO-1',
  cdContrato: 'C1',
  idBoletimRef: 'B1',
  tpMovimento: tipo,
  dtEmissaoNf: d(emissao),
  qtdFaturada: new Prisma.Decimal(10),
  vlUnitarioCobrado: new Prisma.Decimal(100),
  vlTotalMovimento: new Prisma.Decimal(1000),
});

const boletim = (execucao: string): MedicaoDado => ({
  idBoletim: 'B1',
  cdItemServico: 'I1',
  dtExecucaoServico: d(execucao),
  qtdMedida: new Prisma.Decimal(10),
  pctSlaAtingido: new Prisma.Decimal(100),
});

const evento = (
  tipo: EventoVigencia['tipo'],
  dtInicio: string | null,
  dtFim: string | null,
): EventoVigencia => ({
  tipo,
  status: 'APROVADO',
  dtInicio: dtInicio ? d(dtInicio) : null,
  dtFim: dtFim ? d(dtFim) : null,
});

const janela = (eventos: EventoVigencia[] = []) => ({
  dtInicio: d('2026-01-01'),
  dtFimOriginal: d('2026-03-31'),
  eventos,
});

describe('detectarForaVigencia', () => {
  it('gera E2 ALTA com motivo APOS_FIM quando a execução é após a prorrogação', () => {
    const r = detectarForaVigencia({
      movimento: movimento('2026-06-01'),
      boletim: boletim('2026-05-15'),
      janela: janela([evento('PRORROGACAO', null, '2026-04-30')]),
    });
    expect(r?.codigo).toBe('E2');
    expect(r?.gravidade).toBe('ALTA');
    expect(r?.sentido).toBeNull();
    expect(r?.valorCobrado?.toFixed(2)).toBe('1000.00');
    expect(r?.valorDevido).toBeNull();
    expect(r?.diferenca).toBeNull();
    expect(r?.memoria.entradas.motivo).toBe('APOS_FIM');
    expect(r?.memoria.entradas.dtExecucaoServico).toBe('2026-05-15');
    expect(r?.memoria.entradas.idBoletim).toBe('B1');
  });

  it('gera E2 quando a execução cai dentro da suspensão aprovada', () => {
    const r = detectarForaVigencia({
      movimento: movimento('2026-03-01'),
      boletim: boletim('2026-02-10'),
      janela: janela([evento('SUSPENSAO', '2026-02-01', '2026-02-28')]),
    });
    expect(r?.codigo).toBe('E2');
    expect(r?.memoria.entradas.motivo).toBe('SUSPENSO');
  });

  it('gera E2 com motivo ANTES_DO_INICIO', () => {
    const r = detectarForaVigencia({
      movimento: movimento('2026-02-01'),
      boletim: boletim('2025-12-20'),
      janela: janela(),
    });
    expect(r?.memoria.entradas.motivo).toBe('ANTES_DO_INICIO');
  });

  it('gera E2 com motivo APOS_CORTE', () => {
    const r = detectarForaVigencia({
      movimento: movimento('2026-03-10'),
      boletim: boletim('2026-03-05'),
      janela: janela([evento('ENCERRAMENTO_ANTECIPADO', null, '2026-02-28')]),
    });
    expect(r?.memoria.entradas.motivo).toBe('APOS_CORTE');
  });

  it('avalia a data de execução e não a de emissão', () => {
    expect(
      detectarForaVigencia({
        movimento: movimento('2026-09-01'),
        boletim: boletim('2026-02-10'),
        janela: janela(),
      }),
    ).toBeNull();
  });

  it('retorna null quando vigente, sem boletim ou estorno', () => {
    expect(
      detectarForaVigencia({ movimento: movimento('2026-02-02'), boletim: boletim('2026-02-01'), janela: janela() }),
    ).toBeNull();
    expect(detectarForaVigencia({ movimento: movimento('2026-06-01'), boletim: null, janela: janela() })).toBeNull();
    expect(
      detectarForaVigencia({
        movimento: movimento('2026-06-01', 'ESTORNO'),
        boletim: boletim('2026-05-15'),
        janela: janela(),
      }),
    ).toBeNull();
  });
});

describe('detectarResidualForaDoPrazo', () => {
  const run = (emissao: string, prazo: number, execucao = '2026-06-20', corte: string | null = '2026-06-30') =>
    detectarResidualForaDoPrazo({
      movimento: movimento(emissao),
      boletim: boletim(execucao),
      corte: corte ? d(corte) : null,
      prazoResidualDias: prazo,
    });

  it('prazo 60: emissão no último dia válido dá null, um dia depois dá E8 MEDIA', () => {
    expect(run('2026-08-29', 60)).toBeNull();
    const r = run('2026-08-30', 60);
    expect(r?.codigo).toBe('E8');
    expect(r?.gravidade).toBe('MEDIA');
    expect(r?.valorCobrado?.toFixed(2)).toBe('1000.00');
    expect(r?.memoria.entradas.corte).toBe('2026-06-30');
    expect(r?.memoria.entradas.prazoResidualDias).toBe('60');
    expect(r?.memoria.entradas.limiteResidual).toBe('2026-08-29');
    expect(r?.memoria.entradas.dtEmissaoNf).toBe('2026-08-30');
    expect(r?.memoria.entradas.dtExecucaoServico).toBe('2026-06-20');
  });

  it('execução exatamente no dia do corte com emissão tardia ainda gera E8', () => {
    expect(run('2026-12-15', 90, '2026-06-30')?.codigo).toBe('E8');
  });

  it('prazo 90: emissão 10/07 dá null e 15/12 dá E8', () => {
    expect(run('2026-07-10', 90)).toBeNull();
    expect(run('2026-12-15', 90)?.codigo).toBe('E8');
  });

  it('não dispara com execução após o corte, corte nulo, sem boletim ou estorno', () => {
    expect(run('2026-12-15', 90, '2026-07-01')).toBeNull();
    expect(run('2026-12-15', 90, '2026-06-20', null)).toBeNull();
    expect(
      detectarResidualForaDoPrazo({
        movimento: movimento('2026-12-15'),
        boletim: null,
        corte: d('2026-06-30'),
        prazoResidualDias: 90,
      }),
    ).toBeNull();
    expect(
      detectarResidualForaDoPrazo({
        movimento: movimento('2026-12-15', 'ESTORNO'),
        boletim: boletim('2026-06-20'),
        corte: d('2026-06-30'),
        prazoResidualDias: 90,
      }),
    ).toBeNull();
  });
});
