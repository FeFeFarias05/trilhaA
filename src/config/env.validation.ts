import 'reflect-metadata';
import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  MinLength,
  Max,
  Min,
  ValidateIf,
  validateSync,
} from 'class-validator';

export class EnvVars {
  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3001;

  @IsString()
  @MinLength(32)
  JWT_SECRET!: string;

  @IsIn(['mock', 'real'])
  GEMINI_MODE!: 'mock' | 'real';

  @ValidateIf((env: EnvVars) => env.GEMINI_MODE === 'real')
  @IsString()
  @IsNotEmpty()
  GEMINI_API_KEY?: string;

  @Matches(/^[a-z0-9][a-z0-9.-]{0,59}$/)
  GEMINI_MODEL: string = 'gemini-3.5-flash-lite';
}

export function validateEnv(config: Record<string, unknown>): EnvVars {
  const env = plainToInstance(EnvVars, config, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map(
        (e) =>
          `${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
      )
      .join('; ');
    throw new Error(`Invalid environment variables: ${details}`);
  }
  return env;
}
