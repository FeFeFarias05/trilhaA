import { Prisma } from '@prisma/client';
import { resolverRegras } from '../dominio/regras-categoria';
import { ContextoContrato, DetectorContrato, DetectorMovimento } from './detector';
import { executarDetectores } from './executar-detectores';
import { RegistroDetectores } from './registro-detectores';
import { ContextoMovimento, ExcecaoDetectada } from './tipos';

const D = (v: number) => new Prisma.Decimal(v);

const movimento = (id: number, tipo: 'FATURA' | 'ESTORNO' = 'FATURA') => ({
  id,
  nrDocMiro: `MIRO-${id}`,
  cdContrato: 'C1',
  idBoletimRef: null,
  tpMovimento: tipo,
  dtEmissaoNf: new Date('2025-01-10'),
  qtdFaturada: D(1),
  vlUnitarioCobrado: D(1),
  vlTotalMovimento: D(1),
});

const ctxMovimento = (id: number): ContextoMovimento => ({
  movimento: movimento(id),
  boletim: null,
  precoVigente: null,
  regras: resolverRegras({
    slaMetaPct: D(98),
    regraDescontoSla: 'PROPORCIONAL',
    regraArredondamento: 'MEIO_PARA_CIMA',
    prazoResidualDias: 90,
  }),
  janela: {
    dtInicio: new Date('2024-01-01'),
    dtFimOriginal: new Date('2030-01-01'),
    eventos: [],
  },
  corte: null,
});

const ctxContrato: ContextoContrato = {
  tetoTotal: D(1000),
  movimentos: [],
  lancamentos: [],
};

const excecao = (idMovimento: number): ExcecaoDetectada => ({
  codigo: 'E5',
  gravidade: 'ALTA',
  idMovimento,
  sentido: null,
  valorCobrado: null,
  valorDevido: null,
  diferenca: null,
  memoria: { regra: 'fake', entradas: {}, passos: [], resultado: 'fake' },
});

const extraMovimento: DetectorMovimento = {
  tipo: 'MOVIMENTO',
  detectar: (ctx) => excecao(ctx.movimento.id),
};
const extraContrato: DetectorContrato = {
  tipo: 'CONTRATO',
  detectar: () => [excecao(99)],
};

describe('RegistroDetectores', () => {
  it('categoria sem extras recebe só os 8 comuns', () => {
    const d = new RegistroDetectores().detectoresDe('LIMPEZA');
    expect(d.movimento).toHaveLength(6);
    expect(d.contrato).toHaveLength(2);
  });

  it('categoria com extras recebe os 8 comuns e depois os extras', () => {
    const registro = new RegistroDetectores();
    const comuns = registro.detectoresDe('X');
    registro.registrar('A', extraMovimento);
    registro.registrar('A', extraContrato);
    const d = registro.detectoresDe('A');
    expect(d.movimento).toHaveLength(7);
    expect(d.contrato).toHaveLength(3);
    expect(d.movimento.slice(0, 6)).toEqual(comuns.movimento);
    expect(d.contrato.slice(0, 2)).toEqual(comuns.contrato);
    expect(d.movimento[6]).toBe(extraMovimento);
    expect(d.contrato[2]).toBe(extraContrato);
  });

  it('extra de uma categoria não aparece em outra', () => {
    const registro = new RegistroDetectores();
    registro.registrar('A', extraMovimento);
    registro.registrar('A', extraContrato);
    const b = registro.detectoresDe('B');
    expect(b.movimento).not.toContain(extraMovimento);
    expect(b.contrato).not.toContain(extraContrato);
    expect(b.movimento).toHaveLength(6);
    expect(b.contrato).toHaveLength(2);
  });
});

describe('executarDetectores', () => {
  it('junta as exceções dos extras depois das dos comuns, movimentos antes de contrato', () => {
    const comumMovimento: DetectorMovimento = {
      tipo: 'MOVIMENTO',
      detectar: (ctx) => ({ ...excecao(ctx.movimento.id), codigo: 'E1' }),
    };
    const comumContrato: DetectorContrato = {
      tipo: 'CONTRATO',
      detectar: () => [{ ...excecao(98), codigo: 'E3' }],
    };
    const r = executarDetectores([ctxMovimento(1), ctxMovimento(2)], ctxContrato, {
      movimento: [comumMovimento, extraMovimento],
      contrato: [comumContrato, extraContrato],
    });
    expect(r.map((e) => `${e.idMovimento}:${e.codigo}`)).toEqual([
      '1:E1',
      '1:E5',
      '2:E1',
      '2:E5',
      '98:E3',
      '99:E5',
    ]);
  });

  it('ignora detectores de movimento que não detectam nada', () => {
    const nulo: DetectorMovimento = { tipo: 'MOVIMENTO', detectar: () => null };
    expect(
      executarDetectores([ctxMovimento(1)], ctxContrato, {
        movimento: [nulo],
        contrato: [],
      }),
    ).toEqual([]);
  });
});
