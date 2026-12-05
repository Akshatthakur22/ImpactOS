import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

config({ path: resolve(process.cwd(), "../../.env") });

/** Treat `KEY=` (as copied from .env.example) the same as leaving the key out. */
function optional<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
}

const EnvironmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(5).max(60).default(15),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().email().optional(),
  PUBLIC_ADMISSIONS_ACADEMY_ID: z.string().uuid().optional(),
  PUBLIC_ADMISSIONS_WEB_ORIGIN: z.string().url().optional(),
  // Web push (VAPID). Generate a pair with `pnpm --filter @sportdesk/backend push:vapid-keys`.
  // Leave all three unset to turn browser notifications off.
  WEB_PUSH_VAPID_PUBLIC_KEY: optional(z.string().regex(/^[A-Za-z0-9_-]{80,100}$/)),
  WEB_PUSH_VAPID_PRIVATE_KEY: optional(z.string().regex(/^[A-Za-z0-9_-]{40,50}$/)),
  WEB_PUSH_SUBJECT: optional(
    z
      .string()
      .refine((value) => /^mailto:[^\s@]+@[^\s@]+$/.test(value) || value.startsWith("https://"), {
        message: "Use a mailto: address or an https:// URL.",
      }),
  ),
  /** Minutes between coach class-reminder sweeps; 0 disables them. */
  COACH_REMINDER_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(60).default(5),
}).superRefine((value, context) => {
  const set = [
    value.WEB_PUSH_VAPID_PUBLIC_KEY,
    value.WEB_PUSH_VAPID_PRIVATE_KEY,
    value.WEB_PUSH_SUBJECT,
  ].filter(Boolean).length;
  if (set !== 0 && set !== 3) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["WEB_PUSH_VAPID_PUBLIC_KEY"],
      message: "Set WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY, and WEB_PUSH_SUBJECT together.",
    });
  }
});

export type AppEnv = z.infer<typeof EnvironmentSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvironmentSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}
