import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<{ status: 'ok' }> {
    const reachable = await this.prisma.isReachable().catch(() => false);
    if (!reachable) {
      throw new ServiceUnavailableException('database unavailable');
    }
    return { status: 'ok' };
  }
}
