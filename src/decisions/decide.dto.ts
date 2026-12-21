import { AuditorDecision, RejectionReason, ExceptionStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { COMMENT_MAX } from './transition';

export class DecideDto {
  @IsEnum(AuditorDecision)
  action!: AuditorDecision;

  @IsEnum(ExceptionStatus)
  expectedStatus!: ExceptionStatus;

  @IsOptional()
  @IsEnum(RejectionReason)
  reason?: RejectionReason;

  @IsOptional()
  @IsString()
  @MaxLength(COMMENT_MAX)
  comment?: string;
}
