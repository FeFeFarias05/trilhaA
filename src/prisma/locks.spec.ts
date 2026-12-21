import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lockContracts, withRetry } from './locks';

const pgError = (code: string, postgres?: string) =>
  new Prisma.PrismaClientKnownRequestError('falha', {
    code,
    clientVersion: '6',
    meta: postgres === undefined ? undefined : { code: postgres },
  });

describe('lockContracts', () => {
  it('define o prazo e trava cada contrato uma vez, em ordem crescente', async () => {
    const calls: string[] = [];
    const tx = {
      $executeRaw: (strings: TemplateStringsArray, ...values: unknown[]) => {
        calls.push(values.length ? String(values[0]) : strings.join(''));
        return Promise.resolve(0);
      },
    } as unknown as Prisma.TransactionClient;
    await lockContracts(tx, ['C-010', 'C-002', 'C-010', 'C-001']);
    expect(calls).toEqual(["SET LOCAL lock_timeout = '10s'", 'C-001', 'C-002', 'C-010']);
  });
});

describe('withRetry', () => {
  it.each([
    ['deadlock', pgError('P2010', '40P01')],
    ['serialização', pgError('P2010', '40001')],
    ['conflito de escrita do Prisma', pgError('P2034')],
  ])('%s na 1ª tentativa: a 2ª conclui', async (_, error) => {
    const fn = jest.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('ok');
    await expect(withRetry(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('desiste depois de 3 tentativas e devolve o erro', async () => {
    const error = pgError('P2010', '40P01');
    const fn = jest.fn().mockRejectedValue(error);
    await expect(withRetry(fn)).rejects.toBe(error);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('outros erros sobem sem nova tentativa', async () => {
    const error = pgError('P2002');
    const fn = jest.fn().mockRejectedValue(error);
    await expect(withRetry(fn)).rejects.toBe(error);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('espera longa pela trava vira 409', async () => {
    const fn = jest.fn().mockRejectedValue(pgError('P2010', '55P03'));
    await expect(withRetry(fn)).rejects.toThrow(new ConflictException('contrato ocupado, tente de novo'));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
