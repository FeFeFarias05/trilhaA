import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AUDIENCIA_TOKEN, DURACAO_MAXIMA_TOKEN, EMISSOR_TOKEN } from './constantes-token';
import { CHAVE_PUBLICO } from './decorators';
import { RequisicaoAutenticada, UsuarioAutenticado } from './usuario-autenticado';

const naoAutorizado = (): UnauthorizedException => new UnauthorizedException('token inválido');

const texto = (valor: unknown): string | null =>
  typeof valor === 'string' && valor.length > 0 ? valor : null;

export function extrairUsuario(payload: Record<string, unknown>): UsuarioAutenticado {
  const sub = texto(payload.sub);
  if (!sub || typeof payload.exp !== 'number' || typeof payload.iat !== 'number') {
    throw naoAutorizado();
  }
  if (payload.papel === 'GESTOR') {
    return { sub, papel: 'GESTOR', regional: null };
  }
  const regional = texto(payload.regional);
  if (payload.papel === 'AUDITOR' && regional) {
    return { sub, papel: 'AUDITOR', regional };
  }
  throw naoAutorizado();
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const publico = this.reflector.getAllAndOverride<boolean | undefined>(CHAVE_PUBLICO, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (publico) {
      return true;
    }
    const requisicao = contexto.switchToHttp().getRequest<RequisicaoAutenticada>();
    const [esquema, token] = String(requisicao.headers.authorization ?? '').split(' ');
    if (esquema !== 'Bearer' || !token) {
      throw naoAutorizado();
    }
    const payload = await this.jwt
      .verifyAsync<Record<string, unknown>>(token, {
        algorithms: ['HS256'],
        issuer: EMISSOR_TOKEN,
        audience: AUDIENCIA_TOKEN,
        maxAge: DURACAO_MAXIMA_TOKEN,
      })
      .catch(() => {
        throw naoAutorizado();
      });
    requisicao.usuario = extrairUsuario(payload);
    return true;
  }
}
