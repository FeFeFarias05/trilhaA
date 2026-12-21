import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from './decorators';
import { AuthenticatedRequest, AuthenticatedUser } from './authenticated-user';

const CLOCK_TOLERANCE_SECONDS = 60;

const unauthorized = (): UnauthorizedException => new UnauthorizedException('token inválido');

const text = (amount: unknown): string | null => (typeof amount === 'string' && amount.length > 0 ? amount : null);

export function extractUser(payload: Record<string, unknown>): AuthenticatedUser {
  const sub = text(payload.sub);
  if (
    !sub ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number' ||
    payload.iat > Math.floor(Date.now() / 1000) + CLOCK_TOLERANCE_SECONDS
  ) {
    throw unauthorized();
  }
  if (payload.role === 'MANAGER') {
    return { sub, role: 'MANAGER', region: null };
  }
  const region = text(payload.region);
  if (payload.role === 'AUDITOR' && region) {
    return { sub, role: 'AUDITOR', region };
  }
  throw unauthorized();
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const httpRequest = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const [scheme, token] = String(httpRequest.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw unauthorized();
    }
    const payload = await this.jwt.verifyAsync<Record<string, unknown>>(token).catch(() => {
      throw unauthorized();
    });
    httpRequest.user = extractUser(payload);
    return true;
  }
}
