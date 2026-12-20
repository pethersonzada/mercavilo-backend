import Joi from 'joi';

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  HOST: Joi.string().valid('127.0.0.1', '0.0.0.0').default('127.0.0.1'),
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql', 'postgres'] })
    .required(),
  POSTGRES_USER: Joi.string().min(1).required(),
  POSTGRES_PASSWORD: Joi.string().min(1).required(),
  POSTGRES_DB: Joi.string().min(1).required(),
  POSTGRES_PORT: Joi.number().integer().min(1).max(65535).required(),
}).unknown(true);

export function validateEnvironment(config: Record<string, unknown>): Record<string, unknown> {
  const { error, value } = envSchema.validate(config, { abortEarly: false });
  if (error) {
    // Nunca expor os valores recebidos, especialmente a URL ou a senha.
    const fields = error.details.map((detail) => detail.path.join('.')).join(', ');
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${fields}`);
  }

  const result = value as Record<string, unknown>;
  try {
    const url = new URL(String(result.DATABASE_URL));
    const sameUser = decodeURIComponent(url.username) === result.POSTGRES_USER;
    const samePassword = decodeURIComponent(url.password) === result.POSTGRES_PASSWORD;
    const samePort = Number(url.port || 5432) === Number(result.POSTGRES_PORT);
    const sameDatabase = decodeURIComponent(url.pathname.slice(1)) === result.POSTGRES_DB;
    if (!sameUser || !samePassword || !samePort || !sameDatabase) {
      throw new Error('incoerente');
    }
  } catch {
    throw new Error('DATABASE_URL incompatível com as variáveis POSTGRES_* (valores ocultos)');
  }
  return result;
}
