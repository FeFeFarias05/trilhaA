import { INestApplication, NotFoundException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';

describe('ExcecoesController', () => {
  const auditar = jest.fn();
  const listar = jest.fn();
  const listarPendencias = jest.fn();
  const controller = new ExcecoesController({ auditar, listar, listarPendencias } as unknown as AuditoriaService);

  beforeEach(() => jest.resetAllMocks());

  it('propaga 404 de contrato desconhecido', async () => {
    auditar.mockRejectedValue(new NotFoundException());
    await expect(controller.auditar({ cdContrato: 'X' })).rejects.toBeInstanceOf(NotFoundException);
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
    const resultado = await controller.auditar({ cdContrato: 'C1' });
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
    const resultado = await controller.auditar({ cdContrato: 'C1' });
    expect(resultado.excecoes[0]).toMatchObject({
      valorCobrado: '10.1239',
      valorDevido: '10.1234',
      diferenca: '0.0005',
    });
  });

  it('repassa os filtros da listagem', async () => {
    listar.mockResolvedValue([]);
    await expect(controller.listar({ cdContrato: 'C1', cdRegional: 'SUL' })).resolves.toEqual([]);
    expect(listar).toHaveBeenCalledWith({ cdContrato: 'C1', cdRegional: 'SUL' });
  });

  it('repassa os filtros e formata a listagem de pendências', async () => {
    const linha = {
      id: 1,
      cdContrato: 'C1',
      idMovimento: 7,
      motivo: 'SEM_PRECO_VIGENTE',
      movimento: { nrDocMiro: 'D1', linha: 2, idBoletimRef: 'B1' },
    };
    listarPendencias.mockResolvedValue([linha]);
    await expect(controller.listarPendencias({ cdContrato: 'C1' })).resolves.toEqual([
      { id: 1, cdContrato: 'C1', idMovimento: 7, nrDocMiro: 'D1', linha: 2, idBoletimRef: 'B1', motivo: 'SEM_PRECO_VIGENTE' },
    ]);
    expect(listarPendencias).toHaveBeenCalledWith({ cdContrato: 'C1' });
  });

  describe('HTTP', () => {
    let app: INestApplication;
    let base: string;

    beforeAll(async () => {
      listar.mockResolvedValue([]);
      const modulo = await Test.createTestingModule({
        controllers: [ExcecoesController],
        providers: [{ provide: AuditoriaService, useValue: { auditar, listar, listarPendencias } }],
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

    it.each(['cdContrato', 'cdRegional'])('GET /excecoes com %s inválido responde 400', async (campo) => {
      for (const valor of ['a%20b', 'x'.repeat(31), "C1'--"]) {
        const resposta = await fetch(`${base}/excecoes?${campo}=${valor}`);
        expect(resposta.status).toBe(400);
      }
    });

    it('POST /auditoria com cdContrato inválido responde 400', async () => {
      for (const valor of ['a%20b', 'x'.repeat(31), 'C1.2']) {
        const resposta = await fetch(`${base}/auditoria/${valor}`, { method: 'POST' });
        expect(resposta.status).toBe(400);
      }
      expect(auditar).not.toHaveBeenCalled();
    });

    it('POST /auditoria com cdContrato válido responde 200', async () => {
      auditar.mockResolvedValue({ excecoes: [], pendencias: [] });
      const resposta = await fetch(`${base}/auditoria/C-001`, { method: 'POST' });
      expect(resposta.status).toBe(200);
      expect(auditar).toHaveBeenCalledWith('C-001');
    });

    it('GET /pendencias rejeita parâmetro desconhecido e filtros inválidos', async () => {
      expect((await fetch(`${base}/pendencias?foo=1`)).status).toBe(400);
      expect((await fetch(`${base}/pendencias?cdRegional=a%20b`)).status).toBe(400);
      expect((await fetch(`${base}/pendencias?cdContrato=${'x'.repeat(31)}`)).status).toBe(400);
    });

    it('GET /pendencias com filtros válidos repassa e responde 200', async () => {
      listarPendencias.mockResolvedValue([]);
      const resposta = await fetch(`${base}/pendencias?cdContrato=C-001&cdRegional=Sul`);
      expect(resposta.status).toBe(200);
      expect(listarPendencias).toHaveBeenCalledWith({ cdContrato: 'C-001', cdRegional: 'Sul' });
    });

    it('GET /excecoes com filtro válido responde 200', async () => {
      listar.mockResolvedValue([]);
      const resposta = await fetch(`${base}/excecoes?cdRegional=SUL`);
      expect(resposta.status).toBe(200);
    });
  });
});
