import { randomBytes } from "node:crypto";
import { createApp } from "./app.js";
import { loadEnv, smtpSettings } from "./config/env.js";
import { createAuthRepository } from "./db/auth.repository.js";
import { createAcademyRepository } from "./db/academy.repository.js";
import { createOperationsRepository } from "./db/operations.repository.js";
import { createParentRepository } from "./db/parent.repository.js";
import { createDashboardRepository } from "./db/dashboard.repository.js";
import { createFinanceRepository } from "./db/finance.repository.js";
import { createAnnouncementsRepository } from "./db/announcements.repository.js";
import { createAdmissionsRepository } from "./db/admissions.repository.js";
import { createUsersRepository } from "./db/users.repository.js";
import { createPasswordResetRepository } from "./db/password-reset.repository.js";
import { createPushRepository } from "./db/push.repository.js";
import { createProgressRepository } from "./db/progress.repository.js";
import { createDatabase } from "./db/client.js";
import { sql } from "drizzle-orm";
import { passwordHasher } from "./modules/auth/password.js";
import { createAuthService } from "./modules/auth/auth.service.js";
import { createPasswordResetService } from "./modules/auth/password-reset.service.js";
import { createAcademyService } from "./modules/academy/academy.service.js";
import { createOperationsService } from "./modules/operations/operations.service.js";
import {
  createParentsService,
  type GuardianInviteEmail,
} from "./modules/parents/parents.service.js";
import { createSmtpMailer } from "./modules/email/smtp-mailer.js";
import {
  accountWelcomeEmail,
  guardianInviteEmail,
  passwordResetEmail,
  type AccountWelcomeEmail,
} from "./modules/email/templates.js";
import { createDashboardService } from "./modules/dashboard/dashboard.service.js";
import { createFinanceService } from "./modules/finance/finance.service.js";
import { createAnnouncementsService } from "./modules/announcements/announcements.service.js";
import { createAdmissionsService } from "./modules/admissions/admissions.service.js";
import { createUsersService } from "./modules/users/users.service.js";
import { createPushService } from "./modules/push/push.service.js";
import { createWebPushSender } from "./modules/push/web-push-sender.js";
import { createProgressService } from "./modules/progress/progress.service.js";

const env = loadEnv();
const database = createDatabase(env.DATABASE_URL);
const repository = createAuthRepository(database.db);
const academyRepository = createAcademyRepository(database.db);
const operationsRepository = createOperationsRepository(database.db);
const parentRepository = createParentRepository(database.db);
const dashboardRepository = createDashboardRepository(database.db);
const financeRepository = createFinanceRepository(database.db);
const announcementsRepository = createAnnouncementsRepository(database.db);
const admissionsRepository = createAdmissionsRepository(database.db);
const usersRepository = createUsersRepository(database.db);
const pushRepository = createPushRepository(database.db);
const progressRepository = createProgressRepository(database.db);
const dummyPasswordHash = await passwordHasher.hash(randomBytes(32).toString("base64url"));
const auth = createAuthService({
  repository,
  passwordVerifier: passwordHasher,
  dummyPasswordHash,
  accessSecret: env.JWT_ACCESS_SECRET,
  accessTokenTtlMinutes: env.ACCESS_TOKEN_TTL_MINUTES,
  sessionTtlDays: env.SESSION_TTL_DAYS,
});
const academy = createAcademyService(academyRepository);

const dashboard = createDashboardService(dashboardRepository);
const finance = createFinanceService(financeRepository);
const announcements = createAnnouncementsService(announcementsRepository);
const admissions = createAdmissionsService(admissionsRepository);
const smtp = smtpSettings(env);
const mailer = smtp ? createSmtpMailer(smtp) : null;
const sendWelcomeEmail = mailer
  ? (input: AccountWelcomeEmail) =>
      mailer.send(accountWelcomeEmail({ ...input, signInUrl: `${env.WEB_ORIGIN}/login` }))
  : undefined;
const operations = createOperationsService(
  operationsRepository,
  sendWelcomeEmail ? { sendWelcomeEmail } : {},
);
const parents = createParentsService(parentRepository, {
  webOrigin: env.WEB_ORIGIN,
  ...(mailer
    ? { sendInviteEmail: (invite: GuardianInviteEmail) => mailer.send(guardianInviteEmail(invite)) }
    : {}),
});
const userManagement = createUsersService(
  usersRepository,
  passwordHasher,
  sendWelcomeEmail ? { sendWelcomeEmail } : {},
);
const passwordReset = createPasswordResetService(
  createPasswordResetRepository(database.db),
  passwordHasher,
  {
    webOrigin: env.WEB_ORIGIN,
    ...(mailer
      ? {
          sendPasswordResetEmail: (input: { email: string; resetUrl: string }) =>
            mailer.send(passwordResetEmail(input)),
        }
      : {}),
  },
);
const push = createPushService(
  pushRepository,
  env.WEB_PUSH_VAPID_PUBLIC_KEY && env.WEB_PUSH_VAPID_PRIVATE_KEY && env.WEB_PUSH_SUBJECT
    ? createWebPushSender({
        publicKey: env.WEB_PUSH_VAPID_PUBLIC_KEY,
        privateKey: env.WEB_PUSH_VAPID_PRIVATE_KEY,
        subject: env.WEB_PUSH_SUBJECT,
      })
    : null,
);
const progress = createProgressService(progressRepository);

try {
  await database.db.execute(sql`select 1`);
} catch {
  await database.close();
  throw new Error("Could not connect to the configured PostgreSQL database.");
}

const app = createApp({
  auth,
  passwordReset,
  academy,
  operations,
  parents,
  dashboard,
  finance,
  announcements,
  admissions,
  users: userManagement,
  push,
  progress,
  webOrigin: env.WEB_ORIGIN,
  secureCookies: env.NODE_ENV === "production",
  sessionTtlDays: env.SESSION_TTL_DAYS,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  ...(env.PUBLIC_ADMISSIONS_ACADEMY_ID
    ? { publicAdmissionsAcademyId: env.PUBLIC_ADMISSIONS_ACADEMY_ID }
    : {}),
  ...(env.PUBLIC_ADMISSIONS_WEB_ORIGIN
    ? { publicAdmissionsWebOrigin: env.PUBLIC_ADMISSIONS_WEB_ORIGIN }
    : {}),
  dbCheck: async () => {
    await database.db.execute(sql`select 1`);
  },
});

const server = app.listen(env.PORT, () => {
  console.log(`Sport Desk API listening on port ${env.PORT}.`);
  // One line that answers "is email / push turned on?" from `docker compose logs api`.
  console.log(
    JSON.stringify({
      event: "features",
      email: smtp ? `on (${smtp.host}:${smtp.port})` : "off (set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, EMAIL_FROM)",
      webPush: push.config().enabled ? "on" : "off (set the three WEB_PUSH_* values)",
      coachReminders: push.config().enabled && env.COACH_REMINDER_INTERVAL_MINUTES > 0 ? "on" : "off",
    }),
  );
  // Sign in to the mail server once at startup so a wrong password shows up in the logs now,
  // not the first time a parent asks for a password reset.
  void mailer?.check().then((problem) => {
    if (problem) console.warn(JSON.stringify({ event: "email_check_failed", hint: problem }));
    else console.log(JSON.stringify({ event: "email_check_passed" }));
  });
});

let reminderSweep: Promise<unknown> | null = null;
const reminderTimer =
  push.config().enabled && env.COACH_REMINDER_INTERVAL_MINUTES > 0
    ? setInterval(() => {
        if (reminderSweep) return;
        reminderSweep = push
          .sendCoachReminders()
          .then((result) => {
            if (result.sessions > 0) {
              console.log(JSON.stringify({ event: "coach_reminders_sent", ...result }));
            }
          })
          .catch((error: unknown) => {
            console.warn(
              "Coach reminder sweep failed.",
              error instanceof Error ? error.name : "unknown error",
            );
          })
          .finally(() => {
            reminderSweep = null;
          });
      }, env.COACH_REMINDER_INTERVAL_MINUTES * 60_000)
    : null;
reminderTimer?.unref();

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down.`);
  if (reminderTimer) clearInterval(reminderTimer);
  await reminderSweep;
  server.close(async () => {
    await database.close();
    process.exit(0);
  });
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
