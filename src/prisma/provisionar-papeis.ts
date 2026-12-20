import { PrismaClient } from '@prisma/client';

const TAMANHO_MINIMO_SENHA = 16;

export async function provisionarPapeis(prisma: PrismaClient, senha: string | undefined): Promise<void> {
  if (!senha || senha.length < TAMANHO_MINIMO_SENHA) {
    throw new Error(`APP_DB_PASSWORD ausente ou com menos de ${TAMANHO_MINIMO_SENHA} caracteres`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('trilha.senha_app', ${senha}, true)`;
    await tx.$executeRaw`DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'trilha_app') THEN
          CREATE ROLE trilha_app LOGIN;
        END IF;
        EXECUTE format(
          'ALTER ROLE trilha_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',
          current_setting('trilha.senha_app')
        );
        EXECUTE format('REVOKE CREATE ON DATABASE %I FROM trilha_app', current_database());
      END
    $$`;
    await tx.$executeRaw`REVOKE ALL ON SCHEMA origem, auditoria, public FROM trilha_app`;
    await tx.$executeRaw`GRANT USAGE ON SCHEMA origem, auditoria TO trilha_app`;
    await tx.$executeRaw`REVOKE ALL ON ALL TABLES IN SCHEMA origem, auditoria, public FROM trilha_app`;
    await tx.$executeRaw`REVOKE ALL ON ALL SEQUENCES IN SCHEMA origem, auditoria, public FROM trilha_app`;
    await tx.$executeRaw`GRANT SELECT ON ALL TABLES IN SCHEMA origem TO trilha_app`;
    await tx.$executeRaw`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auditoria TO trilha_app`;
    await tx.$executeRaw`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA auditoria TO trilha_app`;
    await tx.$executeRaw`REVOKE UPDATE, DELETE, TRUNCATE ON auditoria.decisao_excecao FROM trilha_app`;
    await tx.$executeRaw`REVOKE UPDATE, DELETE, TRUNCATE ON auditoria.decisao_sugestao FROM trilha_app`;
    await tx.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA auditoria GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO trilha_app`;
    await tx.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA auditoria GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO trilha_app`;
  });
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL_ADMIN;
  if (!url) throw new Error('DATABASE_URL_ADMIN ausente');
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    await provisionarPapeis(prisma, process.env.APP_DB_PASSWORD);
    console.log('Papel trilha_app provisionado');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((erro: unknown) => {
    console.error(erro instanceof Error ? erro.message : 'Falha ao provisionar o papel trilha_app');
    process.exit(1);
  });
}
