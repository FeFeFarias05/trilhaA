import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AUDIENCIA_TOKEN, DURACAO_MAXIMA_TOKEN, EMISSOR_TOKEN } from './constantes-token';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PapelGuard } from './papel.guard';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        verifyOptions: {
          algorithms: ['HS256'],
          issuer: EMISSOR_TOKEN,
          audience: AUDIENCIA_TOKEN,
          maxAge: DURACAO_MAXIMA_TOKEN,
        },
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PapelGuard },
  ],
})
export class AuthModule {}
