/**
 * Checks the SMTP settings and sends one test email.
 *
 *   pnpm --filter @sportdesk/backend email:test you@yourdomain
 *   docker compose exec api node --import tsx src/scripts/email-test.ts you@yourdomain   (server)
 */
import { loadEnv, smtpSettings } from "../config/env.js";
import { createSmtpMailer, describeEmailFailure } from "../modules/email/smtp-mailer.js";
import { testEmail } from "../modules/email/templates.js";

const recipient = process.argv[2]?.trim();
if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
  console.error("Usage: email-test <recipient@domain>");
  process.exit(2);
}

const env = loadEnv();
const settings = smtpSettings(env);
if (!settings) {
  console.error("Email is off. Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and EMAIL_FROM.");
  process.exit(1);
}

const mailer = createSmtpMailer(settings);
console.log(`Signing in to ${settings.host}:${settings.port} as ${settings.user}…`);
const problem = await mailer.check();
if (problem) {
  console.error(`Sign-in failed. ${problem}`);
  process.exit(1);
}
console.log(`Signed in. Sending a test email from ${settings.from}…`);
try {
  await mailer.send(testEmail(recipient, `${env.WEB_ORIGIN}/login`));
  console.log("Sent. If it doesn't arrive within a few minutes, check the spam folder and the domain's SPF and DKIM records.");
} catch (error) {
  console.error(`Sending failed. ${describeEmailFailure(error)}`);
  process.exit(1);
}
