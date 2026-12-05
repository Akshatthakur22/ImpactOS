import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePGlite } from "drizzle-orm/pglite";
import type { Database } from "../src/db/client.js";
import { createFirstOwner } from "../src/db/first-owner.js";

const hasher = { hash: async (password: string) => `synthetic-hash:${password.length}` };

describe("first owner setup", () => {
  const client = new PGlite();
  let database: Database;

  beforeAll(async () => {
    const migrationDirectory = new URL("../drizzle/", import.meta.url);
    const migrations = (await readdir(migrationDirectory))
      .filter((file) => /^\d+.*\.sql$/.test(file))
      .sort();
    for (const file of migrations) {
      const migration = await readFile(new URL(file, migrationDirectory), "utf8");
      await client.exec(migration.replaceAll("--> statement-breakpoint", ""));
    }
    database = drizzlePGlite(client) as unknown as Database;
  });

  afterAll(async () => {
    await client.close();
  });

  it("rejects invalid details without writing anything", async () => {
    await expect(
      createFirstOwner(
        database,
        {
          academyName: "Synthetic Academy",
          academySlug: "Not A Slug",
          ownerName: "Synthetic Owner",
          ownerEmail: "owner@example.test",
          password: "long-enough-password",
        },
        hasher,
      ),
    ).rejects.toThrow("Use lowercase letters");
    await expect(
      createFirstOwner(
        database,
        {
          academyName: "Synthetic Academy",
          academySlug: "synthetic-academy",
          ownerName: "Synthetic Owner",
          ownerEmail: "owner@example.test",
          password: "short",
        },
        hasher,
      ),
    ).rejects.toThrow("at least 14 characters");
    const users = await client.query("SELECT id FROM users");
    expect(users.rows).toHaveLength(0);
  });

  it("creates the academy and owner once, then refuses", async () => {
    const result = await createFirstOwner(
      database,
      {
        academyName: "Synthetic Academy",
        academySlug: "Synthetic-Academy",
        ownerName: "Synthetic Owner",
        ownerEmail: "Owner@Example.test",
        password: "long-enough-password",
      },
      hasher,
    );
    expect(result.ownerEmail).toBe("owner@example.test");

    const owner = await client.query<{ role: string; slug: string }>(
      "SELECT users.role, academies.slug FROM users JOIN academies ON academies.id = users.academy_id",
    );
    expect(owner.rows).toEqual([{ role: "owner", slug: "synthetic-academy" }]);

    await expect(
      createFirstOwner(
        database,
        {
          academyName: "Second Academy",
          academySlug: "second-academy",
          ownerName: "Second Owner",
          ownerEmail: "second@example.test",
          password: "another-long-password",
        },
        hasher,
      ),
    ).rejects.toThrow("at least one user already exists");
  });
});
