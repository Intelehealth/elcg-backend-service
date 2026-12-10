import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3004),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  // DB is optional in test (in-memory SQLite); required in dev/prod (MySQL).
  DB_HOST:     z.string().default('localhost'),
  DB_PORT:     z.coerce.number().int().positive().default(3306),
  DB_NAME:     z.string().default('elcg_configuration'),
  DB_USER:     z.string().default('root'),
  DB_PASSWORD: z.string().default(''),

  // JWT validation only — we don't issue tokens; auth-gateway does.
  JWT_ALGORITHM: z.literal('RS256').default('RS256'),
  JWT_PUBLIC_KEY_PATH: z.string().default('keys/jwt-public.pem'),
  JWT_ISSUER: z.string().default('elcg-auth-gateway'),
  JWT_AUDIENCE: z.string().default('elcg-clients'),

  AUTH_GATEWAY_URL: z.string().default('http://host.docker.internal:3001'),

  OPENMRS_BASE_URL: z.string().default(''),
  OPENMRS_USERNAME: z.string().default(''),
  OPENMRS_PASSWORD: z.string().default(''),
  OPENMRS_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),

  CORS_ORIGIN: z.string().default('*'),

  /*
   * Served as static files, as IH serves `dist/public`: uploaded theme images under
   * `assets/images/`, published config bundles under `configs/`. Relative to the working
   * directory. Mount a volume here in Docker, or both are lost when the container is recreated.
   */
  PUBLIC_DIR: z.string().default('dist/public'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
});

export type Env = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: Env = parsed.data;
