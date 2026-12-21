import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvVars } from '../config/env.validation';
import { PrismaService } from '../prisma/prisma.service';
import { ExtractionController } from './extraction.controller';
import { configFromEnv, ExtractionService } from './extraction.service';
import { ExtractionWorker } from './extraction.worker';

@Module({
  controllers: [ExtractionController],
  providers: [
    ExtractionWorker,
    {
      provide: ExtractionService,
      inject: [PrismaService, ConfigService],
      useFactory: (prisma: PrismaService, config: ConfigService<EnvVars, true>) =>
        new ExtractionService(prisma, configFromEnv(config)),
    },
  ],
})
export class ExtractionModule {}
