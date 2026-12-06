import { createHash, randomBytes } from "node:crypto";
import type { PasswordResetRepository } from "../../db/password-reset.repository.js";
import { logEmailFailure } from "../email/smtp-mailer.js";
import { AuthError } from "./auth.service.js";

const RESET_LINK_MINUTES = 30;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * "Forgot password": emails a one-time link that is valid for 30 minutes. The answer is the same
 * whether or not the email belongs to an account, and the email is sent in the background so the
 * response time does not give that away either.
 */
export function createPasswordResetService(
  repository: PasswordResetRepository,
  passwordHasher: { hash(value: string): Promise<string> },
  options: {
    webOrigin: string;
    sendPasswordResetEmail?: (input: { email: string; resetUrl: string }) => Promise<void>;
  },
) {
  return {
    async requestPasswordReset(email: string) {
      const send = options.sendPasswordResetEmail;
      if (!send) {
        throw new AuthError(
          503,
          "PASSWORD_RECOVERY_UNAVAILABLE",
          "Password recovery email is not configured.",
        );
      }
      const account = await repository.findActiveAccountByEmail(email);
      if (account) {
        const token = randomBytes(32).toString("base64url");
        const now = new Date();
        await repository.issuePasswordReset({
          academyId: account.academyId,
          userId: account.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + RESET_LINK_MINUTES * 60_000),
          now,
        });
        void send({
          email: account.email,
          resetUrl: `${options.webOrigin}/reset-password?token=${encodeURIComponent(token)}`,
        }).catch((error: unknown) => logEmailFailure("password_reset_delivery_failed", error));
      }
      return {
        message:
          "If an active account uses that email, password reset instructions have been sent.",
      };
    },

    async resetPassword(token: string, password: string) {
      const passwordHash = await passwordHasher.hash(password);
      const consumed = await repository.consumePasswordReset({
        tokenHash: hashToken(token),
        passwordHash,
        now: new Date(),
      });
      if (!consumed)
        throw new AuthError(
          400,
          "INVALID_RESET_TOKEN",
          "This password reset link is invalid or expired. Request a new one.",
        );
      return { message: "Password updated. You can now sign in with your new password." };
    },
  };
}

export type SportDeskPasswordResetService = ReturnType<typeof createPasswordResetService>;
