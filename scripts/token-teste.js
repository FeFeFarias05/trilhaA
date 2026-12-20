const { createHmac } = require('node:crypto');

const [papel, regional] = process.argv.slice(2);
const segredo = process.env.JWT_SECRET;
if (!segredo || !['AUDITOR', 'GESTOR'].includes(papel) || (papel === 'AUDITOR' && !regional)) {
  console.error('uso: JWT_SECRET definido; npm run token:teste -- AUDITOR <regional> | GESTOR');
  process.exit(1);
}
const b64 = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');
const payload = {
  sub: `teste-${papel.toLowerCase()}`,
  papel,
  ...(papel === 'AUDITOR' && { regional }),
  iss: 'trilha-bff',
  aud: 'trilha-a-api',
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 7200,
};
const corpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}`;
console.log(`${corpo}.${createHmac('sha256', segredo).update(corpo).digest('base64url')}`);
