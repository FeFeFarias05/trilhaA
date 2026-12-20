import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('aplica PORT 3001 por padrão', () => {
    expect(validateEnv({ ...base, GEMINI_MODE: 'mock' }).PORT).toBe(3001);
  });

  it('aceita GEMINI_MODE mock sem chave', () => {
    expect(validateEnv({ ...base, GEMINI_MODE: 'mock' }).GEMINI_MODE).toBe(
      'mock',
    );
  });

  it('rejeita GEMINI_MODE inválido', () => {
    expect(() => validateEnv({ ...base, GEMINI_MODE: 'x' })).toThrow(
      /GEMINI_MODE/,
    );
  });

  it('rejeita GEMINI_MODE real sem GEMINI_API_KEY', () => {
    expect(() => validateEnv({ ...base, GEMINI_MODE: 'real' })).toThrow(
      /GEMINI_API_KEY/,
    );
  });

  it('aceita GEMINI_MODE real com GEMINI_API_KEY', () => {
    expect(
      validateEnv({ ...base, GEMINI_MODE: 'real', GEMINI_API_KEY: 'k' })
        .GEMINI_API_KEY,
    ).toBe('k');
  });

  it('rejeita DATABASE_URL ausente', () => {
    expect(() => validateEnv({ GEMINI_MODE: 'mock' })).toThrow(/DATABASE_URL/);
  });

  it('rejeita JWT_SECRET ausente', () => {
    const { JWT_SECRET: _omitido, ...semSegredo } = base;
    expect(() => validateEnv({ ...semSegredo, GEMINI_MODE: 'mock' })).toThrow(/JWT_SECRET/);
  });

  it('rejeita JWT_SECRET curto sem expor o valor', () => {
    const curto = 'segredo-curto-123';
    const erro = (): unknown => validateEnv({ ...base, JWT_SECRET: curto, GEMINI_MODE: 'mock' });
    expect(erro).toThrow(/JWT_SECRET/);
    expect(erro).not.toThrow(curto);
  });
});
