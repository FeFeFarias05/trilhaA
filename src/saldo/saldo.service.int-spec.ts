import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from './saldo.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

describe('SaldoService', () => {
  const prisma = new PrismaService();
  const servico = new SaldoService(prisma);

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

  const movimento = (
    nrDocMiro: string,
    dtEmissaoNf: string,
    valor: number,
    tpMovimento: 'FATURA' | 'ESTORNO' = 'FATURA',
  ) =>
    prisma.movimentoFatura.create({
      data: {
        nrDocMiro,
        linha: 1,
        cdContrato: 'C1',
        tpMovimento,
        dtEmissaoNf: utc(dtEmissaoNf),
        qtdFaturada: 1,
        vlUnitarioCobrado: valor,
        vlTotalMovimento: valor,
      },
    });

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
        vlTetoInicial: 100000,
      },
    });
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('grava lançamentos, consumido, teto com aditivos aprovados e sobe a versão', async () => {
    const evento = (valor: number, status: 'APROVADO' | 'SUGERIDO') =>
      prisma.eventoContratual.create({
        data: {
          cdContrato: 'C1',
          tipo: 'ADITIVO_FINANCEIRO',
          valor,
          origem: 'ESTRUTURADA',
          status,
        },
      });
    await evento(20000, 'APROVADO');
    await evento(5000, 'SUGERIDO');
    await movimento('M1', '2024-04-10', 70000);
    await movimento('M2', '2024-03-10', 60000);
    await movimento('M3', '2024-05-01', 3000, 'ESTORNO');

    const r = await servico.consolidar('C1');

    expect(r.tetoTotal.toString()).toBe('120000');
    expect(r.consumido.toString()).toBe('127000');
    expect(r.lancamentos.map((l) => l.ordem)).toEqual([1, 2, 3]);

    const saldo = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C1' } });
    expect(saldo.tetoTotal.toString()).toBe('120000');
    expect(saldo.consumido.toString()).toBe('127000');
    expect(saldo.versao).toBe(1);

    const lancs = await prisma.lancamentoSaldo.findMany({ orderBy: { ordem: 'asc' } });
    expect(lancs.map((l) => l.saldoApos.toString())).toEqual(['60000', '130000', '127000']);
    expect(lancs[2].valorAssinado.toString()).toBe('-3000');

    await servico.consolidar('C1');
    const depois = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C1' } });
    expect(depois.versao).toBe(2);
    expect(await prisma.lancamentoSaldo.count()).toBe(3);
  });

  it('20 chamadas simultâneas terminam sem erro e sem duplicar lançamentos', async () => {
    for (let i = 1; i <= 5; i++) {
      await movimento(`M${i}`, `2024-03-${String(i).padStart(2, '0')}`, 1000 * i);
    }

    const resultados = await Promise.all(
      Array.from({ length: 20 }, () => servico.consolidar('C1')),
    );

    expect(resultados).toHaveLength(20);
    expect(await prisma.lancamentoSaldo.count()).toBe(5);
    const saldo = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C1' } });
    expect(saldo.consumido.toString()).toBe('15000');
    expect(saldo.versao).toBe(20);
  });

  it('fatura atrasada com emissão anterior reordena lançamentos e saldos', async () => {
    await movimento('M1', '2024-04-10', 70000);
    await servico.consolidar('C1');

    await movimento('M2', '2024-03-10', 60000);
    const r = await servico.consolidar('C1');

    expect(r.lancamentos.map((l) => [l.ordem, l.saldoApos.toString()])).toEqual([
      [1, '60000'],
      [2, '130000'],
    ]);
    const lancs = await prisma.lancamentoSaldo.findMany({
      orderBy: { ordem: 'asc' },
      include: { movimento: true },
    });
    expect(lancs.map((l) => l.movimento.nrDocMiro)).toEqual(['M2', 'M1']);
    expect(lancs.map((l) => l.saldoApos.toString())).toEqual(['60000', '130000']);
  });

  it('contrato sem movimentos fica com consumido zero', async () => {
    const r = await servico.consolidar('C1');

    expect(r.consumido.toString()).toBe('0');
    expect(r.lancamentos).toEqual([]);
  });

  it('lança NotFoundException para contrato inexistente', async () => {
    await expect(servico.consolidar('X')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('usa Prisma.Decimal', async () => {
    await movimento('M1', '2024-03-10', 10);
    const r = await servico.consolidar('C1');
    expect(r.consumido).toBeInstanceOf(Prisma.Decimal);
  });
});
