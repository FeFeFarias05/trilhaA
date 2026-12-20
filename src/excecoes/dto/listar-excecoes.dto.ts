import { IsOptional, IsString } from 'class-validator';

export class ListarExcecoesDto {
  @IsOptional()
  @IsString()
  cdContrato?: string;

  @IsOptional()
  @IsString()
  cdRegional?: string;
}
