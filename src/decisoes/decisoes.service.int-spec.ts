import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { DecisoesService } from './decisoes.service';

const utc = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);
const JUSTIFICATIVA = 'justificativa com tamanho suficiente';

describe('DecisoesService', () => {
  const prisma = new PrismaService();
  const servico = new DecisoesService(prisma);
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
  };

  const e1 = async () => (await prisma.excecao.findFirstOrThrow({ where: { codigo: 'E1' } })).id;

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
        vlTetoInicial: 1000,
      },
    });
    await prisma.precoLpu.create({
      data: { idSeq: 1, cdContrato: 'C1', cdItemServico: 'I1', vlUnitario: 10, dtInicioVigencia: utc('2024-01-01') },
    });
    await prisma.medicao.create({
      data: {
        idBoletim: 'B1',
        cdContrato: 'C1',
        cdItemServico: 'I1',
        dtExecucaoServico: utc('2024-03-10'),
        dtAprovacaoCampo: utc('2024-03-11'),
        qtdMedida: 10,
        pctSlaAtingido: 100,
      },
    });
    await prisma.movimentoFatura.create({
      data: {
        nrDocMiro: 'D1',
        linha: 1,
        cdContrato: 'C1',
        idBoletimRef: 'B1',
        tpMovimento: 'FATURA',
        dtEmissaoNf: utc('2024-04-01'),
        qtdFaturada: 10,
        vlUnitarioCobrado: 12,
        vlTotalMovimento: 120,
      },
    });
    await auditoria.auditar('C1');
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('aprova, reabre e rejeita, guardando o histórico em ordem', async () => {
    const id = await e1();
    await expect(servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u1', 'SUL')).resolves.toMatchObject({
      status: 'APROVADA',
      cdRegional: 'SUL',
      decisao: { acao: 'APROVAR', motivo: null, comentario: null, decisor: 'u1' },
    });
    await servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: JUSTIFICATIVA }, 'u2', 'SUL');
    await servico.decidir(
      id,
      { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'ADITIVO_NAO_REGISTRADO', comentario: `  ${JUSTIFICATIVA}  ` },
      'u2',
      'SUL',
    );
    const historico = await servico.historico(id);
    expect(historico.status).toBe('REJEITADA');
    expect(historico.decisoes.map((d) => [d.acao, d.motivo, d.comentario, d.decisor])).toEqual([
      ['APROVAR', null, null, 'u1'],
      ['REABRIR', null, JUSTIFICATIVA, 'u2'],
      ['REJEITAR', 'ADITIVO_NAO_REGISTRADO', JUSTIFICATIVA, 'u2'],
    ]);
  });

  it('reabre uma rejeitada', async () => {
    const id = await e1();
    await servico.decidir(id, { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: JUSTIFICATIVA }, 'u', 'SUL');
    await expect(
      servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'REJEITADA', comentario: JUSTIFICATIVA }, 'u', 'SUL'),
    ).resolves.toMatchObject({ status: 'ABERTA' });
  });

  it('formato inválido responde 400 sem gravar', async () => {
    const id = await e1();
    await expect(servico.decidir(id, { acao: 'REJEITAR', statusEsperado: 'ABERTA', comentario: JUSTIFICATIVA }, 'u', 'SUL')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    for (const pedido of [
      { acao: 'APROVAR', statusEsperado: 'ABERTA', motivo: 'OUTRO' },
      { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: 'x'.repeat(501) },
      { acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: 'curto' },
    ] as const) {
      await expect(servico.decidir(id, pedido, 'u', 'SUL')).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(await prisma.decisaoExcecao.count()).toBe(0);
  });

  it('limites exatos do comentário são aceitos', async () => {
    const id = await e1();
    await servico.decidir(id, { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: 'x'.repeat(10) }, 'u', 'SUL');
    await expect(
      servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'REJEITADA', comentario: 'x'.repeat(500) }, 'u', 'SUL'),
    ).resolves.toMatchObject({ status: 'ABERTA' });
  });

  it('outra regional ou id inexistente responde 404', async () => {
    const id = await e1();
    for (const [alvo, regional] of [[id, 'NORDESTE'], [999999, 'SUL'], [0, undefined], [2147483648, undefined]] as const) {
      await expect(servico.decidir(alvo, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u', regional)).rejects.toBeInstanceOf(NotFoundException);
      await expect(servico.historico(alvo, regional)).rejects.toBeInstanceOf(NotFoundException);
    }
    expect(await prisma.decisaoExcecao.count()).toBe(0);
  });

  it('status esperado desatualizado ou ação inválida respondem 409 sem gravar', async () => {
    const id = await e1();
    await servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u', 'SUL');
    await expect(servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u', 'SUL')).rejects.toBeInstanceOf(ConflictException);
    await expect(
      servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'REJEITADA', comentario: JUSTIFICATIVA }, 'u', 'SUL'),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'APROVADA' }, 'u', 'SUL')).rejects.toBeInstanceOf(ConflictException);
    expect(await prisma.decisaoExcecao.count()).toBe(1);
  });

  it('duas decisões em paralelo: uma vale e a outra recebe 409', async () => {
    const id = await e1();
    const resultados = await Promise.allSettled([
      servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u1', 'SUL'),
      servico.decidir(id, { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: JUSTIFICATIVA }, 'u2', 'SUL'),
    ]);
    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const falha = resultados.find((r) => r.status === 'rejected');
    expect(falha?.status === 'rejected' && falha.reason).toBeInstanceOf(ConflictException);
    expect(await prisma.decisaoExcecao.count()).toBe(1);
  });

  describe('reauditoria', () => {
    const corrigirFatura = () =>
      prisma.movimentoFatura.updateMany({ data: { vlUnitarioCobrado: 10, vlTotalMovimento: 100 } });
    const voltarFatura = () =>
      prisma.movimentoFatura.updateMany({ data: { vlUnitarioCobrado: 12, vlTotalMovimento: 120 } });

    it('aberta sem histórico que some é apagada', async () => {
      await corrigirFatura();
      await auditoria.auditar('C1');
      expect(await prisma.excecao.count({ where: { codigo: 'E1' } })).toBe(0);
    });

    it('reaberta que some fica obsoleta com histórico e volta ao ser detectada', async () => {
      const id = await e1();
      await servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u', 'SUL');
      await servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: JUSTIFICATIVA }, 'u', 'SUL');
      await corrigirFatura();
      await auditoria.auditar('C1');
      await expect(prisma.excecao.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({ status: 'ABERTA', obsoleta: true });
      expect(await prisma.decisaoExcecao.count({ where: { idExcecao: id } })).toBe(2);
      await voltarFatura();
      await auditoria.auditar('C1');
      await expect(prisma.excecao.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({ obsoleta: false });
    });

    it('decidida depois de obsoleta perde a marca quando volta a ser detectada', async () => {
      const id = await e1();
      await servico.decidir(id, { acao: 'APROVAR', statusEsperado: 'ABERTA' }, 'u', 'SUL');
      await servico.decidir(id, { acao: 'REABRIR', statusEsperado: 'APROVADA', comentario: JUSTIFICATIVA }, 'u', 'SUL');
      await corrigirFatura();
      await auditoria.auditar('C1');
      await servico.decidir(id, { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: JUSTIFICATIVA }, 'u', 'SUL');
      await voltarFatura();
      await auditoria.auditar('C1');
      await expect(prisma.excecao.findUniqueOrThrow({ where: { id } })).resolves.toMatchObject({ status: 'REJEITADA', obsoleta: false });
    });
  });
});
