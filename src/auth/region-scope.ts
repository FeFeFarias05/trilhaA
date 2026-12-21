import { AuthenticatedUser } from './authenticated-user';

export function regionScope(user: AuthenticatedUser, filter?: string): string | undefined {
  if (user.role === 'AUDITOR') {
    if (!user.region) {
      throw new Error('auditor sem regional');
    }
    return user.region;
  }
  return filter;
}
