const { createHmac } = require('node:crypto');

const [role, region] = process.argv.slice(2);
const secret = process.env.JWT_SECRET;
if (!secret || !['AUDITOR', 'MANAGER'].includes(role) || (role === 'AUDITOR' && !region)) {
  console.error('usage: JWT_SECRET set; npm run token:test -- AUDITOR <region> | MANAGER');
  process.exit(1);
}
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const payload = {
  sub: `test-${role.toLowerCase()}`,
  role,
  ...(role === 'AUDITOR' && { region }),
  iss: 'trilha-bff',
  aud: 'trilha-a-api',
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 7200,
};
const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}`;
console.log(`${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`);
