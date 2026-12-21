import { PrismaClient } from '@prisma/client';

const MIN_PASSWORD_LENGTH = 16;

export async function provisionRoles(prisma: PrismaClient, password: string | undefined): Promise<void> {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`APP_DB_PASSWORD ausente ou com menos de ${MIN_PASSWORD_LENGTH} caracteres`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('trilha.senha_app', ${password}, true)`;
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
    await tx.$executeRaw`REVOKE ALL ON SCHEMA origem, audit, public FROM trilha_app`;
    await tx.$executeRaw`GRANT USAGE ON SCHEMA origem, audit TO trilha_app`;
    await tx.$executeRaw`REVOKE ALL ON ALL TABLES IN SCHEMA origem, audit, public FROM trilha_app`;
    await tx.$executeRaw`REVOKE ALL ON ALL SEQUENCES IN SCHEMA origem, audit, public FROM trilha_app`;
    await tx.$executeRaw`GRANT SELECT ON ALL TABLES IN SCHEMA origem TO trilha_app`;
    await tx.$executeRaw`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA audit TO trilha_app`;
    await tx.$executeRaw`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA audit TO trilha_app`;
    await tx.$executeRaw`REVOKE UPDATE, DELETE, TRUNCATE ON audit.exception_decision FROM trilha_app`;
    await tx.$executeRaw`REVOKE UPDATE, DELETE, TRUNCATE ON audit.suggestion_decision FROM trilha_app`;
    await tx.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA audit GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO trilha_app`;
    await tx.$executeRaw`ALTER DEFAULT PRIVILEGES IN SCHEMA audit GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO trilha_app`;
  });
}

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL_ADMIN;
  if (!url) throw new Error('DATABASE_URL_ADMIN ausente');
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    await provisionRoles(prisma, process.env.APP_DB_PASSWORD);
    console.log('Role trilha_app provisioned');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Failed to provision the trilha_app role');
    process.exit(1);
  });
}
