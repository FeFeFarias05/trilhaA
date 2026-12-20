import { NotFoundException } from '@nestjs/common';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { contemDadoPessoal } from '../excecoes/privacidade';
import { RegistroDetectores } from '../excecoes/registro-detectores';
import { PrismaService } from '../prisma/prisma.service';
import { SaldoService } from '../saldo/saldo.service';
import { executarSeed } from '../seed/seed';
import { SEM_CLAUSULA_OPERACIONAL } from './clausula-do-alerta';
import { WorkspaceService } from './workspace.service';

describe('WorkspaceService com o seed', () => {
  const prisma = new PrismaService();
  const servico = new WorkspaceService(prisma);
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

  const idDe = async (cdContrato: string, codigo: 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E8', nrDocMiro?: string) =>
    (
      await prisma.excecao.findFirstOrThrow({
        where: { cdContrato, codigo, ...(nrDocMiro && { movimento: { nrDocMiro } }) },
        orderBy: { id: 'asc' },
      })
    ).id;

  beforeAll(async () => {
    await limpar();
    await executarSeed(prisma);
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  it('E1 do C-002: preço vigente de abril e cláusula do contrato original', async () => {
    const w = await servico.montar(await idDe('C-002', 'E1'));
    expect(w.competencia?.slice(5, 7)).toBe('04');
    expect(w.linhaDoTempo.precos.map((p) => [p.vlUnitario, p.nrAditivoOrigem])).toEqual([
      ['10.00', null],
      ['11.00', 'ADITIVO-1'],
    ]);
    expect(w.linhaDoTempo.vigenteNaCompetencia?.precoVigente).toMatchObject({
      vlUnitario: '10.00',
      nrAditivoOrigem: null,
    });
    expect(w.clausula?.tipo).toBe('PRECO');
    expect(w.clausula?.texto).toContain('R$ 10,00');
    expect(w.clausula?.nmArquivo).toBe('c-002-contrato.pdf');
  });

  it('E2 do C-007: trecho do encerramento e data de corte', async () => {
    const w = await servico.montar(await idDe('C-007', 'E2'));
    expect(w.clausula?.tipo).toBe('ENCERRAMENTO_ANTECIPADO');
    expect(w.clausula?.texto).toContain('encerrado antecipadamente em 30/06/2026');
    expect(w.linhaDoTempo.vigenteNaCompetencia?.dataCorte).toBe('2026-06-30');
  });

  it('E8 do C-008 usa o encerramento', async () => {
    const w = await servico.montar(await idDe('C-008', 'E8'));
    expect(w.clausula?.tipo).toBe('ENCERRAMENTO_ANTECIPADO');
  });

  it('E3 do C-009 usa o teto e E4 do C-003 usa o SLA', async () => {
    expect((await servico.montar(await idDe('C-009', 'E3'))).clausula?.texto).toContain('R$ 120.000,00');
    const sla = await servico.montar(await idDe('C-003', 'E4'));
    expect(sla.clausula?.tipo).toBe('SLA');
    expect(sla.clausula?.texto).toContain('98%');
  });

  it('E5 do C-010: sem competência e regra operacional', async () => {
    const w = await servico.montar(await idDe('C-010', 'E5'));
    expect(w.competencia).toBeNull();
    expect(w.linhaDoTempo.vigenteNaCompetencia).toBeNull();
    expect(w.linhaDoTempo.precos).toEqual([]);
    expect(w).toMatchObject({ clausula: null, semClausula: SEM_CLAUSULA_OPERACIONAL });
  });

  it('linha do tempo traz eventos sugeridos e, depois de aprovar a suspensão, E2 do C-006 mostra o trecho', async () => {
    const sugerido = await prisma.eventoContratual.findFirstOrThrow({
      where: { cdContrato: 'C-006', origem: 'IA', status: 'SUGERIDO' },
    });
    await prisma.eventoContratual.update({ where: { id: sugerido.id }, data: { status: 'APROVADO', decididoPor: 'teste' } });
    await auditoria.auditar('C-006');
    const w = await servico.montar(await idDe('C-006', 'E2'));
    expect(w.clausula?.tipo).toBe('SUSPENSAO');
    expect(['c-006-termo.pdf', 'ds_obs_juridica']).toContain(w.clausula?.nmArquivo);
    expect(w.linhaDoTempo.vigenteNaCompetencia?.suspenso).toBe(true);
    expect(w.linhaDoTempo.vigenteNaCompetencia?.idEventosAplicados).toContain(sugerido.id);
    expect(w.linhaDoTempo.eventos.find((e) => e.id === sugerido.id)).toMatchObject({
      tipo: 'SUSPENSAO',
      origem: 'IA',
      dtInicio: '2026-03-10',
      dtFim: '2026-03-20',
    });
  });

  it('outra regional e id inexistente respondem 404; gestor lê qualquer regional', async () => {
    const id = await idDe('C-003', 'E4');
    await expect(servico.montar(id, 'Sul')).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.montar(999999)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.montar(0)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servico.montar(id, 'Nordeste')).resolves.toMatchObject({ excecao: { id, cdRegional: 'Nordeste' } });
    await expect(servico.montar(id)).resolves.toMatchObject({ excecao: { id } });
  });

  it('cláusulas do seed são trechos literais do documento e sem dados pessoais', async () => {
    const clausulas = await prisma.clausula.findMany({ include: { documento: true } });
    expect(clausulas.length).toBeGreaterThanOrEqual(13 * 4);
    for (const c of clausulas) {
      expect(c.documento.conteudoTexto).toContain(c.texto);
      expect(contemDadoPessoal(c.texto)).toBe(false);
    }
  });

  it('rodar o seed de novo não duplica cláusulas', async () => {
    const antes = await prisma.clausula.count();
    await executarSeed(prisma);
    expect(await prisma.clausula.count()).toBe(antes);
  });
});
