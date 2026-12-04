import { readdir, readFile } from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePGlite } from "drizzle-orm/pglite";
import request from "supertest";
import type { PublicUser } from "@sportdesk/contracts";
import type { Database } from "../src/db/client.js";
import { createApp } from "../src/app.js";
import type { SportDeskAuthService } from "../src/modules/auth/auth.service.js";
import { createAcademyRepository } from "../src/db/academy.repository.js";
import { createAcademyService } from "../src/modules/academy/academy.service.js";
import { createOperationsRepository } from "../src/db/operations.repository.js";
import { createOperationsService } from "../src/modules/operations/operations.service.js";
import { createFinanceRepository } from "../src/db/finance.repository.js";
import { createFinanceService } from "../src/modules/finance/finance.service.js";
import { createAdmissionsRepository } from "../src/db/admissions.repository.js";
import { createAdmissionsService } from "../src/modules/admissions/admissions.service.js";
import { createAnnouncementsRepository } from "../src/db/announcements.repository.js";
import { createAnnouncementsService } from "../src/modules/announcements/announcements.service.js";
import { createParentRepository } from "../src/db/parent.repository.js";
import { createParentsService } from "../src/modules/parents/parents.service.js";
import { createProgressRepository } from "../src/db/progress.repository.js";
import { createProgressService } from "../src/modules/progress/progress.service.js";

const academy1Id = "11111111-1111-4111-8111-111111111111";
const academy2Id = "22222222-2222-4222-8222-222222222222";

const owner1Id = "fa111111-1111-4111-8111-111111111111";
const owner2Id = "fa222222-2222-4222-8222-222222222222";

const student1Id = "ca111111-1111-4111-8111-111111111111";
const student2Id = "ca222222-2222-4222-8222-222222222222";

const batch1Id = "ba111111-1111-4111-8111-111111111111";
const batch2Id = "ba222222-2222-4222-8222-222222222222";

const schedule1Id = "da111111-1111-4111-8111-111111111111";
const schedule2Id = "da222222-2222-4222-8222-222222222222";

const session1Id = "aa111111-1111-4111-8111-111111111111";
const session2Id = "aa222222-2222-4222-8222-222222222222";

const charge1Id = "ea111111-1111-4111-8111-111111111111";
const charge2Id = "ea222222-2222-4222-8222-222222222222";

const inquiry2Id = "92222222-2222-4222-8222-222222222222";
const announcement2Id = "82222222-2222-4222-8222-222222222222";

const parent1UserId = "bb111111-1111-4111-8111-111111111111";
const guardian1Id = "cc111111-1111-4111-8111-111111111111";

const owner1: PublicUser = {
  id: owner1Id,
  academyId: academy1Id,
  email: "owner1@impactfit.example",
  displayName: "Academy 1 Owner",
  role: "owner",
  academyName: "Impact Fit Academy",
};

const owner2: PublicUser = {
  id: owner2Id,
  academyId: academy2Id,
  email: "owner2@apex.example",
  displayName: "Academy 2 Owner",
  role: "owner",
  academyName: "Apex Sports Club",
};

const parent1: PublicUser = {
  id: parent1UserId,
  academyId: academy1Id,
  email: "parent1@impactfit.example",
  displayName: "Parent One",
  role: "parent",
  academyName: "Impact Fit Academy",
};

describe("Cross-tenant isolation audit", () => {
  const client = new PGlite();
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    const migrationDirectory = new URL("../drizzle/", import.meta.url);
    const migrations = (await readdir(migrationDirectory))
      .filter((file) => /^\d+.*\.sql$/.test(file))
      .sort();
    for (const file of migrations) {
      const migration = await readFile(new URL(file, migrationDirectory), "utf8");
      await client.exec(migration.replaceAll("--> statement-breakpoint", ""));
    }

    const database = drizzlePGlite(client) as unknown as Database;
    const academy = createAcademyService(createAcademyRepository(database));
    const operations = createOperationsService(createOperationsRepository(database));
    const finance = createFinanceService(createFinanceRepository(database));
    const admissions = createAdmissionsService(createAdmissionsRepository(database));
    const announcements = createAnnouncementsService(createAnnouncementsRepository(database));
    const parents = createParentsService(createParentRepository(database));
    const progress = createProgressService(createProgressRepository(database));

    const auth = {
      async authenticate(token: string) {
        if (token === "owner1-token") return owner1;
        if (token === "owner2-token") return owner2;
        if (token === "parent1-token") return parent1;
        return null;
      },
    } as unknown as SportDeskAuthService;

    app = createApp({
      auth,
      academy,
      operations,
      finance,
      admissions,
      announcements,
      parents,
      progress,
      webOrigin: "http://localhost:3000",
      secureCookies: false,
      sessionTtlDays: 30,
    });

    // Seed Academy 1 & Academy 2
    await client.query("INSERT INTO academies (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)", [
      academy1Id, "Impact Fit Academy", "impact-fit",
      academy2Id, "Apex Sports Club", "apex-sports",
    ]);

    // Seed Owners
    await client.query(
      "INSERT INTO users (id, academy_id, email, password_hash, display_name, role) VALUES ($1, $2, $3, $4, $5, $6), ($7, $8, $9, $10, $11, $12)",
      [
        owner1Id, academy1Id, owner1.email, "hash1", owner1.displayName, "owner",
        owner2Id, academy2Id, owner2.email, "hash2", owner2.displayName, "owner",
      ],
    );

    // Seed Parent 1 user and guardian linked to Student 1
    await client.query(
      "INSERT INTO users (id, academy_id, email, password_hash, display_name, role) VALUES ($1, $2, $3, $4, $5, $6)",
      [parent1UserId, academy1Id, parent1.email, "hashP1", parent1.displayName, "parent"],
    );
    await client.query(
      "INSERT INTO guardians (id, academy_id, user_id, name, email, created_by) VALUES ($1, $2, $3, $4, $5, $6)",
      [guardian1Id, academy1Id, parent1UserId, "Parent One", parent1.email, owner1Id],
    );

    // Seed Disciplines & Programs
    await client.query(
      "INSERT INTO disciplines (id, academy_id, name, created_by) VALUES ($1, $2, $3, $4), ($5, $6, $7, $8)",
      [
        "ab111111-1111-4111-8111-111111111111", academy1Id, "Swimming", owner1Id,
        "ab222222-2222-4222-8222-222222222222", academy2Id, "Tennis", owner2Id,
      ],
    );
    await client.query(
      "INSERT INTO programs (id, academy_id, discipline_id, name, created_by) VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)",
      [
        "bc111111-1111-4111-8111-111111111111", academy1Id, "ab111111-1111-4111-8111-111111111111", "Swim Level 1", owner1Id,
        "bc222222-2222-4222-8222-222222222222", academy2Id, "ab222222-2222-4222-8222-222222222222", "Tennis Junior", owner2Id,
      ],
    );

    // Seed Batches
    await client.query(
      "INSERT INTO batches (id, academy_id, program_id, name, created_by) VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)",
      [
        batch1Id, academy1Id, "bc111111-1111-4111-8111-111111111111", "Swim Batch A", owner1Id,
        batch2Id, academy2Id, "bc222222-2222-4222-8222-222222222222", "Tennis Batch B", owner2Id,
      ],
    );

    // Seed Students
    await client.query(
      "INSERT INTO students (id, academy_id, first_name, last_name, status, created_by) VALUES ($1, $2, $3, $4, $5, $6), ($7, $8, $9, $10, $11, $12)",
      [
        student1Id, academy1Id, "Student", "One", "active", owner1Id,
        student2Id, academy2Id, "Student", "Two", "active", owner2Id,
      ],
    );
    await client.query(
      "INSERT INTO student_guardians (id, academy_id, student_id, guardian_id, relationship) VALUES ($1, $2, $3, $4, $5)",
      ["cd111111-1111-4111-8111-111111111111", academy1Id, student1Id, guardian1Id, "Mother"],
    );

    // Seed Schedules & Sessions
    await client.query(
      "INSERT INTO batch_schedules (id, academy_id, batch_id, day_of_week, start_time, end_time, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7), ($8, $9, $10, $11, $12, $13, $14)",
      [
        schedule1Id, academy1Id, batch1Id, 1, "09:00", "10:00", owner1Id,
        schedule2Id, academy2Id, batch2Id, 1, "10:00", "11:00", owner2Id,
      ],
    );
    await client.query(
      "INSERT INTO training_sessions (id, academy_id, batch_id, schedule_id, starts_at, ends_at, status, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8), ($9, $10, $11, $12, $13, $14, $15, $16)",
      [
        session1Id, academy1Id, batch1Id, schedule1Id, "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z", "scheduled", owner1Id,
        session2Id, academy2Id, batch2Id, schedule2Id, "2026-11-02T10:00:00.000Z", "2026-11-02T11:00:00.000Z", "scheduled", owner2Id,
      ],
    );

    // Seed Finance Counters & Charges
    await client.query(
      "INSERT INTO finance_counters (academy_id, last_invoice_number, last_receipt_number) VALUES ($1, 1, 1), ($2, 1, 1)",
      [academy1Id, academy2Id],
    );
    await client.query(
      "INSERT INTO fee_charges (id, academy_id, student_id, invoice_number, description, amount_paise, due_date, currency, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9), ($10, $11, $12, $13, $14, $15, $16, $17, $18)",
      [
        charge1Id, academy1Id, student1Id, "INV-000001", "Academy 1 Fee", 500000, "2026-11-30", "INR", owner1Id,
        charge2Id, academy2Id, student2Id, "INV-000001", "Academy 2 Fee", 600000, "2026-11-30", "INR", owner2Id,
      ],
    );

    // Seed Inquiry in Academy 2
    await client.query(
      "INSERT INTO inquiries (id, academy_id, student_first_name, student_last_name, contact_name, contact_email, relationship, source, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
      [inquiry2Id, academy2Id, "Prospect", "Two", "Parent Two", "prospect2@apex.example", "Father", "Website", owner2Id, owner2Id],
    );

    // Seed Announcement in Academy 2
    await client.query(
      "INSERT INTO academy_announcements (id, academy_id, title, body, audience, created_by) VALUES ($1, $2, $3, $4, $5, $6)",
      [announcement2Id, academy2Id, "Academy 2 Closure", "Closed for Diwali", "everyone", owner2Id],
    );
  });

  it("prevents Owner 1 from accessing Student 2 in Academy 2", async () => {
    const res = await request(app)
      .get(`/api/v1/students/${student2Id}`)
      .set("Authorization", "Bearer owner1-token");
    expect(res.status).toBe(404);
  });

  it("prevents Owner 1 from modifying Student 2 in Academy 2", async () => {
    const res = await request(app)
      .patch(`/api/v1/students/${student2Id}`)
      .set("Authorization", "Bearer owner1-token")
      .send({ firstName: "HackedName" });
    expect(res.status).toBe(404);
  });

  it("prevents Owner 1 from modifying Batch 2 in Academy 2", async () => {
    const res = await request(app)
      .patch(`/api/v1/batches/${batch2Id}`)
      .set("Authorization", "Bearer owner1-token")
      .send({ name: "Hacked Batch" });
    expect(res.status).toBe(404);
  });

  it("prevents Owner 1 from recording payment against Charge 2 in Academy 2", async () => {
    const res = await request(app)
      .post(`/api/v1/finance/charges/${charge2Id}/payments`)
      .set("Authorization", "Bearer owner1-token")
      .send({
        amountPaise: 100000,
        method: "cash",
        idempotencyKey: "a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1",
      });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("CHARGE_NOT_FOUND");
  });

  it("prevents Owner 1 from reading Inquiry 2 in Academy 2", async () => {
    const res = await request(app)
      .get(`/api/v1/inquiries/${inquiry2Id}`)
      .set("Authorization", "Bearer owner1-token");
    expect(res.status).toBe(404);
  });

  it("prevents Owner 1 from modifying Announcement 2 in Academy 2", async () => {
    const res = await request(app)
      .patch(`/api/v1/announcements/${announcement2Id}`)
      .set("Authorization", "Bearer owner1-token")
      .send({ title: "Defaced Title", body: "Defaced Body", audience: "everyone", batchId: null });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ANNOUNCEMENT_NOT_FOUND");
  });

  it("prevents Owner 1 from creating a session on Schedule 2 belonging to Academy 2", async () => {
    const res = await request(app)
      .post(`/api/v1/schedules/${schedule2Id}/sessions`)
      .set("Authorization", "Bearer owner1-token")
      .send({ startsAt: "2026-11-09T10:00:00.000Z", endsAt: "2026-11-09T11:00:00.000Z" });
    expect(res.status).toBe(404);
  });

  it("prevents Parent 1 from reading attendance or progress of Student 2 in Academy 2", async () => {
    const attRes = await request(app)
      .get(`/api/v1/parent/me/children/${student2Id}/attendance`)
      .set("Authorization", "Bearer parent1-token");
    expect(attRes.status).toBe(404);

    const progRes = await request(app)
      .get(`/api/v1/parent/me/children/${student2Id}/progress`)
      .set("Authorization", "Bearer parent1-token");
    expect(progRes.status).toBe(404);
  });
});
