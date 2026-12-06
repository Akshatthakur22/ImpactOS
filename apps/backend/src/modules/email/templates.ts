import type { GuardianInviteEmail } from "../parents/parents.service.js";
import { escapeHtml, type EmailMessage } from "./smtp-mailer.js";

function layout(heading: string, paragraphs: string[], action: { label: string; url: string }, footer: string) {
  const safeUrl = escapeHtml(action.url);
  return `<!doctype html>
<html><body style="margin:0;background:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:28px">
<tr><td>
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px">${escapeHtml(heading)}</h1>
${paragraphs.map((text) => `<p style="margin:0 0 14px;font-size:15px;line-height:22px;color:#4B5563">${escapeHtml(text)}</p>`).join("\n")}
<p style="margin:22px 0"><a href="${safeUrl}" style="display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:10px">${escapeHtml(action.label)}</a></p>
<p style="margin:0 0 6px;font-size:13px;line-height:20px;color:#6B7280">If the button doesn’t work, copy this link into your browser:</p>
<p style="margin:0 0 18px;font-size:13px;line-height:20px;word-break:break-all"><a href="${safeUrl}" style="color:#2563EB">${safeUrl}</a></p>
<p style="margin:0;font-size:13px;line-height:20px;color:#6B7280">${escapeHtml(footer)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

export function guardianInviteEmail(invite: GuardianInviteEmail): EmailMessage {
  const academy = invite.academyName?.trim() || "Your academy";
  const subject = `${academy} invited you to the parent app`;
  const intro = `Hi ${invite.guardianName.trim() || "there"},`;
  const body = `${academy} invited you to follow your child’s classes, attendance, progress, and notices in the parent app.`;
  const expiry = `This invite is for ${invite.email} and works once. It expires on ${formatDate(invite.expiresAt)}.`;
  const footer = "If you weren’t expecting this, you can ignore this email.";
  return {
    to: invite.email,
    subject,
    html: layout(subject, [intro, body, expiry], { label: "Accept invite", url: invite.inviteUrl }, footer),
    text: [intro, "", body, "", `Accept the invite: ${invite.inviteUrl}`, "", expiry, "", footer].join("\n"),
  };
}

export type AccountWelcomeEmail = {
  email: string;
  displayName: string;
  academyName: string | null;
  role: "coach" | "staff";
};

export function accountWelcomeEmail(input: AccountWelcomeEmail & { signInUrl: string }): EmailMessage {
  const academy = input.academyName?.trim() || "Your academy";
  const subject = `Your ${academy} ${input.role === "coach" ? "coach" : "staff"} account is ready`;
  const intro = `Hi ${input.displayName.trim() || "there"},`;
  const body =
    input.role === "coach"
      ? `${academy} created a coach account for you. Sign in to see your classes, take attendance, and share progress.`
      : `${academy} created a staff account for you. Sign in to start working in the academy workspace.`;
  const how = `Sign in with ${input.email} and the password your administrator gave you. You can choose a new one with “Forgot password” on the sign-in page.`;
  const footer = "If you weren’t expecting this, let your academy know.";
  return {
    to: input.email,
    subject,
    html: layout(subject, [intro, body, how], { label: "Sign in", url: input.signInUrl }, footer),
    text: [intro, "", body, "", how, "", `Sign in: ${input.signInUrl}`, "", footer].join("\n"),
  };
}

export function passwordResetEmail(input: { email: string; resetUrl: string }): EmailMessage {
  const subject = "Reset your password";
  const body = "Use the button below to choose a new password. The link expires in 30 minutes and works once.";
  const footer = "If you didn’t ask to reset your password, ignore this email. Your password won’t change.";
  return {
    to: input.email,
    subject,
    html: layout(subject, [body], { label: "Reset password", url: input.resetUrl }, footer),
    text: [body, "", input.resetUrl, "", footer].join("\n"),
  };
}

export function testEmail(to: string): EmailMessage {
  const subject = "Test email";
  const body = "Email is set up. Password resets and parent invites will be sent from this address.";
  return {
    to,
    subject,
    html: `<p style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px">${escapeHtml(body)}</p>`,
    text: body,
  };
}
