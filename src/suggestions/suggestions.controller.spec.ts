import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { signToken } from '../auth/test-token';
import { ExtractionController } from '../extraction/extraction.controller';
import { ExtractionService } from '../extraction/extraction.service';
import { SuggestionsController } from './suggestions.controller';
import { SuggestionsService } from './suggestions.service';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
const token = (role: 'AUDITOR' | 'MANAGER', region?: string): string =>
  signToken({ sub: 'u', role, region, exp: Math.floor(Date.now() / 1000) + 3600 }, SECRET);

describe('SuggestionsController HTTP', () => {
  const list = jest.fn().mockResolvedValue([]);
  const decide = jest.fn().mockResolvedValue({ id: 3, status: 'APPROVED' });
  const failures = jest.fn().mockResolvedValue([]);
  const history = jest.fn().mockResolvedValue([]);
  const retry = jest.fn().mockResolvedValue({ attachmentId: 'GED-1', status: 'PENDING' });
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    process.env.JWT_SECRET = SECRET;
    const testModule = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule],
      controllers: [SuggestionsController, ExtractionController],
      providers: [
        { provide: SuggestionsService, useValue: { list, decide, history } },
        { provide: ExtractionService, useValue: { failures, retry } },
      ],
    }).compile();
    app = testModule.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const request = (path: string, jwt?: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(jwt && { authorization: `Bearer ${jwt}` }), 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  it('listas: auditor com a regional, gestor sem filtro, sem token 401', async () => {
    expect((await request('/suggestions', token('AUDITOR', 'Sul'))).status).toBe(200);
    expect(list).toHaveBeenLastCalledWith('Sul', undefined);
    expect((await request('/extraction/failures', token('MANAGER'))).status).toBe(200);
    expect(failures).toHaveBeenLastCalledWith(undefined);
    expect((await request('/suggestions')).status).toBe(401);
    expect((await request('/suggestions?state=DECIDED', token('MANAGER'))).status).toBe(200);
    expect(list).toHaveBeenLastCalledWith(undefined, 'DECIDED');
    expect((await request('/suggestions?state=TODAS', token('MANAGER'))).status).toBe(400);
    expect((await request('/suggestions/3/decisions', token('AUDITOR', 'Sul'))).status).toBe(200);
    expect(history).toHaveBeenLastCalledWith(3, 'Sul');
  });

  it('decisão: auditor decide, gestor 403, corpo inválido 400', async () => {
    expect((await request('/suggestions/3/decision', token('AUDITOR', 'Sul'), { action: 'APPROVE' })).status).toBe(201);
    expect(decide).toHaveBeenLastCalledWith(3, { action: 'APPROVE' }, 'u', 'Sul');
    expect((await request('/suggestions/3/decision', token('MANAGER'), { action: 'APPROVE' })).status).toBe(403);
    expect(
      (
        await request('/suggestions/3/decision', token('AUDITOR', 'Sul'), {
          action: 'REOPEN',
          comment: 'justificativa ok',
        })
      ).status,
    ).toBe(201);
    expect((await request('/suggestions/3/decision', token('AUDITOR', 'Sul'), { action: 'APAGAR' })).status).toBe(400);
    expect(
      (await request('/suggestions/3/decision', token('AUDITOR', 'Sul'), { action: 'REJECT', reason: 'X' })).status,
    ).toBe(400);
    expect(
      (
        await request('/suggestions/3/decision', token('AUDITOR', 'Sul'), {
          action: 'APPROVE',
          comment: 'x'.repeat(501),
        })
      ).status,
    ).toBe(400);
  });

  it('tentar de novo: auditor 200, gestor 403, id malformado 400', async () => {
    expect((await request('/extraction/documents/GED-1/retry', token('AUDITOR', 'Sul'), {})).status).toBe(200);
    expect(retry).toHaveBeenLastCalledWith('GED-1', 'Sul');
    expect((await request('/extraction/documents/GED-1/retry', token('MANAGER'), {})).status).toBe(403);
    expect((await request('/extraction/documents/a%20b/retry', token('AUDITOR', 'Sul'), {})).status).toBe(400);
  });
});
