import { PrismaClient } from '@prisma/client';

const tabelasDe = async (prisma: PrismaClient, schema: string): Promise<string[]> => {
  const linhas = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = ${schema} AND table_type = 'BASE TABLE'
    ORDER BY table_name`;
  return linhas.map((linha) => linha.table_name).filter((nome) => !nome.startsWith('_prisma'));
};

describe('esquema do banco', () => {
  const prisma = new PrismaClient();

  afterAll(() => prisma.$disconnect());

  it('origem tem exatamente as 5 tabelas tb_*', async () => {
    expect(await tabelasDe(prisma, 'origem')).toEqual([
      'tb_anexos_ged',
      'tb_contratos_mestre',
      'tb_faturas_sap',
      'tb_itens_lpu_origem',
      'tb_medicoes_campo',
    ]);
  });

  it('auditoria tem as 15 tabelas do plano', async () => {
    expect(await tabelasDe(prisma, 'auditoria')).toEqual([
      'categoria',
      'clausula',
      'contrato',
      'decisao_excecao',
      'decisao_sugestao',
      'documento_ged',
      'evento_contratual',
      'excecao',
      'extracao_documento',
      'lancamento_saldo',
      'medicao',
      'movimento_fatura',
      'pendencia',
      'preco_lpu',
      'saldo_contrato',
    ]);
  });
});
