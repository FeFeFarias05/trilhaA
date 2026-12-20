import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { AuthModule } from '../auth/auth.module';
import { assinarToken } from '../auth/token-teste';
import { UsuarioAutenticado } from '../auth/usuario-autenticado';
import { DecisoesService } from '../decisoes/decisoes.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres!';
const gestor: UsuarioAutenticado = { sub: 'g', papel: 'GESTOR', regional: null };
const auditorSul: UsuarioAutenticado = { sub: 'a', papel: 'AUDITOR', regional: 'Sul' };
const token = (papel: 'AUDITOR' | 'GESTOR', regional?: string): string =>
  assinarToken({ sub: 'u', papel, regional, exp: Math.floor(Date.now() / 1000) + 3600 }, SEGREDO);
const com = (jwt: string) => ({ headers: { authorization: `Bearer ${jwt}` } });

describe('ExcecoesController', () => {
  const auditar = jest.fn();
  const listar = jest.fn();
  const listarPendencias = jest.fn();
  const decidir = jest.fn();
  const historico = jest.fn();
  const montar = jest.fn();
  const controller = new ExcecoesController(
    { auditar, listar, listarPendencias } as unknown as AuditoriaService,
    { decidir, historico } as unknown as DecisoesService,
    { montar } as unknown as WorkspaceService,
  );

  beforeEach(() => jest.resetAllMocks());

  it('propaga 404 de contrato desconhecido', async () => {
    auditar.mockRejectedValue(new NotFoundException());
    await expect(controller.auditar({ cdContrato: 'X' }, auditorSul)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('serializa dinheiro como string', async () => {
    auditar.mockResolvedValue({
      excecoes: [
        {
          codigo: 'E1',
          gravidade: 'MEDIA',
          idMovimento: 1,
          sentido: 'A_MAIOR',
          valorCobrado: new Prisma.Decimal(120),
          valorDevido: null,
          diferenca: new Prisma.Decimal('20.5'),
          memoria: { regra: 'r', entradas: {}, passos: [], resultado: 'x' },
        },
      ],
      pendencias: [],
    });
    const resultado = await controller.auditar({ cdContrato: 'C1' }, auditorSul);
    expect(resultado.excecoes[0]).toMatchObject({
      valorCobrado: '120.00',
      valorDevido: null,
      diferenca: '20.50',
    });
  });

  it('serializa quatro casas decimais sem arredondar', async () => {
    auditar.mockResolvedValue({
      excecoes: [
        {
          codigo: 'E1',
          gravidade: 'MEDIA',
          idMovimento: 1,
          sentido: 'A_MAIOR',
          valorCobrado: new Prisma.Decimal('10.1239'),
          valorDevido: new Prisma.Decimal('10.1234'),
          diferenca: new Prisma.Decimal('0.0005'),
          memoria: { regra: 'r', entradas: {}, passos: [], resultado: 'x' },
        },
      ],
      pendencias: [],
    });
    const resultado = await controller.auditar({ cdContrato: 'C1' }, auditorSul);
    expect(resultado.excecoes[0]).toMatchObject({
      valorCobrado: '10.1239',
      valorDevido: '10.1234',
      diferenca: '0.0005',
    });
  });

  it('repassa os filtros da listagem', async () => {
    listar.mockResolvedValue([]);
    await expect(controller.listar({ cdContrato: 'C1', cdRegional: 'SUL' }, gestor)).resolves.toEqual([]);
    expect(listar).toHaveBeenCalledWith({ cdContrato: 'C1', cdRegional: 'SUL' });
  });

  it('inclui a regional do contrato em cada exceção listada', async () => {
    listar.mockResolvedValue([
      {
        id: 1,
        cdContrato: 'C1',
        idMovimento: 7,
        codigo: 'E1',
        gravidade: 'ALTA',
        sentido: 'A_MAIOR',
        valorCobrado: new Prisma.Decimal(12),
        valorDevido: null,
        diferenca: new Prisma.Decimal(2),
        status: 'ABERTA',
        obsoleta: false,
        memoriaCalculo: {},
        contrato: { cdRegional: 'Sul' },
      },
    ]);
    const [item] = await controller.listar({}, gestor);
    expect(item).toMatchObject({ id: 1, cdContrato: 'C1', cdRegional: 'Sul' });
    expect(Object.keys(item)).toEqual([
      'id',
      'cdContrato',
      'cdRegional',
      'idMovimento',
      'codigo',
      'gravidade',
      'sentido',
      'valorCobrado',
      'valorDevido',
      'diferenca',
      'status',
      'obsoleta',
      'memoriaCalculo',
    ]);
  });

  it('repassa os filtros e formata a listagem de pendências', async () => {
    const linha = {
      id: 1,
      cdContrato: 'C1',
      idMovimento: 7,
      motivo: 'SEM_PRECO_VIGENTE',
      movimento: { nrDocMiro: 'D1', linha: 2, idBoletimRef: 'B1' },
      contrato: { cdRegional: 'Sul' },
    };
    listarPendencias.mockResolvedValue([linha]);
    await expect(controller.listarPendencias({ cdContrato: 'C1' }, gestor)).resolves.toEqual([
      { id: 1, cdContrato: 'C1', cdRegional: 'Sul', idMovimento: 7, nrDocMiro: 'D1', linha: 2, idBoletimRef: 'B1', motivo: 'SEM_PRECO_VIGENTE' },
    ]);
    expect(listarPendencias).toHaveBeenCalledWith({ cdContrato: 'C1' });
  });

  describe('HTTP', () => {
    let app: INestApplication;
    let base: string;
    const gestorToken = token('GESTOR');
    const auditorToken = token('AUDITOR', 'Sul');

    beforeAll(async () => {
      process.env.JWT_SECRET = SEGREDO;
      listar.mockResolvedValue([]);
      const modulo = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
          AuthModule,
        ],
        controllers: [ExcecoesController],
        providers: [
          { provide: AuditoriaService, useValue: { auditar, listar, listarPendencias } },
          { provide: DecisoesService, useValue: { decidir, historico } },
          { provide: WorkspaceService, useValue: { montar } },
        ],
      }).compile();
      app = modulo.createNestApplication();
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
      await app.listen(0);
      base = await app.getUrl();
    });

    afterAll(() => app.close());

    it('GET /excecoes?foo=1 responde 400', async () => {
      const resposta = await fetch(`${base}/excecoes?foo=1`, com(gestorToken));
      expect(resposta.status).toBe(400);
    });

    it.each(['cdContrato', 'cdRegional'])('GET /excecoes com %s inválido responde 400', async (campo) => {
      for (const valor of ['a%20b', 'x'.repeat(31), "C1'--"]) {
        const resposta = await fetch(`${base}/excecoes?${campo}=${valor}`, com(gestorToken));
        expect(resposta.status).toBe(400);
      }
    });

    it('POST /auditoria com cdContrato inválido responde 400', async () => {
      for (const valor of ['a%20b', 'x'.repeat(31), 'C1.2']) {
        const resposta = await fetch(`${base}/auditoria/${valor}`, { method: 'POST', headers: com(auditorToken).headers });
        expect(resposta.status).toBe(400);
      }
      expect(auditar).not.toHaveBeenCalled();
    });

    it('POST /auditoria com cdContrato válido responde 200', async () => {
      auditar.mockResolvedValue({ excecoes: [], pendencias: [] });
      const resposta = await fetch(`${base}/auditoria/C-001`, { method: 'POST', headers: com(auditorToken).headers });
      expect(resposta.status).toBe(200);
      expect(auditar).toHaveBeenCalledWith('C-001', 'Sul');
    });

    it('GET /pendencias rejeita parâmetro desconhecido e filtros inválidos', async () => {
      expect((await fetch(`${base}/pendencias?foo=1`, com(gestorToken))).status).toBe(400);
      expect((await fetch(`${base}/pendencias?cdRegional=a%20b`, com(gestorToken))).status).toBe(400);
      expect((await fetch(`${base}/pendencias?cdContrato=${'x'.repeat(31)}`, com(gestorToken))).status).toBe(400);
    });

    it('GET /pendencias com filtros válidos repassa e responde 200', async () => {
      listarPendencias.mockResolvedValue([]);
      const resposta = await fetch(`${base}/pendencias?cdContrato=C-001&cdRegional=Sul`, com(gestorToken));
      expect(resposta.status).toBe(200);
      expect(listarPendencias).toHaveBeenCalledWith({ cdContrato: 'C-001', cdRegional: 'Sul' });
    });

    it('GET /excecoes com filtro válido responde 200', async () => {
      listar.mockResolvedValue([]);
      const resposta = await fetch(`${base}/excecoes?cdRegional=SUL`, com(gestorToken));
      expect(resposta.status).toBe(200);
    });

    describe('isolamento por regional', () => {
      it('auditor lista só a própria regional', async () => {
        listar.mockResolvedValue([]);
        listarPendencias.mockResolvedValue([]);
        expect((await fetch(`${base}/excecoes`, com(auditorToken))).status).toBe(200);
        expect(listar).toHaveBeenCalledWith({ cdRegional: 'Sul' });
        expect((await fetch(`${base}/pendencias`, com(auditorToken))).status).toBe(200);
        expect(listarPendencias).toHaveBeenCalledWith({ cdRegional: 'Sul' });
      });

      it('auditor com cdRegional na URL recebe 400 sem consultar', async () => {
        expect((await fetch(`${base}/excecoes?cdRegional=Nordeste`, com(auditorToken))).status).toBe(400);
        expect((await fetch(`${base}/pendencias?cdRegional=Sul`, com(auditorToken))).status).toBe(400);
        expect(listar).not.toHaveBeenCalled();
        expect(listarPendencias).not.toHaveBeenCalled();
      });

      it('gestor lista todas e filtra por cdRegional', async () => {
        listar.mockResolvedValue([]);
        await fetch(`${base}/excecoes`, com(gestorToken));
        expect(listar).toHaveBeenLastCalledWith({});
        await fetch(`${base}/excecoes?cdRegional=Nordeste`, com(gestorToken));
        expect(listar).toHaveBeenLastCalledWith({ cdRegional: 'Nordeste' });
      });

      it('auditar repassa a regional do auditor', async () => {
        auditar.mockResolvedValue({ excecoes: [], pendencias: [] });
        await fetch(`${base}/auditoria/C-009`, { method: 'POST', headers: com(auditorToken).headers });
        expect(auditar).toHaveBeenCalledWith('C-009', 'Sul');
      });

      it('POST /auditoria responde 403 para gestor sem auditar', async () => {
        const resposta = await fetch(`${base}/auditoria/C-009`, { method: 'POST', headers: com(gestorToken).headers });
        expect(resposta.status).toBe(403);
        expect(auditar).not.toHaveBeenCalled();
      });

      describe('decisões', () => {
        const postar = (jwt: string, caminho: string, corpo: unknown) =>
          fetch(`${base}${caminho}`, {
            method: 'POST',
            headers: { ...com(jwt).headers, 'content-type': 'application/json' },
            body: JSON.stringify(corpo),
          });
        const valido = { acao: 'REJEITAR', statusEsperado: 'ABERTA', motivo: 'OUTRO', comentario: 'comentário suficiente' };

        it('auditor decide na própria regional com o sub do token', async () => {
          decidir.mockResolvedValue({ id: 7, status: 'REJEITADA' });
          const resposta = await postar(auditorToken, '/excecoes/7/decisoes', valido);
          expect(resposta.status).toBe(201);
          expect(decidir).toHaveBeenCalledWith(7, valido, 'u', 'Sul');
        });

        it('gestor recebe 403 sem decidir', async () => {
          expect((await postar(gestorToken, '/excecoes/7/decisoes', valido)).status).toBe(403);
          expect(decidir).not.toHaveBeenCalled();
        });

        it.each([
          ['id não numérico', '/excecoes/abc/decisoes', valido],
          ['ação desconhecida', '/excecoes/7/decisoes', { ...valido, acao: 'APAGAR' }],
          ['status desconhecido', '/excecoes/7/decisoes', { ...valido, statusEsperado: 'X' }],
          ['motivo fora da lista', '/excecoes/7/decisoes', { ...valido, motivo: 'QUALQUER' }],
          ['campo desconhecido', '/excecoes/7/decisoes', { ...valido, decisor: 'outro' }],
          ['comentário não texto', '/excecoes/7/decisoes', { ...valido, comentario: 123 }],
          ['sem ação', '/excecoes/7/decisoes', { statusEsperado: 'ABERTA' }],
          ['sem status esperado', '/excecoes/7/decisoes', { acao: 'APROVAR' }],
          ['comentário acima de 500', '/excecoes/7/decisoes', { ...valido, comentario: 'x'.repeat(501) }],
        ])('%s responde 400', async (_nome, caminho, corpo) => {
          expect((await postar(auditorToken, caminho, corpo)).status).toBe(400);
          expect(decidir).not.toHaveBeenCalled();
        });

        it('histórico: auditor com a regional, gestor sem filtro', async () => {
          historico.mockResolvedValue({ id: 7, decisoes: [] });
          expect((await fetch(`${base}/excecoes/7/decisoes`, com(auditorToken))).status).toBe(200);
          expect(historico).toHaveBeenLastCalledWith(7, 'Sul');
          expect((await fetch(`${base}/excecoes/7/decisoes`, com(gestorToken))).status).toBe(200);
          expect(historico).toHaveBeenLastCalledWith(7, undefined);
        });

        it('sem token responde 401', async () => {
          expect((await fetch(`${base}/excecoes/7/decisoes`)).status).toBe(401);
          expect((await postar('', '/excecoes/7/decisoes', valido)).status).toBe(401);
        });
      });

      it('workspace: auditor com a regional, gestor sem filtro, id inválido 400, sem token 401', async () => {
        montar.mockResolvedValue({ excecao: { id: 7 } });
        expect((await fetch(`${base}/excecoes/7/workspace`, com(auditorToken))).status).toBe(200);
        expect(montar).toHaveBeenLastCalledWith(7, 'Sul');
        expect((await fetch(`${base}/excecoes/7/workspace`, com(gestorToken))).status).toBe(200);
        expect(montar).toHaveBeenLastCalledWith(7, undefined);
        expect((await fetch(`${base}/excecoes/x/workspace`, com(gestorToken))).status).toBe(400);
        expect((await fetch(`${base}/excecoes/7/workspace`)).status).toBe(401);
      });

      it('rotas protegidas respondem 401 sem token', async () => {
        expect((await fetch(`${base}/excecoes`)).status).toBe(401);
        expect((await fetch(`${base}/pendencias`)).status).toBe(401);
        expect((await fetch(`${base}/auditoria/C-009`, { method: 'POST' })).status).toBe(401);
      });
    });
  });
});
