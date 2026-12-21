import { SuggestionRejectionReason } from '@prisma/client';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideSuggestionDto {
  @IsIn(['APPROVE', 'REJECT', 'REOPEN'])
  action!: 'APPROVE' | 'REJECT' | 'REOPEN';

  @IsOptional()
  @IsEnum(SuggestionRejectionReason)
  reason?: SuggestionRejectionReason;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}

export class ListSuggestionsDto {
  @IsOptional()
  @IsIn(['PENDING', 'DECIDED'])
  state?: 'PENDING' | 'DECIDED';
}
