import { MotivoRejeicaoSugestao } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecidirSugestaoDto {
  @IsIn(['APROVAR', 'REJEITAR'])
  acao!: 'APROVAR' | 'REJEITAR';

  @IsOptional()
  @IsEnum(MotivoRejeicaoSugestao)
  motivo?: MotivoRejeicaoSugestao;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comentario?: string;
}
