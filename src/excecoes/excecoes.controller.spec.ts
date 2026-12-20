import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';

describe('ExcecoesController', () => {
  const auditar = jest.fn();
  const listar = jest.fn();
  const controller = new ExcecoesController({ auditar, listar } as unknown as AuditoriaService);

  beforeEach(() => jest.resetAllMocks());

  it('propaga 404 de contrato desconhecido', async () => {
    auditar.mockRejectedValue(new NotFoundException());
    await expect(controller.auditar('X')).rejects.toBeInstanceOf(NotFoundException);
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
    const resultado = await controller.auditar('C1');
    expect(resultado.excecoes[0]).toMatchObject({
      valorCobrado: '120.00',
      valorDevido: null,
      diferenca: '20.50',
    });
  });

  it('repassa os filtros da listagem', async () => {
    listar.mockResolvedValue([]);
    await expect(controller.listar({ cdContrato: 'C1', cdRegional: 'SUL' })).resolves.toEqual([]);
    expect(listar).toHaveBeenCalledWith({ cdContrato: 'C1', cdRegional: 'SUL' });
  });

  describe('HTTP', () => {
    let app: INestApplication;
    let base: string;

    beforeAll(async () => {
      listar.mockResolvedValue([]);
      const modulo = await Test.createTestingModule({
        controllers: [ExcecoesController],
        providers: [{ provide: AuditoriaService, useValue: { auditar, listar } }],
      }).compile();
      app = modulo.createNestApplication();
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
      await app.listen(0);
      base = await app.getUrl();
    });

    afterAll(() => app.close());

    it('GET /excecoes?foo=1 responde 400', async () => {
      const resposta = await fetch(`${base}/excecoes?foo=1`);
      expect(resposta.status).toBe(400);
    });

    it('GET /excecoes com filtro válido responde 200', async () => {
      listar.mockResolvedValue([]);
      const resposta = await fetch(`${base}/excecoes?cdRegional=SUL`);
      expect(resposta.status).toBe(200);
    });
  });
});
