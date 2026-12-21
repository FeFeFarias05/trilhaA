import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { provisionRoles } from './provision-roles';

const SOURCE_TABLES = [
  'tb_contratos_mestre',
  'tb_itens_lpu_origem',
  'tb_medicoes_campo',
  'tb_faturas_sap',
  'tb_anexos_ged',
];
const DENIED = /permission denied|must be owner/;

const roleUrl = (password: string): string => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.username = 'trilha_app';
  url.password = password;
  return url.toString();
};

describe('papel trilha_app', () => {
  const admin = new PrismaClient();
  const oldPassword = randomBytes(16).toString('hex');
  const password = randomBytes(16).toString('hex');
  const outputs: string[] = [];
  let app: PrismaClient;

  beforeAll(async () => {
    const capture = (writer: typeof process.stdout.write) =>
      ((excerpt: string | Uint8Array, ...rest: never[]) => {
        outputs.push(String(excerpt));
        return writer(excerpt, ...rest);
      }) as typeof process.stdout.write;
    const stdout = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation(capture(process.stdout.write.bind(process.stdout)));
    const stderr = jest
      .spyOn(process.stderr, 'write')
      .mockImplementation(capture(process.stderr.write.bind(process.stderr)));
    try {
      await provisionRoles(admin, oldPassword);
      await provisionRoles(admin, password);
      await expect(provisionRoles(admin, 'curta')).rejects.toThrow(/APP_DB_PASSWORD/);
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
    app = new PrismaClient({ datasourceUrl: roleUrl(password) });
  });

  afterAll(async () => {
    await admin.category.deleteMany({ where: { categoryCode: 'TESTE-PAPEL' } });
    await app.$disconnect();
    await admin.$disconnect();
  });

  it('a senha não aparece em nenhuma saída do provisionamento', () => {
    expect(outputs.join('')).not.toContain(password);
    expect(outputs.join('')).not.toContain(oldPassword);
  });

  it('a senha antiga deixa de valer depois de reprovisionar', async () => {
    const old = new PrismaClient({ datasourceUrl: roleUrl(oldPassword) });
    await expect(old.$queryRaw`SELECT 1`).rejects.toThrow();
    await old.$disconnect();
  });

  it.each(SOURCE_TABLES)('lê origem.%s', async (table) => {
    await expect(app.$queryRawUnsafe(`SELECT count(*) FROM origem.${table}`)).resolves.toBeDefined();
  });

  it.each(SOURCE_TABLES)('não escreve em origem.%s', async (table) => {
    await expect(app.$executeRawUnsafe(`INSERT INTO origem.${table} DEFAULT VALUES`)).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe(`UPDATE origem.${table} SET cd_contrato = cd_contrato`)).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe(`DELETE FROM origem.${table}`)).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe(`TRUNCATE origem.${table}`)).rejects.toThrow(DENIED);
  });

  it('insere, altera e apaga em auditoria', async () => {
    await app.category.create({ data: { categoryCode: 'TESTE-PAPEL', categoryName: 'Teste' } });
    await app.category.update({ where: { categoryCode: 'TESTE-PAPEL' }, data: { categoryName: 'Teste 2' } });
    await expect(app.category.delete({ where: { categoryCode: 'TESTE-PAPEL' } })).resolves.toMatchObject({
      categoryName: 'Teste 2',
    });
  });

  it('insere em decisao_excecao mas não altera nem apaga', async () => {
    await expect(app.$queryRaw`SELECT count(*) FROM audit.exception_decision`).resolves.toBeDefined();
    await expect(app.$executeRawUnsafe('UPDATE audit.exception_decision SET comment = comment')).rejects.toThrow(
      DENIED,
    );
    await expect(app.$executeRawUnsafe('DELETE FROM audit.exception_decision')).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe('TRUNCATE audit.exception_decision')).rejects.toThrow(DENIED);
  });

  it('não altera o histórico por cascata ao mudar o id da exceção', async () => {
    await admin.category.create({ data: { categoryCode: 'TESTE-PAPEL', categoryName: 'Teste' } });
    const contract = await admin.contract.create({
      data: {
        contractCode: 'TESTE-PAPEL',
        categoryCode: 'TESTE-PAPEL',
        regionCode: 'SUL',
        startDate: new Date('2024-01-01'),
        originalEndDate: new Date('2024-12-31'),
        initialCeiling: 1,
      },
    });
    const movement = await admin.invoiceMovement.create({
      data: {
        miroDocNumber: 'TESTE-PAPEL',
        line: 1,
        contractCode: contract.contractCode,
        movementType: 'INVOICE',
        invoiceIssueDate: new Date('2024-02-01'),
        invoicedQuantity: 1,
        chargedUnitPrice: 1,
        movementTotal: 1,
      },
    });
    const exception = await admin.exception.create({
      data: {
        contractCode: contract.contractCode,
        movementId: movement.id,
        code: 'E5',
        severity: 'LOW',
        calculationMemo: {},
      },
    });
    try {
      await app.exceptionDecision.create({ data: { exceptionId: exception.id, decider: 'u', decision: 'APPROVE' } });
      await expect(
        app.$executeRaw`UPDATE audit.exception SET id = id + 100000 WHERE id = ${exception.id}`,
      ).rejects.toThrow(/foreign key|violates/);
    } finally {
      await admin.exceptionDecision.deleteMany({ where: { exceptionId: exception.id } });
      await admin.exception.delete({ where: { id: exception.id } });
      await admin.invoiceMovement.delete({ where: { id: movement.id } });
      await admin.contract.delete({ where: { contractCode: contract.contractCode } });
    }
  });

  it('usa as sequências de auditoria', async () => {
    await expect(
      app.$queryRaw`SELECT nextval(pg_get_serial_sequence('audit.contract_event', 'id'))`,
    ).resolves.toBeDefined();
  });

  it('não cria nem altera estrutura', async () => {
    await expect(app.$executeRawUnsafe('CREATE TABLE audit.papel_teste (id int)')).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe('CREATE TABLE origem.papel_teste (id int)')).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe('CREATE TABLE public.papel_teste (id int)')).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe('CREATE SCHEMA papel_teste')).rejects.toThrow(DENIED);
    await expect(
      app.$executeRawUnsafe('ALTER TABLE origem.tb_contratos_mestre ADD COLUMN papel_teste int'),
    ).rejects.toThrow(DENIED);
    await expect(app.$executeRawUnsafe('ALTER TABLE audit.category ADD COLUMN papel_teste int')).rejects.toThrow(
      DENIED,
    );
    await expect(app.$executeRawUnsafe('TRUNCATE audit.category')).rejects.toThrow(DENIED);
  });
});
