import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { DecisoesService } from '../decisoes/decisoes.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { AuditoriaService } from '../excecoes/auditoria.service';
import { ExcecoesController } from '../excecoes/excecoes.controller';
import { HealthController } from '../health/health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import { assinarToken } from './token-teste';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres!';
const agora = (): number => Math.floor(Date.now() / 1000);
const valido = { sub: 'u1', papel: 'AUDITOR', regional: 'Sul', exp: agora() + 3600 };

describe('autenticação por JWT', () => {
  let app: INestApplication;
  let base: string;
  const listar = jest.fn().mockResolvedValue([]);

  beforeAll(async () => {
    process.env.JWT_SECRET = SEGREDO;
    const modulo = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        AuthModule,
      ],
      controllers: [ExcecoesController, HealthController],
      providers: [
        { provide: AuditoriaService, useValue: { listar } },
        { provide: DecisoesService, useValue: {} },
        { provide: WorkspaceService, useValue: {} },
        { provide: PrismaService, useValue: { isReachable: () => Promise.resolve(true) } },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const chamar = (token?: string) =>
    fetch(`${base}/excecoes`, { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('GET /health é público', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });

  it('aceita token válido', async () => {
    expect((await chamar(assinarToken(valido, SEGREDO))).status).toBe(200);
  });

  it('responde 401 sem token ou com esquema errado', async () => {
    expect((await chamar()).status).toBe(401);
    const resposta = await fetch(`${base}/excecoes`, {
      headers: { authorization: `Basic ${assinarToken(valido, SEGREDO)}` },
    });
    expect(resposta.status).toBe(401);
  });

  it('responde 401 com token adulterado', async () => {
    const [cabecalho, , assinatura] = assinarToken(valido, SEGREDO).split('.');
    const corpo = Buffer.from(JSON.stringify({ ...valido, regional: 'Nordeste' })).toString('base64url');
    expect((await chamar(`${cabecalho}.${corpo}.${assinatura}`)).status).toBe(401);
    expect((await chamar(assinarToken(valido, `${SEGREDO}x`))).status).toBe(401);
  });

  it('responde 401 com token vencido ou sem exp', async () => {
    expect((await chamar(assinarToken({ ...valido, exp: agora() - 10 }, SEGREDO))).status).toBe(401);
    const { exp: _exp, ...semExp } = valido;
    expect((await chamar(assinarToken(semExp, SEGREDO))).status).toBe(401);
  });

  it.each([
    ['iss ausente', { iss: undefined }],
    ['iss errado', { iss: 'outro' }],
    ['aud ausente', { aud: undefined }],
    ['aud errado', { aud: 'outra-api' }],
    ['iat ausente', { iat: undefined }],
    ['iat no futuro', { iat: agora() + 3600, exp: agora() + 7200 }],
    ['iat com mais de 2 horas e exp no futuro', { iat: agora() - 7260, exp: agora() + 3600 }],
  ])('responde 401 com %s', async (_nome, extra) => {
    expect((await chamar(assinarToken({ ...valido, ...extra }, SEGREDO))).status).toBe(401);
  });

  it('aceita iat de pouco menos de 2 horas', async () => {
    expect((await chamar(assinarToken({ ...valido, iat: agora() - 7100 }, SEGREDO))).status).toBe(200);
  });

  it('rejeita alg none e HS512', async () => {
    expect((await chamar(assinarToken(valido, SEGREDO, 'none'))).status).toBe(401);
    expect((await chamar(assinarToken(valido, SEGREDO, 'HS512'))).status).toBe(401);
  });

  it.each([
    ['papel desconhecido', { ...valido, papel: 'ADMIN' }],
    ['auditor sem regional', { ...valido, regional: undefined }],
    ['auditor com regional vazia', { ...valido, regional: '' }],
    ['sem sub', { ...valido, sub: undefined }],
  ])('responde 401 com claims inválidos: %s', async (_nome, payload) => {
    expect((await chamar(assinarToken(payload, SEGREDO))).status).toBe(401);
  });

  it('gestor ignora a regional do token', async () => {
    const token = assinarToken({ ...valido, papel: 'GESTOR', regional: 'Sul' }, SEGREDO);
    listar.mockClear();
    await fetch(`${base}/excecoes`, { headers: { authorization: `Bearer ${token}` } });
    expect(listar).toHaveBeenCalledWith({});
  });
});
