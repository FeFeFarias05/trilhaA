export type Papel = 'AUDITOR' | 'GESTOR';

export interface UsuarioAutenticado {
  sub: string;
  papel: Papel;
  regional: string | null;
}

export interface RequisicaoAutenticada {
  headers: Record<string, string | string[] | undefined>;
  usuario?: UsuarioAutenticado;
}
