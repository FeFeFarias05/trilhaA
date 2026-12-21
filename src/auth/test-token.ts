import { createHmac } from 'node:crypto';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from './token-constants';

const base64url = (amount: object | Buffer): string =>
  Buffer.from(amount instanceof Buffer ? amount : JSON.stringify(amount)).toString('base64url');

export function signToken(
  payload: Record<string, unknown>,
  secret: string,
  alg: 'HS256' | 'HS512' | 'none' = 'HS256',
): string {
  const body = `${base64url({ alg, typ: 'JWT' })}.${base64url({ iss: TOKEN_ISSUER, aud: TOKEN_AUDIENCE, iat: Math.floor(Date.now() / 1000), ...payload })}`;
  if (alg === 'none') {
    return `${body}.`;
  }
  const hash = alg === 'HS256' ? 'sha256' : 'sha512';
  return `${body}.${base64url(createHmac(hash, secret).update(body).digest())}`;
}
