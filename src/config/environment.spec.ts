import { validateEnvironment } from './environment';

const valid = {
  NODE_ENV: 'test',
  PORT: 3000,
  POSTGRES_USER: 'mercavilo',
  POSTGRES_PASSWORD: 'segredo_do_teste',
  POSTGRES_DB: 'mercavilo',
  POSTGRES_PORT: 5432,
  DATABASE_URL: 'postgresql://mercavilo:segredo_do_teste@127.0.0.1:5432/mercavilo',
};

describe('validação de ambiente', () => {
  it('aceita variáveis locais coerentes', () => {
    expect(validateEnvironment(valid).PORT).toBe(3000);
  });

  it('rejeita valores incoerentes sem exibir senhas', () => {
    expect(() => validateEnvironment({ ...valid, POSTGRES_PASSWORD: 'outra_senha' })).toThrow(
      'DATABASE_URL incompatível',
    );
    try {
      validateEnvironment({ ...valid, POSTGRES_PASSWORD: 'outra_senha' });
    } catch (error) {
      expect(String(error)).not.toContain('outra_senha');
      expect(String(error)).not.toContain('segredo_do_teste');
    }
  });

  it('rejeita campos obrigatórios ausentes', () => {
    const semUrl: Record<string, unknown> = { ...valid };
    delete semUrl.DATABASE_URL;
    expect(() => validateEnvironment(semUrl)).toThrow('Variáveis de ambiente');
  });
});
