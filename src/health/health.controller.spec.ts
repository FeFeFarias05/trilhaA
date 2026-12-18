import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('HealthController', () => {
  const build = (isReachable: jest.Mock) =>
    new HealthController({ isReachable } as unknown as PrismaService);

  it('retorna status ok quando o banco responde', async () => {
    const controller = build(jest.fn().mockResolvedValue(true));
    await expect(controller.check()).resolves.toEqual({ status: 'ok' });
  });

  it('lança ServiceUnavailableException quando o banco não responde', async () => {
    const controller = build(jest.fn().mockResolvedValue(false));
    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('não expõe detalhes do erro do banco', async () => {
    const controller = build(
      jest.fn().mockRejectedValue(new Error('postgres://user:senha@db')),
    );
    const error = await controller.check().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).message).not.toContain(
      'postgres://',
    );
  });
});
