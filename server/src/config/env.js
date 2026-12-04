import { z } from 'zod';

const positiveInt = (defaultValue) =>
  z.coerce.number().int().min(1).default(defaultValue);

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional()
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
    MONGODB_URI: optionalNonEmptyString,
    JWT_SECRET: optionalNonEmptyString,
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    CLOUDINARY_CLOUD_NAME: optionalNonEmptyString,
    CLOUDINARY_API_KEY: optionalNonEmptyString,
    CLOUDINARY_API_SECRET: optionalNonEmptyString,
    MIN_CONFIRM_VOTES: positiveInt(5),
    MIN_SUPPORT_VOTES: positiveInt(10),
    MIN_RESOLUTION_CONFIRM_VOTES: positiveInt(3),
    MIN_UNRESOLVED_FLAGS: positiveInt(2),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.MONGODB_URI) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MONGODB_URI'],
          message: 'MONGODB_URI is required in production',
        });
      }
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters in production',
        });
      }
    }
  });

export function parseEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return Object.freeze({
    ...result.data,
    thresholds: Object.freeze({
      minConfirmVotes: result.data.MIN_CONFIRM_VOTES,
      minSupportVotes: result.data.MIN_SUPPORT_VOTES,
      minResolutionConfirmVotes: result.data.MIN_RESOLUTION_CONFIRM_VOTES,
      minUnresolvedFlags: result.data.MIN_UNRESOLVED_FLAGS,
    }),
  });
}

export const env = parseEnv(process.env);

