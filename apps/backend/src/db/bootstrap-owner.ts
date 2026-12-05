import { loadEnv } from "../config/env.js";
import { createDatabase } from "./client.js";
import { createFirstOwner } from "./first-owner.js";
import { passwordHasher } from "../modules/auth/password.js";

async function bootstrap() {
  const env = loadEnv();
  if (env.NODE_ENV === "production") {
    throw new Error(
      "This local bootstrap command is disabled in production. Use db:setup-owner instead.",
    );
  }

  const name = process.env.ACADEMY_NAME?.trim();
  const slug = process.env.ACADEMY_SLUG?.trim();
  const email = process.env.BOOTSTRAP_OWNER_EMAIL?.trim();
  const displayName = process.env.BOOTSTRAP_OWNER_NAME?.trim();
  const password = process.env.BOOTSTRAP_OWNER_PASSWORD;

  if (!name || !slug || !email || !displayName || !password) {
    throw new Error(
      "Set ACADEMY_NAME, ACADEMY_SLUG, BOOTSTRAP_OWNER_EMAIL, BOOTSTRAP_OWNER_NAME, and BOOTSTRAP_OWNER_PASSWORD.",
    );
  }

  const database = createDatabase(env.DATABASE_URL);
  try {
    await createFirstOwner(
      database.db,
      {
        academyName: name,
        academySlug: slug,
        ownerName: displayName,
        ownerEmail: email,
        password,
      },
      passwordHasher,
    );
    console.log("Local academy owner bootstrap completed.");
  } finally {
    await database.close();
  }
}

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Bootstrap failed.";
  console.error(message);
  process.exitCode = 1;
});
