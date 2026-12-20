import { MotivoRejeicaoSugestao } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecidirSugestaoDto {
  @IsIn(['APROVAR', 'REJEITAR', 'REABRIR'])
  acao!: 'APROVAR' | 'REJEITAR' | 'REABRIR';

  @IsOptional()
  @IsEnum(MotivoRejeicaoSugestao)
  motivo?: MotivoRejeicaoSugestao;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comentario?: string;
}

export class ListarSugestoesDto {
  @IsOptional()
  @IsIn(['PENDENTE', 'DECIDIDA'])
  situacao?: 'PENDENTE' | 'DECIDIDA';
}
