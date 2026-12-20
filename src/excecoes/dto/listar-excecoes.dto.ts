import { IsOptional, IsString, Matches } from 'class-validator';

export const PADRAO_CODIGO = /^[A-Za-z0-9_-]{1,30}$/;

export class ListarExcecoesDto {
  @IsOptional()
  @IsString()
  @Matches(PADRAO_CODIGO)
  cdContrato?: string;

  @IsOptional()
  @IsString()
  @Matches(PADRAO_CODIGO)
  cdRegional?: string;
}
