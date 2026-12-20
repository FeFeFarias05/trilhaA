import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { AuditoriaService } from './auditoria.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('AuditoriaService', () => {
  const prisma = new PrismaService();
  const servico = new AuditoriaService(prisma, new SaldoService(prisma));

  const limpar = async (): Promise<void> => {
    await prisma.decisaoExcecao.deleteMany();
    await prisma.excecao.deleteMany();
    await prisma.lancamentoSaldo.deleteMany();
    await prisma.movimentoFatura.deleteMany();
    await prisma.saldoContrato.deleteMany();
    await prisma.medicao.deleteMany();
    await prisma.precoLpu.deleteMany();
    await prisma.eventoContratual.deleteMany();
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
  });

  it('contrato desconhecido lança NotFoundException', async () => {
    await expect(servico.auditar('X')).rejects.toBeInstanceOf(NotFoundException);
  });
});
