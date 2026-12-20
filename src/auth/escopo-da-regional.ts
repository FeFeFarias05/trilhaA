import { UsuarioAutenticado } from './usuario-autenticado';

export function escopoDaRegional(usuario: UsuarioAutenticado, filtro?: string): string | undefined {
  if (usuario.papel === 'AUDITOR') {
    if (!usuario.regional) {
      throw new Error('auditor sem regional');
    }
    return usuario.regional;
  }
  return filtro;
}
