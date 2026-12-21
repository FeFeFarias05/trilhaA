export type Role = 'AUDITOR' | 'MANAGER';

export interface AuthenticatedUser {
  sub: string;
  role: Role;
  region: string | null;
}

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}
