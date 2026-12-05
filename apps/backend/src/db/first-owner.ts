import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "./client.js";
import { academies, users } from "./schema.js";

export const MIN_OWNER_PASSWORD_LENGTH = 14;

const FirstOwnerSchema = z.object({
  academyName: z.string().trim().min(1, "Enter the academy name."),
  academySlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens."),
  ownerName: z.string().trim().min(1, "Enter the owner's name."),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z
    .string()
    .min(
      MIN_OWNER_PASSWORD_LENGTH,
      `The owner password must contain at least ${MIN_OWNER_PASSWORD_LENGTH} characters.`,
    ),
});

export type FirstOwnerInput = z.input<typeof FirstOwnerSchema>;

/**
 * Creates the academy (if its slug is new) and its first owner. Refuses when any user already
 * exists, so it can only ever set up an empty database. The check runs inside the transaction.
 */
export async function createFirstOwner(
  db: Database,
  input: FirstOwnerInput,
  hasher: { hash(password: string): Promise<string> },
) {
  const parsed = FirstOwnerSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((issue) => issue.message).join(" "));
  }
  const { academyName, academySlug, ownerName, ownerEmail, password } = parsed.data;
  const passwordHash = await hasher.hash(password);

  return db.transaction(async (transaction) => {
    const [existingUser] = await transaction.select({ id: users.id }).from(users).limit(1);
    if (existingUser) throw new Error("Setup stopped: at least one user already exists.");

    const [existingAcademy] = await transaction
      .select({ id: academies.id })
      .from(academies)
      .where(eq(academies.slug, academySlug))
      .limit(1);
    let academyId = existingAcademy?.id;
    if (!academyId) {
      const [academy] = await transaction
        .insert(academies)
        .values({ name: academyName, slug: academySlug })
        .returning({ id: academies.id });
      if (!academy) throw new Error("Academy setup failed.");
      academyId = academy.id;
    }
    const [owner] = await transaction
      .insert(users)
      .values({
        academyId,
        email: ownerEmail,
        passwordHash,
        displayName: ownerName,
        role: "owner",
      })
      .returning({ id: users.id });
    if (!owner) throw new Error("Owner setup failed.");
    return { academyId, ownerId: owner.id, ownerEmail };
  });
}
