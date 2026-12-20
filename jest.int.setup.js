const { existsSync, readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');

const arquivo = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};
const admin = process.env.DATABASE_URL_ADMIN ?? arquivo.DATABASE_URL_ADMIN;
if (!admin) throw new Error('DATABASE_URL_ADMIN é obrigatória para os testes de integração');
process.env.DATABASE_URL = admin;
