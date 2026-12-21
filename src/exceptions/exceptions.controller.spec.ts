import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { AuthModule } from '../auth/auth.module';
import { signToken } from '../auth/test-token';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { DecisionsController } from '../decisions/decisions.controller';
import { DecisionsService } from '../decisions/decisions.service';
import { WorkspaceController } from '../workspace/workspace.controller';
import { WorkspaceService } from '../workspace/workspace.service';
import { AuditService } from './audit.service';
import { ExceptionsController } from './exceptions.controller';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!';
const manager: AuthenticatedUser = { sub: 'g', role: 'MANAGER', region: null };
const southAuditor: AuthenticatedUser = { sub: 'a', role: 'AUDITOR', region: 'Sul' };
const token = (role: 'AUDITOR' | 'MANAGER', region?: string): string =>
  signToken({ sub: 'u', role, region, exp: Math.floor(Date.now() / 1000) + 3600 }, SECRET);
const withToken = (jwt: string) => ({ headers: { authorization: `Bearer ${jwt}` } });

describe('ExceptionsController', () => {
  const audit = jest.fn();
  const list = jest.fn();
  const listPendingItems = jest.fn();
  const decide = jest.fn();
  const history = jest.fn();
  const build = jest.fn();
  const controller = new ExceptionsController({ audit, list, listPendingItems } as unknown as AuditService);

  beforeEach(() => jest.resetAllMocks());

  it('propaga 404 de contrato desconhecido', async () => {
    audit.mockRejectedValue(new NotFoundException());
    await expect(controller.audit({ contractCode: 'X' }, southAuditor)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('serializa dinheiro como string', async () => {
    audit.mockResolvedValue({
      exceptions: [
        {
          code: 'E1',
          severity: 'MEDIUM',
          movementId: 1,
          direction: 'ABOVE',
          chargedAmount: new Prisma.Decimal(120),
          dueAmount: null,
          difference: new Prisma.Decimal('20.5'),
          memo: { rule: 'r', inputs: {}, steps: [], result: 'x' },
        },
      ],
      pendingItems: [],
    });
    const result = await controller.audit({ contractCode: 'C1' }, southAuditor);
    expect(result.exceptions[0]).toMatchObject({
      chargedAmount: '120.00',
      dueAmount: null,
      difference: '20.50',
    });
  });

  it('serializa quatro casas decimais sem arredondar', async () => {
    audit.mockResolvedValue({
      exceptions: [
        {
          code: 'E1',
          severity: 'MEDIUM',
          movementId: 1,
          direction: 'ABOVE',
          chargedAmount: new Prisma.Decimal('10.1239'),
          dueAmount: new Prisma.Decimal('10.1234'),
          difference: new Prisma.Decimal('0.0005'),
          memo: { rule: 'r', inputs: {}, steps: [], result: 'x' },
        },
      ],
      pendingItems: [],
    });
    const result = await controller.audit({ contractCode: 'C1' }, southAuditor);
    expect(result.exceptions[0]).toMatchObject({
      chargedAmount: '10.1239',
      dueAmount: '10.1234',
      difference: '0.0005',
    });
  });

  it('repassa os filtros da listagem', async () => {
    list.mockResolvedValue([]);
    await expect(controller.list({ contractCode: 'C1', regionCode: 'SUL' }, manager)).resolves.toEqual([]);
    expect(list).toHaveBeenCalledWith({ contractCode: 'C1', regionCode: 'SUL' });
  });

  it('inclui a regional do contrato em cada exceção listada', async () => {
    list.mockResolvedValue([
      {
        id: 1,
        contractCode: 'C1',
        movementId: 7,
        code: 'E1',
        severity: 'HIGH',
        direction: 'ABOVE',
        chargedAmount: new Prisma.Decimal(12),
        dueAmount: null,
        difference: new Prisma.Decimal(2),
        status: 'OPEN',
        obsolete: false,
        calculationMemo: {},
        contract: { regionCode: 'Sul' },
      },
    ]);
    const [item] = await controller.list({}, manager);
    expect(item).toMatchObject({ id: 1, contractCode: 'C1', regionCode: 'Sul' });
    expect(Object.keys(item)).toEqual([
      'id',
      'contractCode',
      'regionCode',
      'movementId',
      'code',
      'severity',
      'direction',
      'chargedAmount',
      'dueAmount',
      'difference',
      'status',
      'obsolete',
      'calculationMemo',
    ]);
  });

  it('repassa os filtros e formata a listagem de pendências', async () => {
    const line = {
      id: 1,
      contractCode: 'C1',
      movementId: 7,
      reason: 'NO_PRICE_IN_FORCE',
      movement: { miroDocNumber: 'D1', line: 2, measurementRefId: 'B1' },
      contract: { regionCode: 'Sul' },
    };
    listPendingItems.mockResolvedValue([line]);
    await expect(controller.listPendingItems({ contractCode: 'C1' }, manager)).resolves.toEqual([
      {
        id: 1,
        contractCode: 'C1',
        regionCode: 'Sul',
        movementId: 7,
        miroDocNumber: 'D1',
        line: 2,
        measurementRefId: 'B1',
        reason: 'NO_PRICE_IN_FORCE',
      },
    ]);
    expect(listPendingItems).toHaveBeenCalledWith({ contractCode: 'C1' });
  });

  describe('HTTP', () => {
    let app: INestApplication;
    let base: string;
    const managerToken = token('MANAGER');
    const auditorToken = token('AUDITOR', 'Sul');

    beforeAll(async () => {
      process.env.JWT_SECRET = SECRET;
      list.mockResolvedValue([]);
      const testModule = await Test.createTestingModule({
        imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule],
        controllers: [ExceptionsController, DecisionsController, WorkspaceController],
        providers: [
          { provide: AuditService, useValue: { audit, list, listPendingItems } },
          { provide: DecisionsService, useValue: { decide, history } },
          { provide: WorkspaceService, useValue: { build } },
        ],
      }).compile();
      app = testModule.createNestApplication();
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
      await app.listen(0);
      base = await app.getUrl();
    });

    afterAll(() => app.close());

    it('GET /exceptions?foo=1 responde 400', async () => {
      const response = await fetch(`${base}/exceptions?foo=1`, withToken(managerToken));
      expect(response.status).toBe(400);
    });

    it.each(['contractCode', 'regionCode'])('GET /exceptions com %s inválido responde 400', async (field) => {
      for (const amount of ['a%20b', 'x'.repeat(31), "C1'--"]) {
        const response = await fetch(`${base}/exceptions?${field}=${amount}`, withToken(managerToken));
        expect(response.status).toBe(400);
      }
    });

    it('POST /audit com contractCode inválido responde 400', async () => {
      for (const amount of ['a%20b', 'x'.repeat(31), 'C1.2']) {
        const response = await fetch(`${base}/audit/${amount}`, {
          method: 'POST',
          headers: withToken(auditorToken).headers,
        });
        expect(response.status).toBe(400);
      }
      expect(audit).not.toHaveBeenCalled();
    });

    it('POST /audit com contractCode válido responde 200', async () => {
      audit.mockResolvedValue({ exceptions: [], pendingItems: [] });
      const response = await fetch(`${base}/audit/C-001`, { method: 'POST', headers: withToken(auditorToken).headers });
      expect(response.status).toBe(200);
      expect(audit).toHaveBeenCalledWith('C-001', 'Sul');
    });

    it('GET /pending-items rejeita parâmetro desconhecido e filtros inválidos', async () => {
      expect((await fetch(`${base}/pending-items?foo=1`, withToken(managerToken))).status).toBe(400);
      expect((await fetch(`${base}/pending-items?regionCode=a%20b`, withToken(managerToken))).status).toBe(400);
      expect(
        (await fetch(`${base}/pending-items?contractCode=${'x'.repeat(31)}`, withToken(managerToken))).status,
      ).toBe(400);
    });

    it('GET /pending-items com filtros válidos repassa e responde 200', async () => {
      listPendingItems.mockResolvedValue([]);
      const response = await fetch(`${base}/pending-items?contractCode=C-001&regionCode=Sul`, withToken(managerToken));
      expect(response.status).toBe(200);
      expect(listPendingItems).toHaveBeenCalledWith({ contractCode: 'C-001', regionCode: 'Sul' });
    });

    it('GET /exceptions com filtro válido responde 200', async () => {
      list.mockResolvedValue([]);
      const response = await fetch(`${base}/exceptions?regionCode=SUL`, withToken(managerToken));
      expect(response.status).toBe(200);
    });

    describe('isolamento por regional', () => {
      it('auditor lista só a própria regional', async () => {
        list.mockResolvedValue([]);
        listPendingItems.mockResolvedValue([]);
        expect((await fetch(`${base}/exceptions`, withToken(auditorToken))).status).toBe(200);
        expect(list).toHaveBeenCalledWith({ regionCode: 'Sul' });
        expect((await fetch(`${base}/pending-items`, withToken(auditorToken))).status).toBe(200);
        expect(listPendingItems).toHaveBeenCalledWith({ regionCode: 'Sul' });
      });

      it('auditor com regionCode na URL recebe 400 sem consultar', async () => {
        expect((await fetch(`${base}/exceptions?regionCode=Nordeste`, withToken(auditorToken))).status).toBe(400);
        expect((await fetch(`${base}/pending-items?regionCode=Sul`, withToken(auditorToken))).status).toBe(400);
        expect(list).not.toHaveBeenCalled();
        expect(listPendingItems).not.toHaveBeenCalled();
      });

      it('gestor lista todas e filtra por regionCode', async () => {
        list.mockResolvedValue([]);
        await fetch(`${base}/exceptions`, withToken(managerToken));
        expect(list).toHaveBeenLastCalledWith({});
        await fetch(`${base}/exceptions?regionCode=Nordeste`, withToken(managerToken));
        expect(list).toHaveBeenLastCalledWith({ regionCode: 'Nordeste' });
      });

      it('auditar repassa a regional do auditor', async () => {
        audit.mockResolvedValue({ exceptions: [], pendingItems: [] });
        await fetch(`${base}/audit/C-009`, { method: 'POST', headers: withToken(auditorToken).headers });
        expect(audit).toHaveBeenCalledWith('C-009', 'Sul');
      });

      it('POST /audit responde 403 para gestor sem auditar', async () => {
        const response = await fetch(`${base}/audit/C-009`, {
          method: 'POST',
          headers: withToken(managerToken).headers,
        });
        expect(response.status).toBe(403);
        expect(audit).not.toHaveBeenCalled();
      });

      describe('decisões', () => {
        const post = (jwt: string, path: string, body: unknown) =>
          fetch(`${base}${path}`, {
            method: 'POST',
            headers: { ...withToken(jwt).headers, 'content-type': 'application/json' },
            body: JSON.stringify(body),
          });
        const valid = { action: 'REJECT', expectedStatus: 'OPEN', reason: 'OTHER', comment: 'comentário suficiente' };

        it('auditor decide na própria regional com o sub do token', async () => {
          decide.mockResolvedValue({ id: 7, status: 'REJECTED' });
          const response = await post(auditorToken, '/exceptions/7/decisions', valid);
          expect(response.status).toBe(201);
          expect(decide).toHaveBeenCalledWith(7, valid, 'u', 'Sul');
        });

        it('gestor recebe 403 sem decidir', async () => {
          expect((await post(managerToken, '/exceptions/7/decisions', valid)).status).toBe(403);
          expect(decide).not.toHaveBeenCalled();
        });

        it.each([
          ['id não numérico', '/exceptions/abc/decisions', valid],
          ['ação desconhecida', '/exceptions/7/decisions', { ...valid, action: 'APAGAR' }],
          ['status desconhecido', '/exceptions/7/decisions', { ...valid, expectedStatus: 'X' }],
          ['motivo fora da lista', '/exceptions/7/decisions', { ...valid, reason: 'QUALQUER' }],
          ['campo desconhecido', '/exceptions/7/decisions', { ...valid, decider: 'outro' }],
          ['comentário não texto', '/exceptions/7/decisions', { ...valid, comment: 123 }],
          ['sem ação', '/exceptions/7/decisions', { expectedStatus: 'OPEN' }],
          ['sem status esperado', '/exceptions/7/decisions', { action: 'APPROVE' }],
          ['comentário acima de 500', '/exceptions/7/decisions', { ...valid, comment: 'x'.repeat(501) }],
        ])('%s responde 400', async (_name, path, body) => {
          expect((await post(auditorToken, path, body)).status).toBe(400);
          expect(decide).not.toHaveBeenCalled();
        });

        it('histórico: auditor com a regional, gestor sem filtro', async () => {
          history.mockResolvedValue({ id: 7, decisions: [] });
          expect((await fetch(`${base}/exceptions/7/decisions`, withToken(auditorToken))).status).toBe(200);
          expect(history).toHaveBeenLastCalledWith(7, 'Sul');
          expect((await fetch(`${base}/exceptions/7/decisions`, withToken(managerToken))).status).toBe(200);
          expect(history).toHaveBeenLastCalledWith(7, undefined);
        });

        it('sem token responde 401', async () => {
          expect((await fetch(`${base}/exceptions/7/decisions`)).status).toBe(401);
          expect((await post('', '/exceptions/7/decisions', valid)).status).toBe(401);
        });
      });

      it('workspace: auditor com a regional, gestor sem filtro, id inválido 400, sem token 401', async () => {
        build.mockResolvedValue({ exception: { id: 7 } });
        expect((await fetch(`${base}/exceptions/7/workspace`, withToken(auditorToken))).status).toBe(200);
        expect(build).toHaveBeenLastCalledWith(7, 'Sul');
        expect((await fetch(`${base}/exceptions/7/workspace`, withToken(managerToken))).status).toBe(200);
        expect(build).toHaveBeenLastCalledWith(7, undefined);
        expect((await fetch(`${base}/exceptions/x/workspace`, withToken(managerToken))).status).toBe(400);
        expect((await fetch(`${base}/exceptions/7/workspace`)).status).toBe(401);
      });

      it('rotas protegidas respondem 401 sem token', async () => {
        expect((await fetch(`${base}/exceptions`)).status).toBe(401);
        expect((await fetch(`${base}/pending-items`)).status).toBe(401);
        expect((await fetch(`${base}/audit/C-009`, { method: 'POST' })).status).toBe(401);
      });
    });
  });
});
