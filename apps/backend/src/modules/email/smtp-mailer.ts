import nodemailer from "nodemailer";

/**
 * Transactional email sent through the academy's own mail server over SMTP (for example
 * Google Workspace, Microsoft 365, Zoho Mail, or a hosting provider's mailbox), from the academy's
 * official address. Every email the app sends goes through `Mailer.send`.
 */

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type Mailer = {
  send(message: EmailMessage): Promise<void>;
  /** Connect and sign in without sending anything. Resolves with a problem description, or null. */
  check(): Promise<string | null>;
};

export type SmtpConfig = {
  host: string;
  port: number;
  /** true: TLS from the first byte (port 465). false: STARTTLS upgrade, which is required. */
  secure: boolean;
  user: string;
  password: string;
  /** `no-reply@yourdomain` or `Academy Name <no-reply@yourdomain>`. */
  from: string;
};

export class EmailDeliveryError extends Error {
  constructor(
    /** Nodemailer's error code, such as EAUTH, ECONNECTION, ETIMEDOUT, or EENVELOPE. */
    readonly code: string,
    /** The SMTP reply code, such as 535 (bad login) or 550 (sender or recipient refused). */
    readonly responseCode: number | null,
    readonly reason: string,
  ) {
    super(`Email delivery failed (${code}${responseCode ? ` ${responseCode}` : ""}: ${reason}).`);
    this.name = "EmailDeliveryError";
  }
}

/** Mail server replies can quote addresses; keep them out of the logs. */
function redact(text: string) {
  return text.replace(/[^\s@()<>[\]"']+@[^\s@()<>[\]"']+/g, "[address]").slice(0, 300);
}

function toDeliveryError(error: unknown) {
  if (typeof error !== "object" || error === null) {
    return new EmailDeliveryError("EUNKNOWN", null, "unknown error");
  }
  const details = error as { code?: unknown; responseCode?: unknown; response?: unknown; message?: unknown };
  return new EmailDeliveryError(
    typeof details.code === "string" ? details.code : "EUNKNOWN",
    typeof details.responseCode === "number" ? details.responseCode : null,
    redact(
      typeof details.response === "string"
        ? details.response
        : typeof details.message === "string"
          ? details.message
          : "unknown error",
    ),
  );
}

/** Plain-language hint for the most common setup mistakes, for the logs and the test script. */
export function describeEmailFailure(error: unknown) {
  const failure = error instanceof EmailDeliveryError ? error : toDeliveryError(error);
  if (failure.code === "EAUTH" || failure.responseCode === 535) {
    return "The mail server rejected SMTP_USER or SMTP_PASSWORD. Many providers (Gmail, Google Workspace, Microsoft 365, Zoho) need an app password instead of the normal sign-in password.";
  }
  if (failure.code === "ETLS" || /wrong version number|ssl routines/i.test(failure.reason)) {
    return "Encryption didn't start. Use port 587 with SMTP_SECURE blank (STARTTLS), or port 465 with SMTP_SECURE=true, as your mail provider documents. Email is never sent unencrypted.";
  }
  if (["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS"].includes(failure.code)) {
    return "Could not reach the mail server. Check SMTP_HOST and SMTP_PORT, and that the server's firewall and cloud provider allow outgoing connections on that port (587 or 465; many clouds block port 25).";
  }
  if (failure.code === "EENVELOPE" || failure.responseCode === 550 || failure.responseCode === 553) {
    return "The mail server refused the sender or recipient. EMAIL_FROM usually has to be the SMTP_USER mailbox or an alias it is allowed to send as.";
  }
  return failure.message;
}

/** Log a delivery failure without the recipient or content. */
export function logEmailFailure(event: string, error: unknown) {
  const failure = error instanceof EmailDeliveryError ? error : toDeliveryError(error);
  console.error(
    JSON.stringify({
      event,
      code: failure.code,
      responseCode: failure.responseCode,
      reason: failure.reason,
      hint: describeEmailFailure(failure),
    }),
  );
}

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function createSmtpMailer(config: SmtpConfig): Mailer {
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    // On 587, refuse to send the password or any email over an unencrypted connection.
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return {
    async send(message) {
      try {
        await transport.sendMail({
          from: config.from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
        });
      } catch (error) {
        throw toDeliveryError(error);
      }
    },
    async check() {
      try {
        await transport.verify();
        return null;
      } catch (error) {
        return describeEmailFailure(error);
      }
    },
  };
}
