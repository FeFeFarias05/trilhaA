import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { executarSeed } from '../seed/seed';
import { ContratosService } from './contratos.service';

describe('ContratosService.contexto com o seed', () => {
  const prisma = new PrismaService();
  const servico = new ContratosService(prisma);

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
    await prisma.tbFaturasSap.deleteMany();
    await prisma.tbMedicoesCampo.deleteMany();
    await prisma.tbItensLpuOrigem.deleteMany();
    await prisma.tbAnexosGed.deleteMany();
    await prisma.tbContratosMestre.deleteMany();
  };

  beforeAll(async () => {
    await limpar();
    await executarSeed(prisma);
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('devolve os cinco blocos do contrato da regional', async () => {
    const c = await servico.contexto('C-002', 'Sul');
    expect(c.contrato).toMatchObject({ cdContrato: 'C-002', cdRegional: 'Sul' });
    expect(c.precos.map((p) => [p.vlUnitario, p.nrAditivoOrigem])).toEqual([
      ['10.00', null],
      ['11.00', 'ADITIVO-1'],
    ]);
    expect(c.clausulas.length).toBeGreaterThan(0);
    expect(c.excecoes.map((e) => e.codigo)).toContain('E1');
    expect(c.truncado).toEqual([]);
  });

  it('auditor de outra regional, contrato inexistente e código inválido viram 404', async () => {
    await expect(servico.contexto('C-002', 'Nordeste')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.contexto('C-999')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.contexto('C 002; drop')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('gestor vê qualquer regional', async () => {
    expect((await servico.contexto('C-007')).contrato.cdRegional).toBe('Sudeste');
  });

  it('encerramento aprovado define o fim efetivo e só eventos aprovados entram', async () => {
    const c = await servico.contexto('C-007');
    expect(c.contrato.dtFimEfetivo).toBe('2026-06-30');
    expect(c.eventos.map((e) => e.tipo)).toEqual(['ENCERRAMENTO_ANTECIPADO']);
    const sugerido = await prisma.eventoContratual.create({
      data: {
        cdContrato: 'C-007',
        tipo: 'PRORROGACAO',
        origem: 'IA',
        status: 'SUGERIDO',
        dtFim: new Date('2027-12-31'),
      },
    });
    expect((await servico.contexto('C-007')).eventos).toHaveLength(1);
    await prisma.eventoContratual.delete({ where: { id: sugerido.id } });
  });

  it('saldo igual ao guardado pelo serviço de saldo', async () => {
    const c = await servico.contexto('C-002');
    const s = await prisma.saldoContrato.findUnique({ where: { cdContrato: 'C-002' } });
    expect(c.contrato.saldo?.consumido).toBe(s ? s.consumido.toFixed(2) : undefined);
  });
});
