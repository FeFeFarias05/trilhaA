import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvVars } from '../config/env.validation';
import { configDoAmbiente, ExtracaoService } from '../extracao/extracao.service';
import { ExtracaoWorker } from '../extracao/extracao.worker';
import { PrismaService } from '../prisma/prisma.service';
import { SugestoesController } from '../sugestoes/sugestoes.controller';
import { SugestoesService } from '../sugestoes/sugestoes.service';
import { SaldoModule } from '../saldo/saldo.module';
import { DecisoesService } from '../decisoes/decisoes.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { ContratosController } from '../contratos/contratos.controller';
import { ContratosService } from '../contratos/contratos.service';
import { AuditoriaService } from './auditoria.service';
import { ExcecoesController } from './excecoes.controller';
import { RegistroDetectores } from './registro-detectores';

@Module({
  imports: [SaldoModule],
  controllers: [ExcecoesController, SugestoesController, ContratosController],
  providers: [
    AuditoriaService,
    DecisoesService,
    WorkspaceService,
    RegistroDetectores,
    SugestoesService,
    ContratosService,
    ExtracaoWorker,
    {
      provide: ExtracaoService,
      inject: [PrismaService, ConfigService],
      useFactory: (prisma: PrismaService, config: ConfigService<EnvVars, true>) =>
        new ExtracaoService(prisma, configDoAmbiente(config)),
    },
  ],
  exports: [RegistroDetectores],
})
export class ExcecoesModule {}
