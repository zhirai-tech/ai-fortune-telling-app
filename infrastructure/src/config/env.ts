import { z } from 'zod';

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const optionalMysqlUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .refine((value) => value.startsWith('mysql://'), {
      message: 'DATABASE_URL must start with mysql://',
    })
    .optional(),
);

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3100),
  APP_NAME: z.string().min(1).default('yijing-agent'),
  DATABASE_URL: optionalMysqlUrl,
  AI_PROVIDER: optionalNonEmptyString,
  AI_BASE_URL: optionalNonEmptyString,
  AI_MODEL: optionalNonEmptyString,
  AI_MODEL_3B: optionalNonEmptyString,
  AI_MODEL_7B: optionalNonEmptyString,
  AI_API_KEY: optionalNonEmptyString,
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(120000),
  LEGACY_IMPORT_PATH: optionalNonEmptyString,
});

export type AppEnv = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvValidationError';
  }
}

export function loadEnv(input: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new EnvValidationError(`Invalid environment: ${details}`);
  }
  return parsed.data;
}
