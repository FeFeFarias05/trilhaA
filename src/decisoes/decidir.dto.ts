import { DecisaoAuditor, MotivoRejeicao, StatusExcecao } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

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
  comentario?: string;
}
