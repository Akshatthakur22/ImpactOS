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
  // Outgoing email through the academy's own mail server. Leave SMTP_HOST blank to turn email off.
  SMTP_HOST: optional(z.string().trim().min(1)),
  /** 587 (STARTTLS, the default) or 465 (TLS). */
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(587),
  /** Defaults to true on port 465 and false (STARTTLS, still encrypted) otherwise. */
  SMTP_SECURE: optional(z.enum(["true", "false"]).transform((value) => value === "true")),
  SMTP_USER: optional(z.string().trim().min(1)),
  SMTP_PASSWORD: optional(z.string().min(1)),
  /** Sender: `no-reply@yourdomain` or `Academy Name <no-reply@yourdomain>`. Usually the SMTP_USER mailbox. */
  EMAIL_FROM: optional(
    z
      .string()
      .trim()
      .regex(/^(?:[^<>@\r\n]+<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/, {
        message: "Use an address like no-reply@yourdomain or Academy Name <no-reply@yourdomain>.",
      }),
  ),
  PUBLIC_ADMISSIONS_ACADEMY_ID: optional(z.string().uuid()),
  PUBLIC_ADMISSIONS_WEB_ORIGIN: optional(z.string().url()),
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
  const email = [value.SMTP_HOST, value.SMTP_USER, value.SMTP_PASSWORD, value.EMAIL_FROM];
  const emailSet = email.filter(Boolean).length;
  if (emailSet !== 0 && emailSet !== email.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["SMTP_HOST"],
      message: "Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and EMAIL_FROM together, or leave all four blank.",
    });
  }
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

/** SMTP settings when email is turned on, otherwise null. */
export function smtpSettings(env: AppEnv) {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.EMAIL_FROM) return null;
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    user: env.SMTP_USER,
    password: env.SMTP_PASSWORD,
    from: env.EMAIL_FROM,
  };
}
