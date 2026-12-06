import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "./client.js";
import { authSessions, passwordResetTokens, users } from "./schema.js";

/** Password reset tokens: issued by email, stored only as a hash, valid once for 30 minutes. */
export function createPasswordResetRepository(db: Database) {
  return {
    async findActiveAccountByEmail(email: string) {
      const [user] = await db
        .select({ id: users.id, academyId: users.academyId, email: users.email })
        .from(users)
        .where(and(eq(users.email, email), eq(users.isActive, true)))
        .limit(1);
      return user ?? null;
    },
    async issuePasswordReset(input: {
      academyId: string;
      userId: string;
      tokenHash: string;
      expiresAt: Date;
      now: Date;
    }) {
      await db.transaction(async (tx) => {
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: input.now })
          .where(
            and(
              eq(passwordResetTokens.userId, input.userId),
              isNull(passwordResetTokens.usedAt),
              gt(passwordResetTokens.expiresAt, input.now),
            ),
          );
        await tx.insert(passwordResetTokens).values(input);
      });
    },
    async consumePasswordReset(input: { tokenHash: string; passwordHash: string; now: Date }) {
      return db.transaction(async (tx) => {
        const [token] = await tx
          .select({ id: passwordResetTokens.id, userId: passwordResetTokens.userId })
          .from(passwordResetTokens)
          .where(
            and(
              eq(passwordResetTokens.tokenHash, input.tokenHash),
              isNull(passwordResetTokens.usedAt),
              gt(passwordResetTokens.expiresAt, input.now),
            ),
          )
          .for("update")
          .limit(1);
        if (!token) return false;
        const [consumed] = await tx
          .update(passwordResetTokens)
          .set({ usedAt: input.now })
          .where(and(eq(passwordResetTokens.id, token.id), isNull(passwordResetTokens.usedAt)))
          .returning({ id: passwordResetTokens.id });
        if (!consumed) return false;
        await tx
          .update(users)
          .set({ passwordHash: input.passwordHash, updatedAt: input.now })
          .where(eq(users.id, token.userId));
        await tx
          .update(authSessions)
          .set({ revokedAt: input.now })
          .where(and(eq(authSessions.userId, token.userId), isNull(authSessions.revokedAt)));
        await tx
          .update(passwordResetTokens)
          .set({ usedAt: input.now })
          .where(
            and(eq(passwordResetTokens.userId, token.userId), isNull(passwordResetTokens.usedAt)),
          );
        return true;
      });
    },
  };
}

export type PasswordResetRepository = ReturnType<typeof createPasswordResetRepository>;
