import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { RegistroDetectores } from './registro-detectores';
import { AuditoriaService } from './auditoria.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('AuditoriaService', () => {
  const prisma = new PrismaService();
  const registro = new RegistroDetectores();
  const servico = new AuditoriaService(prisma, new SaldoService(prisma), registro);

  const limpar = async (): Promise<void> => {
    await prisma.decisaoExcecao.deleteMany();
    await prisma.pendencia.deleteMany();
    await prisma.excecao.deleteMany();
    await prisma.lancamentoSaldo.deleteMany();
    await prisma.movimentoFatura.deleteMany();
    await prisma.saldoContrato.deleteMany();
    await prisma.medicao.deleteMany();
    await prisma.precoLpu.deleteMany();
    await prisma.decisaoSugestao.deleteMany();
    await prisma.eventoContratual.deleteMany();
    await prisma.extracaoDocumento.deleteMany();
    await prisma.clausula.deleteMany();
    await prisma.documentoGed.deleteMany();
    await prisma.contrato.deleteMany();
    await prisma.categoria.deleteMany();
  };

  const medicao = (idBoletim: string, cdItemServico: string) =>
    prisma.medicao.create({
      data: {
        idBoletim,
        cdContrato: 'C1',
        cdItemServico,
        dtExecucaoServico: utc('2024-03-10'),
        dtAprovacaoCampo: utc('2024-03-11'),
        qtdMedida: 10,
        pctSlaAtingido: 100,
      },
    });

  const fatura = (nrDocMiro: string, idBoletimRef: string, unitario: number) =>
    prisma.movimentoFatura.create({
      data: {
        nrDocMiro,
        linha: 1,
        cdContrato: 'C1',
        idBoletimRef,
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 10,
        vlUnitarioCobrado: unitario,
        vlTotalMovimento: unitario * 10,
      },
    });

  const persistidas = () =>
    prisma.excecao.findMany({ where: { cdContrato: 'C1' }, orderBy: [{ idMovimento: 'asc' }, { codigo: 'asc' }] });

  beforeEach(async () => {
    await limpar();
    await prisma.categoria.create({ data: { cdCategoria: 'LIMPEZA', nmCategoria: 'Limpeza' } });
    await prisma.contrato.create({
      data: {
        cdContrato: 'C1',
        cdCategoria: 'LIMPEZA',
        cdRegional: 'SUL',
        dtInicio: utc('2024-01-01'),
        dtFimOriginal: utc('2024-12-31'),
        vlTetoInicial: 100,
      },
    });
    await prisma.precoLpu.create({
      data: { idSeq: 1, cdContrato: 'C1', cdItemServico: 'I1', vlUnitario: 10, dtInicioVigencia: utc('2024-01-01') },
    });
    await medicao('B1', 'I1');
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('grava estouro e preço divergente com gravidade', async () => {
    await fatura('D1', 'B1', 12);
    const resultado = await servico.auditar('C1');
    expect(resultado.pendencias).toEqual([]);
    expect(resultado.excecoes.map((e) => e.codigo).sort()).toEqual(['E1', 'E3']);
    const linhas = await persistidas();
    expect(linhas.map((l) => [l.codigo, l.gravidade, l.status])).toEqual([
      ['E1', 'MEDIA', 'ABERTA'],
      ['E3', 'ALTA', 'ABERTA'],
    ]);
  });

  it('reauditar não duplica', async () => {
    await fatura('D1', 'B1', 12);
    await servico.auditar('C1');
    const primeira = await persistidas();
    await servico.auditar('C1');
    await servico.auditar('C1');
    expect(await persistidas()).toEqual(primeira);
  });

  it('preserva exceção aprovada', async () => {
    await fatura('D1', 'B1', 12);
    await servico.auditar('C1');
    const e1 = (await persistidas()).find((l) => l.codigo === 'E1')!;
    await prisma.excecao.update({ where: { id: e1.id }, data: { status: 'APROVADA', diferenca: 99 } });
    await servico.auditar('C1');
    const depois = await prisma.excecao.findUniqueOrThrow({ where: { id: e1.id } });
    expect(depois.status).toBe('APROVADA');
    expect(depois.diferenca?.toFixed(2)).toBe('99.00');
  });

  it('remove exceção aberta que deixou de valer', async () => {
    const mov = await fatura('D1', 'B1', 12);
    await servico.auditar('C1');
    expect(await persistidas()).toHaveLength(2);
    await prisma.movimentoFatura.update({
      where: { id: mov.id },
      data: { vlUnitarioCobrado: 10, vlTotalMovimento: 100 },
    });
    await servico.auditar('C1');
    expect(await persistidas()).toEqual([]);
  });

  it('boletim sem preço vigente vira pendência', async () => {
    await medicao('B2', 'I2');
    const mov = await fatura('D2', 'B2', 5);
    const resultado = await servico.auditar('C1');
    expect(resultado.pendencias).toEqual([{ idMovimento: mov.id, motivo: 'SEM_PRECO_VIGENTE' }]);
    expect(resultado.excecoes.filter((e) => e.idMovimento === mov.id)).toEqual([]);
    expect(await prisma.excecao.count({ where: { idMovimento: mov.id } })).toBe(0);
  });

  it('grava pendência sem exceção, não duplica, remove com preço e preserva outro contrato', async () => {
    await prisma.categoria.create({ data: { cdCategoria: 'OUTRA', nmCategoria: 'Outra' } });
    await prisma.contrato.create({
      data: {
        cdContrato: 'C2',
        cdCategoria: 'OUTRA',
        cdRegional: 'NORTE',
        dtInicio: utc('2024-01-01'),
        dtFimOriginal: utc('2024-12-31'),
        vlTetoInicial: 100,
      },
    });
    await prisma.medicao.create({
      data: {
        idBoletim: 'B9',
        cdContrato: 'C2',
        cdItemServico: 'I9',
        dtExecucaoServico: utc('2024-03-10'),
        dtAprovacaoCampo: utc('2024-03-11'),
        qtdMedida: 10,
        pctSlaAtingido: 100,
      },
    });
    const outro = await prisma.movimentoFatura.create({
      data: {
        nrDocMiro: 'D9',
        linha: 1,
        cdContrato: 'C2',
        idBoletimRef: 'B9',
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 10,
        vlUnitarioCobrado: 5,
        vlTotalMovimento: 50,
      },
    });
    await prisma.pendencia.create({
      data: { cdContrato: 'C2', idMovimento: outro.id, motivo: 'SEM_PRECO_VIGENTE' },
    });
    await medicao('B2', 'I2');
    const mov = await fatura('D2', 'B2', 5);
    await servico.auditar('C1');
    await servico.auditar('C1');
    const pendencias = () => prisma.pendencia.findMany({ where: { cdContrato: 'C1' } });
    expect((await pendencias()).map((p) => [p.idMovimento, p.motivo])).toEqual([[mov.id, 'SEM_PRECO_VIGENTE']]);
    expect(await prisma.excecao.count({ where: { idMovimento: mov.id } })).toBe(0);
    await prisma.precoLpu.create({
      data: { idSeq: 2, cdContrato: 'C1', cdItemServico: 'I2', vlUnitario: 5, dtInicioVigencia: utc('2024-01-01') },
    });
    await servico.auditar('C1');
    expect(await pendencias()).toEqual([]);
    expect(await prisma.pendencia.count({ where: { cdContrato: 'C2' } })).toBe(1);
  });

  it('lista pendências por contrato e regional na ordem', async () => {
    await medicao('B2', 'I2');
    await medicao('B3', 'I3');
    const m3 = await fatura('D3', 'B3', 5);
    const m2 = await fatura('D2', 'B2', 5);
    await servico.auditar('C1');
    const todas = await servico.listarPendencias({});
    expect(todas.map((p) => p.idMovimento)).toEqual([m3.id, m2.id].sort((a, b) => a - b));
    expect(todas[0]).toMatchObject({ cdContrato: 'C1', motivo: 'SEM_PRECO_VIGENTE', movimento: { linha: 1 } });
    expect(todas.every((p) => p.contrato.cdRegional === 'SUL')).toBe(true);
    expect(await servico.listarPendencias({ cdContrato: 'C1' })).toHaveLength(2);
    expect(await servico.listarPendencias({ cdContrato: 'ZZ' })).toEqual([]);
    expect(await servico.listarPendencias({ cdRegional: 'SUL' })).toHaveLength(2);
    expect(await servico.listarPendencias({ cdRegional: 'NORTE' })).toEqual([]);
  });

  it('contrato desconhecido lança NotFoundException sem ecoar a entrada', async () => {
    await expect(servico.auditar('X<script>')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.auditar('X<script>')).rejects.toThrow('contrato não encontrado');
  });

  it('contrato de outra regional lança o mesmo NotFoundException e não grava', async () => {
    await expect(servico.auditar('X')).rejects.toThrow('contrato não encontrado');
    await expect(servico.auditar('C1', 'NORTE')).rejects.toThrow('contrato não encontrado');
    expect(await persistidas()).toEqual([]);
    await expect(servico.auditar('C1', 'SUL')).resolves.toBeDefined();
  });

  it('persiste a memória de cálculo', async () => {
    await fatura('D1', 'B1', 12);
    await servico.auditar('C1');
    const e1 = (await persistidas()).find((l) => l.codigo === 'E1')!;
    const memoria = e1.memoriaCalculo as { regra: string; entradas: Record<string, string> };
    expect(memoria.regra).toContain('Preço unitário cobrado diferente');
    expect(memoria.entradas.vlUnitarioCobrado).toBe('12');
    expect(memoria.entradas.precoVigente).toBe('10');
  });

  it('persiste e lê de volta valores com quatro casas decimais', async () => {
    await prisma.precoLpu.create({
      data: { idSeq: 3, cdContrato: 'C1', cdItemServico: 'I3', vlUnitario: '10.1234', dtInicioVigencia: utc('2024-01-01') },
    });
    await medicao('B3', 'I3');
    await prisma.movimentoFatura.create({
      data: {
        nrDocMiro: 'D3',
        linha: 1,
        cdContrato: 'C1',
        idBoletimRef: 'B3',
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 10,
        vlUnitarioCobrado: '10.1239',
        vlTotalMovimento: '50',
      },
    });
    await servico.auditar('C1');
    const e1 = (await persistidas()).find((l) => l.codigo === 'E1')!;
    expect(e1.valorCobrado?.toString()).toBe('10.1239');
    expect(e1.valorDevido?.toString()).toBe('10.1234');
    expect(e1.diferenca?.toString()).toBe('0.0005');
    expect(e1.sentido).toBe('A_MAIOR');
  });

  it('cinco auditorias concorrentes do mesmo contrato não falham nem duplicam', async () => {
    await fatura('D1', 'B1', 12);
    await servico.auditar('C1');
    const esperado = (await persistidas()).map((l) => [l.idMovimento, l.codigo]);
    await Promise.all(Array.from({ length: 5 }, () => servico.auditar('C1')));
    const linhas = await persistidas();
    expect(linhas.map((l) => [l.idMovimento, l.codigo])).toEqual(esperado);
  });

  it('concorrentes a partir de um contrato nunca auditado não falham', async () => {
    await fatura('D1', 'B1', 12);
    await Promise.all(Array.from({ length: 5 }, () => servico.auditar('C1')));
    expect(await persistidas()).toHaveLength(2);
  });

  it('lista com filtro regional pela relação e ordem por gravidade, movimento e código', async () => {
    const m1 = await fatura('D1', 'B1', 12);
    const m2 = await fatura('D2', 'B1', 12);
    await prisma.contrato.create({
      data: {
        cdContrato: 'C2',
        cdCategoria: 'LIMPEZA',
        cdRegional: 'NORTE',
        dtInicio: utc('2024-01-01'),
        dtFimOriginal: utc('2024-12-31'),
        vlTetoInicial: 100000,
      },
    });
    const m3 = await prisma.movimentoFatura.create({
      data: {
        nrDocMiro: 'D9',
        linha: 1,
        cdContrato: 'C2',
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 1,
        vlUnitarioCobrado: 1,
        vlTotalMovimento: 1,
      },
    });
    await servico.auditar('C1');
    await servico.auditar('C2');

    const sul = await servico.listar({ cdRegional: 'SUL' });
    expect(sul.map((e) => [e.idMovimento, e.codigo])).toEqual([
      [m1.id, 'E3'],
      [m2.id, 'E3'],
      [m1.id, 'E1'],
      [m2.id, 'E1'],
    ]);
    expect(sul.every((e) => e.contrato.cdRegional === 'SUL')).toBe(true);
    const norte = await servico.listar({ cdRegional: 'NORTE' });
    expect(norte.map((e) => [e.idMovimento, e.codigo])).toEqual([[m3.id, 'E5']]);
    const todas = await servico.listar({});
    expect(todas.map((e) => e.gravidade)).toEqual(['ALTA', 'ALTA', 'MEDIA', 'MEDIA', 'BAIXA']);
    expect(norte[0].contrato.cdRegional).toBe('NORTE');
    expect(todas.map((e) => e.contrato.cdRegional).sort()).toEqual(['NORTE', 'SUL', 'SUL', 'SUL', 'SUL']);
    expect(await servico.listar({ cdContrato: 'C2' })).toHaveLength(1);
  });

  it('executa o detector extra registrado só para a categoria do contrato', async () => {
    registro.registrar('ESPECIAL', {
      tipo: 'MOVIMENTO',
      detectar: (ctx) => ({
        codigo: 'E5',
        gravidade: 'ALTA',
        idMovimento: ctx.movimento.id,
        sentido: null,
        valorCobrado: null,
        valorDevido: null,
        diferenca: null,
        memoria: { regra: 'extra', entradas: {}, passos: [], resultado: 'extra' },
      }),
    });
    await prisma.categoria.create({ data: { cdCategoria: 'ESPECIAL', nmCategoria: 'Especial' } });
    await prisma.contrato.create({
      data: {
        cdContrato: 'C2',
        cdCategoria: 'ESPECIAL',
        cdRegional: 'SUL',
        dtInicio: utc('2024-01-01'),
        dtFimOriginal: utc('2024-12-31'),
        vlTetoInicial: 100000,
      },
    });
    await prisma.movimentoFatura.create({
      data: {
        nrDocMiro: 'D9',
        linha: 1,
        cdContrato: 'C2',
        idBoletimRef: null,
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 1,
        vlUnitarioCobrado: 1,
        vlTotalMovimento: 1,
      },
    });
    await fatura('D1', 'B1', 10);
    const especial = await servico.auditar('C2');
    const comum = await servico.auditar('C1');
    expect(especial.excecoes.map((e) => e.memoria.regra)).toContain('extra');
    expect(comum.excecoes.map((e) => e.memoria.regra)).not.toContain('extra');
  });
});
