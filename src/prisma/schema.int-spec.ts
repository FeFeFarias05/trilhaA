import { PrismaClient } from '@prisma/client';

const tablesOf = async (prisma: PrismaClient, schema: string): Promise<string[]> => {
  const rows = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = ${schema} AND table_type = 'BASE TABLE'
    ORDER BY table_name`;
  return rows.map((line) => line.table_name).filter((name) => !name.startsWith('_prisma'));
};

describe('esquema do banco', () => {
  const prisma = new PrismaClient();

  afterAll(() => prisma.$disconnect());

  it('origem tem exatamente as 5 tabelas tb_*', async () => {
    expect(await tablesOf(prisma, 'origem')).toEqual([
      'tb_anexos_ged',
      'tb_contratos_mestre',
      'tb_faturas_sap',
      'tb_itens_lpu_origem',
      'tb_medicoes_campo',
    ]);
  });

  it('audit tem as 15 tabelas do plano', async () => {
    expect(await tablesOf(prisma, 'audit')).toEqual([
      'balance_entry',
      'category',
      'clause',
      'contract',
      'contract_balance',
      'contract_event',
      'document_extraction',
      'exception',
      'exception_decision',
      'ged_document',
      'invoice_movement',
      'lpu_price',
      'measurement',
      'pending_item',
      'suggestion_decision',
    ]);
  });
});
