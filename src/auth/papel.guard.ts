import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CHAVE_PAPEIS } from './decorators';
import { Papel, RequisicaoAutenticada } from './usuario-autenticado';

@Injectable()
export class PapelGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(contexto: ExecutionContext): boolean {
    const papeis = this.reflector.getAllAndOverride<Papel[] | undefined>(CHAVE_PAPEIS, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!papeis) {
      return true;
    }
    const { usuario } = contexto.switchToHttp().getRequest<RequisicaoAutenticada>();
    if (!usuario || !papeis.includes(usuario.papel)) {
      throw new ForbiddenException('papel sem permissão');
    }
    return true;
  }
}
