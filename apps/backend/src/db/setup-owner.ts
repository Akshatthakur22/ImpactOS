/**
 * One-time production setup: creates the academy and its first owner on an empty database.
 *
 * Run it interactively on the server, for example:
 *   docker compose run --rm api node --import tsx src/db/setup-owner.ts
 *
 * Answers are typed at the prompt (the password is hidden), so nothing sensitive is left in
 * shell history or container environment. It refuses to run once any user exists.
 */
import { createInterface } from "node:readline/promises";
import { loadEnv } from "../config/env.js";
import { createDatabase } from "./client.js";
import { createFirstOwner, MIN_OWNER_PASSWORD_LENGTH } from "./first-owner.js";
import { passwordHasher } from "../modules/auth/password.js";

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    process.stdout.write(prompt);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    let value = "";
    const cleanup = () => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003" || char === "\u0004") {
          cleanup();
          process.stdout.write("\n");
          reject(new Error("Setup cancelled."));
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    input.on("data", onData);
  });
}

async function setup() {
  if (!process.stdin.isTTY) {
    throw new Error(
      "Run this command in an interactive terminal (docker compose run --rm api ...).",
    );
  }
  const env = loadEnv();

  const prompts = createInterface({ input: process.stdin, output: process.stdout });
  const academyName = (await prompts.question("Academy name: ")).trim();
  const academySlug = (
    await prompts.question("Academy short name (for example impact-fit-academy): ")
  ).trim();
  const ownerName = (await prompts.question("Owner's full name: ")).trim();
  const ownerEmail = (await prompts.question("Owner's email (used to sign in): ")).trim();
  prompts.close();

  const password = await readHidden(
    `Owner password (at least ${MIN_OWNER_PASSWORD_LENGTH} characters, hidden): `,
  );
  const confirmation = await readHidden("Type the password again: ");
  if (password !== confirmation)
    throw new Error("The passwords did not match. Nothing was changed.");

  const database = createDatabase(env.DATABASE_URL);
  try {
    const result = await createFirstOwner(
      database.db,
      { academyName, academySlug, ownerName, ownerEmail, password },
      passwordHasher,
    );
    console.log(`Owner account created. Sign in as ${result.ownerEmail}.`);
  } finally {
    await database.close();
  }
}

setup().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Owner setup failed.");
  process.exitCode = 1;
});
