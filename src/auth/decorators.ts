import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Papel, RequisicaoAutenticada, UsuarioAutenticado } from './usuario-autenticado';

export const CHAVE_PUBLICO = 'publico';
export const CHAVE_PAPEIS = 'papeis';

export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

export const Papeis = (...papeis: Papel[]) => SetMetadata(CHAVE_PAPEIS, papeis);

export const Usuario = createParamDecorator(
  (_dados: unknown, contexto: ExecutionContext): UsuarioAutenticado | undefined =>
    contexto.switchToHttp().getRequest<RequisicaoAutenticada>().usuario,
);
