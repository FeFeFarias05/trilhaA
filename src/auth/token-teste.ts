import { createHmac } from 'node:crypto';

const base64url = (valor: object | Buffer): string =>
  Buffer.from(valor instanceof Buffer ? valor : JSON.stringify(valor)).toString('base64url');

export function assinarToken(
  payload: Record<string, unknown>,
  segredo: string,
  alg: 'HS256' | 'HS512' | 'none' = 'HS256',
): string {
  const corpo = `${base64url({ alg, typ: 'JWT' })}.${base64url(payload)}`;
  if (alg === 'none') {
    return `${corpo}.`;
  }
  const hash = alg === 'HS256' ? 'sha256' : 'sha512';
  return `${corpo}.${base64url(createHmac(hash, segredo).update(corpo).digest())}`;
}
