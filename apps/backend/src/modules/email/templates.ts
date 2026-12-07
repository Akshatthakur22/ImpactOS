import type { GuardianInviteEmail } from "../parents/parents.service.js";
import { escapeHtml, type EmailMessage } from "./smtp-mailer.js";

// Brand kit: Ink header, Track Red mark; the button uses the app's accent (#C13A26) for AA contrast on white text.
function layout(
  heading: string,
  paragraphs: string[],
  action: { label: string; url: string },
  footer: string,
  academy?: string | null,
) {
  const safeUrl = escapeHtml(action.url);
  // Emails can't use the SVG logo; the app icon is served by the same site the button links to.
  const site = URL.canParse(action.url) ? new URL(action.url).origin : null;
  const icon = site
    ? `<img src="${escapeHtml(`${site}/icons/icon-192.png`)}" width="32" height="32" alt="" style="display:block;border:0;border-radius:8px">`
    : "";
  const sentBy = academy ? `Sent by Sport Desk for ${academy}.` : "Sent by Sport Desk.";
  return `<!doctype html>
<html><head><meta name="color-scheme" content="light only"></head>
<body style="margin:0;background:#F4F6F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#101820">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;overflow:hidden">
<tr><td style="background:#101820;padding:16px 28px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
${icon ? `<td style="padding-right:10px">${icon}</td>` : ""}<td style="font-size:18px;line-height:24px;font-weight:700;letter-spacing:-0.01em;color:#FFFFFF">Sport Desk</td>
</tr></table>
</td></tr>
<tr><td style="height:4px;background:#E04E39;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:28px;color:#101820">${escapeHtml(heading)}</h1>
${paragraphs.map((text) => `<p style="margin:0 0 14px;font-size:15px;line-height:22px;color:#374151">${escapeHtml(text)}</p>`).join("\n")}
<p style="margin:22px 0"><a href="${safeUrl}" style="display:inline-block;background:#C13A26;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">${escapeHtml(action.label)}</a></p>
<p style="margin:0 0 6px;font-size:13px;line-height:20px;color:#6B7280">If the button doesn’t work, copy this link into your browser:</p>
<p style="margin:0 0 18px;font-size:13px;line-height:20px;word-break:break-all"><a href="${safeUrl}" style="color:#C13A26">${safeUrl}</a></p>
<p style="margin:0;font-size:13px;line-height:20px;color:#6B7280">${escapeHtml(footer)}</p>
</td></tr>
<tr><td style="border-top:1px solid #E5E7EB;padding:14px 28px;font-size:12px;line-height:18px;color:#6B7280">${escapeHtml(sentBy)}</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(value);
}

const SIGNATURE = "Sport Desk";

/** The install page on the same site as the email's link, e.g. https://site/install. */
function installTip(url: string, why: string) {
  const site = URL.canParse(url) ? new URL(url).origin : null;
  return `Tip: add Sport Desk to your phone’s home screen and allow notifications ${why}.${site ? ` Steps: ${site}/install` : ""}`;
}

export function guardianInviteEmail(invite: GuardianInviteEmail): EmailMessage {
  const academy = invite.academyName?.trim() || "Your academy";
  const subject = `${academy} invited you to Sport Desk`;
  const intro = `Hi ${invite.guardianName.trim() || "there"},`;
  const body = `${academy} uses Sport Desk to keep parents up to date. Accept the invite to see your child’s classes, attendance, progress and academy notices in one place.`;
  const expiry = `This invite is for ${invite.email} and works once. It expires on ${formatDate(invite.expiresAt)}.`;
  const tip = installTip(invite.inviteUrl, "so you never miss a notice");
  const footer = "If you weren’t expecting this, you can ignore this email.";
  return {
    to: invite.email,
    subject,
    html: layout(subject, [intro, body, expiry, tip], { label: "Accept invite", url: invite.inviteUrl }, footer, academy),
    text: [intro, "", body, "", `Accept the invite: ${invite.inviteUrl}`, "", expiry, "", tip, "", footer, "", SIGNATURE].join("\n"),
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
  const subject = `Welcome to ${academy} on Sport Desk`;
  const intro = `Hi ${input.displayName.trim() || "there"},`;
  const body =
    input.role === "coach"
      ? `${academy} added you as a coach on Sport Desk. Sign in to see your classes for the day, check in at your facility, take attendance and share progress with parents.`
      : `${academy} added you to its Sport Desk workspace. Sign in to start working with the academy team.`;
  const how = `Sign in with ${input.email} and the temporary password your academy gave you. To choose your own, tap “Forgot password” on the sign-in page.`;
  const tip = installTip(input.signInUrl, "to get class updates");
  const footer = "If you weren’t expecting this, let your academy know.";
  return {
    to: input.email,
    subject,
    html: layout(subject, [intro, body, how, tip], { label: "Sign in to Sport Desk", url: input.signInUrl }, footer, academy),
    text: [intro, "", body, "", how, "", `Sign in: ${input.signInUrl}`, "", tip, "", footer, "", SIGNATURE].join("\n"),
  };
}

export function passwordResetEmail(input: { email: string; resetUrl: string }): EmailMessage {
  const subject = "Reset your Sport Desk password";
  const body = `We got a request to reset the password for ${input.email}. Use the button below to choose a new one. The link works once and expires in 30 minutes.`;
  const footer = "If you didn’t ask for this, ignore this email. Your password won’t change.";
  return {
    to: input.email,
    subject,
    html: layout(subject, [body], { label: "Reset password", url: input.resetUrl }, footer),
    text: [body, "", input.resetUrl, "", footer, "", SIGNATURE].join("\n"),
  };
}

export function testEmail(to: string, signInUrl: string): EmailMessage {
  const subject = "Sport Desk email is working";
  const body = "Email is set up. Welcome emails, parent invites and password resets will be sent from this address.";
  return {
    to,
    subject,
    html: layout(subject, [body], { label: "Open Sport Desk", url: signInUrl }, "You can delete this email."),
    text: [body, "", signInUrl, "", SIGNATURE].join("\n"),
  };
}
