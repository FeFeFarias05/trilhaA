import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { provisionarPapeis } from './provisionar-papeis';

const TABELAS_ORIGEM = [
  'tb_contratos_mestre',
  'tb_itens_lpu_origem',
  'tb_medicoes_campo',
  'tb_faturas_sap',
  'tb_anexos_ged',
];
const NEGADO = /permission denied|must be owner/;

const urlDoPapel = (senha: string): string => {
  const url = new URL(process.env.DATABASE_URL ?? '');
  url.username = 'trilha_app';
  url.password = senha;
  return url.toString();
};

describe('papel trilha_app', () => {
  const admin = new PrismaClient();
  const senhaAntiga = randomBytes(16).toString('hex');
  const senha = randomBytes(16).toString('hex');
  const saidas: string[] = [];
  let app: PrismaClient;

  beforeAll(async () => {
    const capturar = (escrita: typeof process.stdout.write) =>
      ((trecho: string | Uint8Array, ...resto: never[]) => {
        saidas.push(String(trecho));
        return escrita(trecho, ...resto);
      }) as typeof process.stdout.write;
    const stdout = jest.spyOn(process.stdout, 'write').mockImplementation(capturar(process.stdout.write.bind(process.stdout)));
    const stderr = jest.spyOn(process.stderr, 'write').mockImplementation(capturar(process.stderr.write.bind(process.stderr)));
    try {
      await provisionarPapeis(admin, senhaAntiga);
      await provisionarPapeis(admin, senha);
      await expect(provisionarPapeis(admin, 'curta')).rejects.toThrow(/APP_DB_PASSWORD/);
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }
    app = new PrismaClient({ datasourceUrl: urlDoPapel(senha) });
  });

  afterAll(async () => {
    await admin.categoria.deleteMany({ where: { cdCategoria: 'TESTE-PAPEL' } });
    await app.$disconnect();
    await admin.$disconnect();
  });

  it('a senha não aparece em nenhuma saída do provisionamento', () => {
    expect(saidas.join('')).not.toContain(senha);
    expect(saidas.join('')).not.toContain(senhaAntiga);
  });

  it('a senha antiga deixa de valer depois de reprovisionar', async () => {
    const antigo = new PrismaClient({ datasourceUrl: urlDoPapel(senhaAntiga) });
    await expect(antigo.$queryRaw`SELECT 1`).rejects.toThrow();
    await antigo.$disconnect();
  });

  it.each(TABELAS_ORIGEM)('lê origem.%s', async (tabela) => {
    await expect(app.$queryRawUnsafe(`SELECT count(*) FROM origem.${tabela}`)).resolves.toBeDefined();
  });

  it.each(TABELAS_ORIGEM)('não escreve em origem.%s', async (tabela) => {
    await expect(app.$executeRawUnsafe(`INSERT INTO origem.${tabela} DEFAULT VALUES`)).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe(`UPDATE origem.${tabela} SET cd_contrato = cd_contrato`)).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe(`DELETE FROM origem.${tabela}`)).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe(`TRUNCATE origem.${tabela}`)).rejects.toThrow(NEGADO);
  });

  it('insere, altera e apaga em auditoria', async () => {
    await app.categoria.create({ data: { cdCategoria: 'TESTE-PAPEL', nmCategoria: 'Teste' } });
    await app.categoria.update({ where: { cdCategoria: 'TESTE-PAPEL' }, data: { nmCategoria: 'Teste 2' } });
    await expect(app.categoria.delete({ where: { cdCategoria: 'TESTE-PAPEL' } })).resolves.toMatchObject({ nmCategoria: 'Teste 2' });
  });

  it('insere em decisao_excecao mas não altera nem apaga', async () => {
    await expect(app.$queryRaw`SELECT count(*) FROM auditoria.decisao_excecao`).resolves.toBeDefined();
    await expect(app.$executeRawUnsafe('UPDATE auditoria.decisao_excecao SET comentario = comentario')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('DELETE FROM auditoria.decisao_excecao')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('TRUNCATE auditoria.decisao_excecao')).rejects.toThrow(NEGADO);
  });

  it('não altera o histórico por cascata ao mudar o id da exceção', async () => {
    await admin.categoria.create({ data: { cdCategoria: 'TESTE-PAPEL', nmCategoria: 'Teste' } });
    const contrato = await admin.contrato.create({
      data: {
        cdContrato: 'TESTE-PAPEL',
        cdCategoria: 'TESTE-PAPEL',
        cdRegional: 'SUL',
        dtInicio: new Date('2024-01-01'),
        dtFimOriginal: new Date('2024-12-31'),
        vlTetoInicial: 1,
      },
    });
    const movimento = await admin.movimentoFatura.create({
      data: {
        nrDocMiro: 'TESTE-PAPEL',
        linha: 1,
        cdContrato: contrato.cdContrato,
        tpMovimento: 'FATURA',
        dtEmissaoNf: new Date('2024-02-01'),
        qtdFaturada: 1,
        vlUnitarioCobrado: 1,
        vlTotalMovimento: 1,
      },
    });
    const excecao = await admin.excecao.create({
      data: { cdContrato: contrato.cdContrato, idMovimento: movimento.id, codigo: 'E5', gravidade: 'BAIXA', memoriaCalculo: {} },
    });
    try {
      await app.decisaoExcecao.create({ data: { idExcecao: excecao.id, decisor: 'u', decisao: 'APROVAR' } });
      await expect(app.$executeRaw`UPDATE auditoria.excecao SET id = id + 100000 WHERE id = ${excecao.id}`).rejects.toThrow(
        /foreign key|violates/,
      );
    } finally {
      await admin.decisaoExcecao.deleteMany({ where: { idExcecao: excecao.id } });
      await admin.excecao.delete({ where: { id: excecao.id } });
      await admin.movimentoFatura.delete({ where: { id: movimento.id } });
      await admin.contrato.delete({ where: { cdContrato: contrato.cdContrato } });
    }
  });

  it('usa as sequências de auditoria', async () => {
    await expect(app.$queryRaw`SELECT nextval(pg_get_serial_sequence('auditoria.evento_contratual', 'id'))`).resolves.toBeDefined();
  });

  it('não cria nem altera estrutura', async () => {
    await expect(app.$executeRawUnsafe('CREATE TABLE auditoria.papel_teste (id int)')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('CREATE TABLE origem.papel_teste (id int)')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('CREATE TABLE public.papel_teste (id int)')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('CREATE SCHEMA papel_teste')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('ALTER TABLE origem.tb_contratos_mestre ADD COLUMN papel_teste int')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('ALTER TABLE auditoria.categoria ADD COLUMN papel_teste int')).rejects.toThrow(NEGADO);
    await expect(app.$executeRawUnsafe('TRUNCATE auditoria.categoria')).rejects.toThrow(NEGADO);
  });
});
