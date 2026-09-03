import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  DB_USER: z.string().min(1),
  DB_NAME: z.string().min(1),
  DB_PASSWORD_FILE: z.string().min(1).default('secrets/db_password'),
});

export type Env = z.infer<typeof envSchema>;

/** Keys that must appear in .env.example (keep in sync with envSchema). */
export const ENV_VAR_NAMES = [
  'NODE_ENV',
  'PORT',
  'DB_HOST',
  'DB_PORT',
  'DB_USER',
  'DB_NAME',
  'DB_PASSWORD_FILE',
] as const;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const key = issue.path.join('.') || 'unknown';
        return `${key}: ${issue.message}`;
      })
      .join('\n');

    throw new Error(`Environment validation failed:\n${details}`);
  }

  return result.data;
}
