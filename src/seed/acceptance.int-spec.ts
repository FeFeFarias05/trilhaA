import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { contemDadoPessoal } from '../excecoes/privacidade';
import { executarSeed } from './seed';

describe('Seed dos 13 contratos', () => {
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
    (await excecoes(cdContrato))
      .map((e) => `${e.movimento.nrDocMiro}/${e.movimento.linha}:${e.codigo}`)
      .sort();

  const unica = async (cdContrato: string, codigo: string) => {
    const lista = (await excecoes(cdContrato)).filter((e) => e.codigo === codigo);
    expect(lista).toHaveLength(1);
    return lista[0];
  };

  const motivo = (memoria: unknown): string =>
    (memoria as { entradas: { motivo: string } }).entradas.motivo;

  const contagens = async (): Promise<number[]> =>
    Promise.all([
      prisma.tbContratosMestre.count(),
      prisma.tbItensLpuOrigem.count(),
      prisma.tbMedicoesCampo.count(),
      prisma.tbFaturasSap.count(),
      prisma.tbAnexosGed.count(),
      prisma.contrato.count(),
      prisma.movimentoFatura.count(),
      prisma.eventoContratual.count(),
      prisma.excecao.count(),
      prisma.lancamentoSaldo.count(),
      prisma.pendencia.count(),
    ]);

  beforeAll(async () => {
    await limpar();
    await executarSeed(prisma);
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('cria 13 contratos e cerca de 50 linhas de fatura', async () => {
    expect(await prisma.contrato.count()).toBe(13);
    const faturas = await prisma.tbFaturasSap.count();
    expect(faturas).toBeGreaterThanOrEqual(45);
    expect(faturas).toBeLessThanOrEqual(55);
    const regionais = await prisma.contrato.findMany({ distinct: ['cdRegional'], select: { cdRegional: true } });
    expect(regionais.map((r) => r.cdRegional).sort()).toEqual(['Nordeste', 'Sudeste', 'Sul']);
  });

  it('configura as categorias', async () => {
    const categorias = await prisma.categoria.findMany({ orderBy: { cdCategoria: 'asc' } });
    expect(categorias.map((c) => [c.cdCategoria, c.slaMetaPct.toFixed(2), c.prazoResidualDias])).toEqual([
      ['ELET', '95.00', 90],
      ['LIMP', '98.00', 90],
      ['VIGI', '98.00', 60],
    ]);
  });

  it('contratos de controle sem exceção', async () => {
    for (const c of ['C-001', 'C-004', 'C-012']) {
      expect(await rotulos(c)).toEqual([]);
    }
  });

  it('C-002: E1 só no serviço de abril', async () => {
    expect(await rotulos('C-002')).toEqual(['MIRO-C002-03/1:E1']);
    const e1 = await unica('C-002', 'E1');
    expect(e1.gravidade).toBe('MEDIA');
    expect(e1.sentido).toBe('A_MAIOR');
    expect(e1.valorCobrado?.toFixed(2)).toBe('11.00');
    expect(e1.valorDevido?.toFixed(2)).toBe('10.00');
    expect(e1.diferenca?.toFixed(2)).toBe('1.00');
  });

  it('C-003: três E4 com SLA 93', async () => {
    expect(await rotulos('C-003')).toEqual(['MIRO-C003-01/1:E4', 'MIRO-C003-02/1:E4', 'MIRO-C003-03/1:E4']);
    const lista = (await excecoes('C-003')).sort((a, b) => a.movimento.nrDocMiro.localeCompare(b.movimento.nrDocMiro));
    expect(
      lista.map((e) => [e.gravidade, e.sentido, e.valorCobrado?.toFixed(2), e.valorDevido?.toFixed(2), e.diferenca?.toFixed(2)]),
    ).toEqual([
      ['MEDIA', 'A_MAIOR', '10000.00', '9489.80', '510.20'],
      ['MEDIA', 'A_MENOR', '9000.00', '9489.80', '489.80'],
      ['MEDIA', 'A_MAIOR', '9489.81', '9489.80', '0.01'],
    ]);
  });

  it('C-005: E2 só no serviço de julho', async () => {
    expect(await rotulos('C-005')).toEqual(['MIRO-C005-05/1:E2']);
    expect(motivo((await unica('C-005', 'E2')).memoriaCalculo)).toBe('APOS_FIM');
  });

  it('C-007: E2 no serviço de 05/07 e residual de 10/07 válido', async () => {
    expect(await rotulos('C-007')).toEqual(['MIRO-C007-04/1:E2']);
    expect(motivo((await unica('C-007', 'E2')).memoriaCalculo)).toBe('APOS_CORTE');
  });

  it('C-008: E8 na nota de 15/12', async () => {
    expect(await rotulos('C-008')).toEqual(['MIRO-C008-04/1:E8']);
    const e8 = await unica('C-008', 'E8');
    expect(e8.gravidade).toBe('MEDIA');
    expect(e8.movimento.dtEmissaoNf.toISOString().slice(0, 10)).toBe('2026-12-15');
    expect((e8.memoriaCalculo as { entradas: { limiteResidual: string } }).entradas.limiteResidual).toBe('2026-08-29');
  });

  it('C-009: E3 na nota A e consumido de 130000', async () => {
    expect(await rotulos('C-009')).toEqual(['MIRO-C009-A/1:E3']);
    const e3 = await unica('C-009', 'E3');
    expect(e3.gravidade).toBe('ALTA');
    expect(e3.sentido).toBe('A_MAIOR');
    expect(e3.valorCobrado?.toFixed(2)).toBe('70000.00');
    expect(e3.diferenca?.toFixed(2)).toBe('10000.00');
    const saldo = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C-009' } });
    expect(saldo.tetoTotal.toFixed(2)).toBe('120000.00');
    expect(saldo.consumido.toFixed(2)).toBe('130000.00');
  });

  it('C-010: E5 e E7 em movimentos distintos', async () => {
    expect(await rotulos('C-010')).toEqual(['MIRO-C010-03/1:E5', 'MIRO-C010-04/1:E7']);
    expect((await unica('C-010', 'E5')).gravidade).toBe('BAIXA');
    expect((await unica('C-010', 'E7')).gravidade).toBe('ALTA');
  });

  it('C-011: E6 nos documentos 5002 e 5003 e estorno devolve saldo', async () => {
    expect(await rotulos('C-011')).toEqual(['5002/1:E6', '5003/2:E6']);
    const estorno = await prisma.movimentoFatura.findUniqueOrThrow({
      where: { nrDocMiro_linha: { nrDocMiro: '5001', linha: 2 } },
      include: { lancamento: true },
    });
    expect(estorno.tpMovimento).toBe('ESTORNO');
    expect(estorno.lancamento?.valorAssinado.toFixed(2)).toBe('-3000.00');
  });

  it('C-012: aditivo evita E3 e texto vazio não gera evento de IA', async () => {
    const saldo = await prisma.saldoContrato.findUniqueOrThrow({ where: { cdContrato: 'C-012' } });
    expect(saldo.tetoTotal.toFixed(2)).toBe('140000.00');
    expect(saldo.consumido.toFixed(2)).toBe('130000.00');
    expect(await prisma.eventoContratual.count({ where: { cdContrato: 'C-012', origem: 'IA' } })).toBe(0);
  });

  it('C-013: sem exceção e uma pendência por falta de preço vigente', async () => {
    expect(await rotulos('C-013')).toEqual([]);
    const pendencias = await auditoria.listarPendencias({ cdContrato: 'C-013' });
    expect(pendencias.map((p) => [p.movimento.nrDocMiro, p.motivo])).toEqual([['MIRO-C013-01', 'SEM_PRECO_VIGENTE']]);
    expect(await prisma.excecao.count()).toBe(12);
    expect(await prisma.pendencia.count()).toBe(1);
  });

  it('memória de cálculo de exceções e pendências não contém dado pessoal', async () => {
    const excecoesGeradas = await auditoria.listar({});
    const pendenciasGeradas = await auditoria.listarPendencias({});
    expect(excecoesGeradas).toHaveLength(12);
    expect(pendenciasGeradas).toHaveLength(1);
    for (const e of excecoesGeradas) {
      expect(contemDadoPessoal(JSON.stringify(e.memoriaCalculo))).toBe(false);
    }
    for (const p of pendenciasGeradas) {
      expect(contemDadoPessoal(JSON.stringify(p))).toBe(false);
    }
  });

  it('eventos de IA de C-006, C-007 e C-008 citam o anexo e o trecho literal', async () => {
    const eventos = await prisma.eventoContratual.findMany({
      where: { origem: 'IA' },
      include: { documento: true },
      orderBy: { cdContrato: 'asc' },
    });
    expect(eventos.map((e) => [e.cdContrato, e.tipo, e.status, e.decididoPor])).toEqual([
      ['C-006', 'SUSPENSAO', 'SUGERIDO', null],
      ['C-007', 'ENCERRAMENTO_ANTECIPADO', 'APROVADO', 'seed'],
      ['C-008', 'ENCERRAMENTO_ANTECIPADO', 'APROVADO', 'seed'],
    ]);
    for (const e of eventos) {
      expect(e.trechoLiteral).toBeTruthy();
      expect(e.documento?.conteudoTexto).toContain(e.trechoLiteral);
    }
  });

  it('listagem começa pelas de gravidade ALTA', async () => {
    const ordem = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
    const lista = await auditoria.listar({});
    expect(lista[0].gravidade).toBe('ALTA');
    const ranks = lista.map((e) => ordem[e.gravidade]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('rodar o seed de novo não muda nada', async () => {
    const antes = await contagens();
    await executarSeed(prisma);
    expect(await contagens()).toEqual(antes);
  });

  it('C-006: sem exceção enquanto sugerida e E2 depois de aprovada', async () => {
    expect(await rotulos('C-006')).toEqual([]);
    const sugerido = await prisma.eventoContratual.findFirstOrThrow({
      where: { cdContrato: 'C-006', origem: 'IA', status: 'SUGERIDO' },
    });
    await prisma.eventoContratual.update({
      where: { id: sugerido.id },
      data: { status: 'APROVADO', decididoPor: 'teste' },
    });
    await auditoria.auditar('C-006');
    expect(await rotulos('C-006')).toEqual(['MIRO-C006-02/1:E2']);
    expect(motivo((await unica('C-006', 'E2')).memoriaCalculo)).toBe('SUSPENSO');
  });
});
