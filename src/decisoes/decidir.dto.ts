import { DecisaoAuditor, MotivoRejeicao, StatusExcecao } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { COMENTARIO_MAX } from './transicao';

export class DecidirDto {
  @IsEnum(DecisaoAuditor)
  acao!: DecisaoAuditor;

  @IsEnum(StatusExcecao)
  statusEsperado!: StatusExcecao;

  @IsOptional()
  @IsEnum(MotivoRejeicao)
  motivo?: MotivoRejeicao;

  @IsOptional()
  @IsString()
  @MaxLength(COMENTARIO_MAX)
  comentario?: string;
}
