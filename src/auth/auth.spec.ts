import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuditService } from '../exceptions/audit.service';
import { ExceptionsController } from '../exceptions/exceptions.controller';
import { HealthController } from '../health/health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import { signToken } from './test-token';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
const nowSeconds = (): number => Math.floor(Date.now() / 1000);
const valid = { sub: 'u1', role: 'AUDITOR', region: 'Sul', exp: nowSeconds() + 3600 };

describe('autenticação por JWT', () => {
  let app: INestApplication;
  let base: string;
  const list = jest.fn().mockResolvedValue([]);

  beforeAll(async () => {
    process.env.JWT_SECRET = SECRET;
    const testModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule],
      controllers: [ExceptionsController, HealthController],
      providers: [
        { provide: AuditService, useValue: { list } },
        { provide: PrismaService, useValue: { isReachable: () => Promise.resolve(true) } },
      ],
    }).compile();
    app = testModule.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const request = (token?: string) =>
    fetch(`${base}/exceptions`, { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('GET /health é público', async () => {
    expect((await fetch(`${base}/health`)).status).toBe(200);
  });

  it('aceita token válido', async () => {
    expect((await request(signToken(valid, SECRET))).status).toBe(200);
  });

  it('responde 401 sem token ou com esquema errado', async () => {
    expect((await request()).status).toBe(401);
    const response = await fetch(`${base}/exceptions`, {
      headers: { authorization: `Basic ${signToken(valid, SECRET)}` },
    });
    expect(response.status).toBe(401);
  });

  it('responde 401 com token adulterado', async () => {
    const [header, , signature] = signToken(valid, SECRET).split('.');
    const body = Buffer.from(JSON.stringify({ ...valid, region: 'Nordeste' })).toString('base64url');
    expect((await request(`${header}.${body}.${signature}`)).status).toBe(401);
    expect((await request(signToken(valid, `${SECRET}x`))).status).toBe(401);
  });

  it('responde 401 com token vencido ou sem exp', async () => {
    expect((await request(signToken({ ...valid, exp: nowSeconds() - 10 }, SECRET))).status).toBe(401);
    const { exp: _exp, ...withoutExp } = valid;
    expect((await request(signToken(withoutExp, SECRET))).status).toBe(401);
  });

  it.each([
    ['iss ausente', { iss: undefined }],
    ['iss errado', { iss: 'outro' }],
    ['aud ausente', { aud: undefined }],
    ['aud errado', { aud: 'outra-api' }],
    ['iat ausente', { iat: undefined }],
    ['iat no futuro', { iat: nowSeconds() + 3600, exp: nowSeconds() + 7200 }],
    ['iat com mais de 2 horas e exp no futuro', { iat: nowSeconds() - 7260, exp: nowSeconds() + 3600 }],
  ])('responde 401 com %s', async (_name, extra) => {
    expect((await request(signToken({ ...valid, ...extra }, SECRET))).status).toBe(401);
  });

  it('aceita iat de pouco menos de 2 horas', async () => {
    expect((await request(signToken({ ...valid, iat: nowSeconds() - 7100 }, SECRET))).status).toBe(200);
  });

  it('rejeita alg none e HS512', async () => {
    expect((await request(signToken(valid, SECRET, 'none'))).status).toBe(401);
    expect((await request(signToken(valid, SECRET, 'HS512'))).status).toBe(401);
  });

  it.each([
    ['papel desconhecido', { ...valid, role: 'ADMIN' }],
    ['auditor sem regional', { ...valid, region: undefined }],
    ['auditor com regional vazia', { ...valid, region: '' }],
    ['sem sub', { ...valid, sub: undefined }],
  ])('responde 401 com claims inválidos: %s', async (_name, payload) => {
    expect((await request(signToken(payload, SECRET))).status).toBe(401);
  });

  it('gestor ignora a regional do token', async () => {
    const token = signToken({ ...valid, role: 'MANAGER', region: 'Sul' }, SECRET);
    list.mockClear();
    await fetch(`${base}/exceptions`, { headers: { authorization: `Bearer ${token}` } });
    expect(list).toHaveBeenCalledWith({});
  });
});
