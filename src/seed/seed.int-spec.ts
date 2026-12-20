import { PrismaService } from '../prisma/prisma.service';
import { CONTRATOS } from './dados';
import { executarSeed } from './seed';

describe('Seed interrompido', () => {
  const prisma = new PrismaService();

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

  beforeAll(limpar);
  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('completa o estado esperado quando só os contratos de origem existem', async () => {
    await prisma.tbContratosMestre.createMany({
      data: CONTRATOS.map((c) => ({
        cdContrato: c.cdContrato,
        cdCategoria: c.cdCategoria,
        cdRegional: c.cdRegional,
        dtInicioOrig: c.inicio,
        dtFimOrig: c.fim,
        dtProrrogacaoFim: c.prorrogacao ?? null,
        vlTetoInicial: c.teto,
        vlAditivo1: c.aditivo1 ?? null,
        dsObsJuridica: c.obs,
      })),
    });

    await executarSeed(prisma);

    const movimentos = CONTRATOS.reduce((total, c) => total + c.movimentos.length, 0);
    expect(await prisma.tbContratosMestre.count()).toBe(CONTRATOS.length);
    expect(await prisma.tbFaturasSap.count()).toBe(movimentos);
    expect(await prisma.movimentoFatura.count()).toBe(movimentos);
    expect(await prisma.contrato.count()).toBe(CONTRATOS.length);
    expect(await prisma.saldoContrato.count()).toBe(CONTRATOS.length);
    expect(await prisma.tbAnexosGed.count()).toBe(CONTRATOS.filter((c) => c.anexo).length + CONTRATOS.length);
    expect(await prisma.eventoContratual.count({ where: { origem: 'IA' } })).toBe(3);
    expect(await prisma.excecao.count()).toBe(12);
    expect(await prisma.pendencia.count()).toBe(1);
  });
});
