import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { executarSeed } from './seed';

describe('Casos de borda: reajuste retroativo e prorrogação sem verba', () => {
  const prisma = new PrismaService();
  const auditoria = new AuditoriaService(prisma, new SaldoService(prisma), new RegistroDetectores());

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

  const excecoes = (cdContrato: string) =>
    prisma.excecao.findMany({ where: { cdContrato }, include: { movimento: true } });

  const rotulos = async (cdContrato: string): Promise<string[]> =>
    (await excecoes(cdContrato)).map((e) => `${e.movimento.nrDocMiro}/${e.movimento.linha}:${e.codigo}`).sort();

  const ativas = async (cdContrato: string): Promise<string[]> =>
    (await excecoes(cdContrato))
      .filter((e) => !e.obsoleta)
      .map((e) => `${e.movimento.nrDocMiro}/${e.movimento.linha}:${e.codigo}`)
      .sort();

  beforeEach(async () => {
    await limpar();
    await executarSeed(prisma);
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('reajuste retroativo que passa a cobrir abril tira o E1 de uma fatura já auditada', async () => {
    expect(await ativas('C-002')).toEqual(['MIRO-C002-03/1:E1']);
    const antigo = await prisma.precoLpu.findFirstOrThrow({ where: { cdContrato: 'C-002', nrAditivoOrigem: null } });
    const novo = await prisma.precoLpu.findFirstOrThrow({
      where: { cdContrato: 'C-002', nrAditivoOrigem: 'ADITIVO-1' },
    });
    await prisma.precoLpu.update({ where: { idSeq: novo.idSeq }, data: { dtInicioVigencia: new Date('2026-04-01') } });
    await prisma.precoLpu.update({ where: { idSeq: antigo.idSeq }, data: { dtFimVigencia: new Date('2026-03-31') } });
    await auditoria.auditar('C-002');
    expect(await ativas('C-002')).toEqual([]);
    expect((await excecoes('C-002')).every((e) => e.obsoleta)).toBe(true);
  });

  it('reajuste retroativo para baixo gera E1 em faturas antigas que estavam certas', async () => {
    const novo = await prisma.precoLpu.findFirstOrThrow({
      where: { cdContrato: 'C-002', nrAditivoOrigem: 'ADITIVO-1' },
    });
    await prisma.precoLpu.update({ where: { idSeq: novo.idSeq }, data: { vlUnitario: '10.50' } });
    await auditoria.auditar('C-002');
    const maio = (await excecoes('C-002')).filter((e) => !e.obsoleta && e.movimento.nrDocMiro !== 'MIRO-C002-03');
    expect(maio.length).toBeGreaterThan(0);
    expect(maio.every((e) => e.codigo === 'E1' && e.sentido === 'A_MAIOR')).toBe(true);
  });

  it('prorrogação sem verba não aumenta o teto', async () => {
    const contrato = await prisma.contrato.findUniqueOrThrow({ where: { cdContrato: 'C-005' } });
    const saldo = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C-005' } });
    expect(saldo.tetoTotal.toFixed(2)).toBe(contrato.vlTetoInicial.toFixed(2));
  });

  it('serviço dentro da prorrogação sem verba consome o teto original e estoura com E3', async () => {
    await prisma.contrato.update({ where: { cdContrato: 'C-005' }, data: { vlTetoInicial: '20000.00' } });
    await auditoria.auditar('C-005');
    const rotulos = await ativas('C-005');
    expect(rotulos).toContain('MIRO-C005-04/1:E3');
    expect(rotulos).not.toContain('MIRO-C005-04/1:E2');
    expect(rotulos).toContain('MIRO-C005-05/1:E2');
  });
});
