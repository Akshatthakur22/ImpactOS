import type { CreateStaffRequest, UpdateStaffRequest } from "@sportdesk/contracts";
import type { UsersRepository } from "../../db/users.repository.js";
import { logEmailFailure } from "../email/smtp-mailer.js";
import type { AccountWelcomeEmail } from "../email/templates.js";
import { DomainError } from "../../errors.js";

export class UsersError extends DomainError {}

function databaseCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error) return databaseCode(error.cause);
  return undefined;
}

export function createUsersService(
  repository: UsersRepository,
  passwordHasher: { hash(value: string): Promise<string> },
  options: {
    /** Tells new staff their account exists. Sent in the background; never includes the password. */
    sendWelcomeEmail?: (input: AccountWelcomeEmail) => Promise<void>;
  },
) {
  async function list(academyId: string) {
    const staff = await repository.listStaff(academyId);
    return staff.map((member) => ({ ...member, createdAt: member.createdAt.toISOString() }));
  }

  return {
    async listStaff(academyId: string) {
      return { staff: await list(academyId) };
    },

    async createStaff(
      input: CreateStaffRequest & { academyId: string; createdBy: string; academyName?: string },
    ) {
      try {
        const passwordHash = await passwordHasher.hash(input.initialPassword);
        await repository.createStaff({
          academyId: input.academyId,
          email: input.email,
          displayName: input.displayName,
          passwordHash,
          permissions: input.permissions,
          createdBy: input.createdBy,
        });
      } catch (error) {
        if (databaseCode(error) === "23505") {
          throw new UsersError(
            409,
            "EMAIL_ALREADY_EXISTS",
            "An account already uses that email address.",
          );
        }
        throw error;
      }
      options.sendWelcomeEmail?.({
        email: input.email,
        displayName: input.displayName,
        academyName: input.academyName ?? null,
        role: "staff",
      }).catch((error: unknown) => logEmailFailure("staff_welcome_email_failed", error));
      return this.listStaff(input.academyId);
    },

    async updateStaff(input: {
      academyId: string;
      staffId: string;
      changes: UpdateStaffRequest;
      updatedBy: string;
    }) {
      const updated = await repository.updateStaff({
        academyId: input.academyId,
        userId: input.staffId,
        changes: {
          ...(input.changes.displayName !== undefined
            ? { displayName: input.changes.displayName }
            : {}),
          ...(input.changes.isActive !== undefined ? { isActive: input.changes.isActive } : {}),
          ...(input.changes.permissions !== undefined
            ? { permissions: input.changes.permissions }
            : {}),
        },
        updatedBy: input.updatedBy,
      });
      if (!updated)
        throw new UsersError(404, "STAFF_NOT_FOUND", "The staff account was not found.");
      return this.listStaff(input.academyId);
    },
  };
}

export type SportDeskUsersService = ReturnType<typeof createUsersService>;
