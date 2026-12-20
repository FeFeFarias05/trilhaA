import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { assinarToken } from '../auth/token-teste';
import { ExtracaoService } from '../extracao/extracao.service';
import { SugestoesController } from './sugestoes.controller';
import { SugestoesService } from './sugestoes.service';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres!';
const token = (papel: 'AUDITOR' | 'GESTOR', regional?: string): string =>
  assinarToken({ sub: 'u', papel, regional, exp: Math.floor(Date.now() / 1000) + 3600 }, SEGREDO);

describe('SugestoesController HTTP', () => {
  const listar = jest.fn().mockResolvedValue([]);
  const decidir = jest.fn().mockResolvedValue({ id: 3, status: 'APROVADO' });
  const falhas = jest.fn().mockResolvedValue([]);
  const historico = jest.fn().mockResolvedValue([]);
  const tentarDeNovo = jest.fn().mockResolvedValue({ idAnexo: 'GED-1', status: 'PENDENTE' });
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    process.env.JWT_SECRET = SEGREDO;
    const modulo = await Test.createTestingModule({
      imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), AuthModule],
      controllers: [SugestoesController],
      providers: [
        { provide: SugestoesService, useValue: { listar, decidir, historico } },
        { provide: ExtracaoService, useValue: { falhas, tentarDeNovo } },
      ],
    }).compile();
    app = modulo.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    await app.listen(0);
    base = await app.getUrl();
  });

  afterAll(() => app.close());

  const chamar = (caminho: string, jwt?: string, corpo?: unknown) =>
    fetch(`${base}${caminho}`, {
      method: corpo === undefined ? 'GET' : 'POST',
      headers: { ...(jwt && { authorization: `Bearer ${jwt}` }), 'content-type': 'application/json' },
      ...(corpo !== undefined && { body: JSON.stringify(corpo) }),
    });

  it('listas: auditor com a regional, gestor sem filtro, sem token 401', async () => {
    expect((await chamar('/sugestoes', token('AUDITOR', 'Sul'))).status).toBe(200);
    expect(listar).toHaveBeenLastCalledWith('Sul', undefined);
    expect((await chamar('/extracao/falhas', token('GESTOR'))).status).toBe(200);
    expect(falhas).toHaveBeenLastCalledWith(undefined);
    expect((await chamar('/sugestoes')).status).toBe(401);
    expect((await chamar('/sugestoes?situacao=DECIDIDA', token('GESTOR'))).status).toBe(200);
    expect(listar).toHaveBeenLastCalledWith(undefined, 'DECIDIDA');
    expect((await chamar('/sugestoes?situacao=TODAS', token('GESTOR'))).status).toBe(400);
    expect((await chamar('/sugestoes/3/decisoes', token('AUDITOR', 'Sul'))).status).toBe(200);
    expect(historico).toHaveBeenLastCalledWith(3, 'Sul');
  });

  it('decisão: auditor decide, gestor 403, corpo inválido 400', async () => {
    expect((await chamar('/sugestoes/3/decisao', token('AUDITOR', 'Sul'), { acao: 'APROVAR' })).status).toBe(201);
    expect(decidir).toHaveBeenLastCalledWith(3, { acao: 'APROVAR' }, 'u', 'Sul');
    expect((await chamar('/sugestoes/3/decisao', token('GESTOR'), { acao: 'APROVAR' })).status).toBe(403);
    expect(
      (
        await chamar('/sugestoes/3/decisao', token('AUDITOR', 'Sul'), {
          acao: 'REABRIR',
          comentario: 'justificativa ok',
        })
      ).status,
    ).toBe(201);
    expect((await chamar('/sugestoes/3/decisao', token('AUDITOR', 'Sul'), { acao: 'APAGAR' })).status).toBe(400);
    expect(
      (await chamar('/sugestoes/3/decisao', token('AUDITOR', 'Sul'), { acao: 'REJEITAR', motivo: 'X' })).status,
    ).toBe(400);
    expect(
      (await chamar('/sugestoes/3/decisao', token('AUDITOR', 'Sul'), { acao: 'APROVAR', comentario: 'x'.repeat(501) }))
        .status,
    ).toBe(400);
  });

  it('tentar de novo: auditor 200, gestor 403, id malformado 400', async () => {
    expect((await chamar('/extracao/documentos/GED-1/tentar-de-novo', token('AUDITOR', 'Sul'), {})).status).toBe(200);
    expect(tentarDeNovo).toHaveBeenLastCalledWith('GED-1', 'Sul');
    expect((await chamar('/extracao/documentos/GED-1/tentar-de-novo', token('GESTOR'), {})).status).toBe(403);
    expect((await chamar('/extracao/documentos/a%20b/tentar-de-novo', token('AUDITOR', 'Sul'), {})).status).toBe(400);
  });
});
