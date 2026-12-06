import { readdir, readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePGlite } from "drizzle-orm/pglite";
import request from "supertest";
import type { PublicUser } from "@sportdesk/contracts";
import type { Database } from "../src/db/client.js";
import { createPushRepository } from "../src/db/push.repository.js";
import { createPushService } from "../src/modules/push/push.service.js";
import {
  isAllowedPushEndpoint,
  type WebPushDeliveryResult,
  type WebPushMessage,
  type WebPushSender,
} from "../src/modules/push/web-push-sender.js";
import { createApp } from "../src/app.js";
import type { SportDeskAuthService } from "../src/modules/auth/auth.service.js";

const academyId = "1131f5c1-e5e8-4c17-9df1-271cad62b265";
const ownerId = "f131f5c1-e5e8-4c17-9df1-271cad62b265";
const coachUserId = "f231f5c1-e5e8-4c17-9df1-271cad62b265";
const otherCoachUserId = "f331f5c1-e5e8-4c17-9df1-271cad62b265";
const parentUserId = "f431f5c1-e5e8-4c17-9df1-271cad62b265";
const coachProfileId = "a231f5c1-e5e8-4c17-9df1-271cad62b265";
const otherCoachProfileId = "a331f5c1-e5e8-4c17-9df1-271cad62b265";
const programId = "a131f5c1-e5e8-4c17-9df1-271cad62b265";
const batchId = "b131f5c1-e5e8-4c17-9df1-271cad62b265";
const studentId = "c131f5c1-e5e8-4c17-9df1-271cad62b265";
const guardianId = "0131f5c1-e5e8-4c17-9df1-271cad62b265";
const soonSessionId = "0531f5c1-e5e8-4c17-9df1-271cad62b265";
const laterSessionId = "0631f5c1-e5e8-4c17-9df1-271cad62b265";

const coachEndpoint = "https://fcm.googleapis.com/fcm/send/coach-device";
const otherCoachEndpoint = "https://updates.push.services.mozilla.com/wpush/v2/other-coach";
const ownerEndpoint = "https://web.push.apple.com/owner-device";
const parentEndpoint = "https://fcm.googleapis.com/fcm/send/parent-device";
const keys = {
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

function user(id: string, role: PublicUser["role"]): PublicUser {
  return {
    id,
    academyId,
    email: `${role}-${id.slice(0, 4)}@impactfit.example`,
    displayName: `Test ${role}`,
    role,
    academyName: "Impact Fit Academy",
  };
}

const tokens: Record<string, PublicUser> = {
  "owner-token": user(ownerId, "owner"),
  "coach-token": user(coachUserId, "coach"),
  "other-coach-token": user(otherCoachUserId, "coach"),
  "parent-token": user(parentUserId, "parent"),
};

describe("web push", () => {
  const client = new PGlite();
  const database = drizzlePGlite(client) as unknown as Database;
  const repository = createPushRepository(database);
  const sent: { endpoint: string; message: WebPushMessage; ttl: number }[] = [];
  const responses = new Map<string, WebPushDeliveryResult>();
  const sender: WebPushSender = {
    publicKey: "test-public-key",
    async send(target, message, options) {
      sent.push({ endpoint: target.endpoint, message, ttl: options.ttlSeconds });
      return responses.get(target.endpoint) ?? "sent";
    },
  };
  const push = createPushService(repository, sender);
  const auth = {
    async authenticate(token: string) {
      return tokens[token] ?? null;
    },
  } as unknown as SportDeskAuthService;
  const app = createApp({ auth, push, webOrigin: "http://localhost:3000", secureCookies: false, sessionTtlDays: 30 });
  const disabledApp = createApp({
    auth,
    push: createPushService(repository, null),
    webOrigin: "http://localhost:3000",
    secureCookies: false,
    sessionTtlDays: 30,
  });

  beforeAll(async () => {
    const migrationDirectory = new URL("../drizzle/", import.meta.url);
    const migrations = (await readdir(migrationDirectory))
      .filter((file) => /^\d+.*\.sql$/.test(file))
      .sort();
    for (const file of migrations) {
      const migration = await readFile(new URL(file, migrationDirectory), "utf8");
      await client.exec(migration.replaceAll("--> statement-breakpoint", ""));
    }
    await client.query(
      "INSERT INTO academies (id, name, slug, timezone) VALUES ($1, 'Impact Fit Academy', 'impact-fit-push', 'Asia/Kolkata')",
      [academyId],
    );
    for (const account of Object.values(tokens)) {
      await client.query(
        "INSERT INTO users (id, academy_id, email, password_hash, display_name, role) VALUES ($1, $2, $3, 'synthetic-hash', $4, $5)",
        [account.id, academyId, account.email, account.displayName, account.role],
      );
    }
    await client.query(
      "INSERT INTO coach_profiles (id, academy_id, user_id, created_by) VALUES ($1, $2, $3, $5), ($4, $2, $6, $5)",
      [coachProfileId, academyId, coachUserId, otherCoachProfileId, ownerId, otherCoachUserId],
    );
    await client.query(
      "INSERT INTO disciplines (id, academy_id, name, created_by) VALUES ('e131f5c1-e5e8-4c17-9df1-271cad62b265', $1, 'Wushu', $2)",
      [academyId, ownerId],
    );
    await client.query(
      "INSERT INTO programs (id, academy_id, discipline_id, name, created_by) VALUES ($1, $2, 'e131f5c1-e5e8-4c17-9df1-271cad62b265', 'Foundations', $3)",
      [programId, academyId, ownerId],
    );
    await client.query(
      "INSERT INTO batches (id, academy_id, program_id, name, created_by) VALUES ($1, $2, $3, 'Morning group', $4)",
      [batchId, academyId, programId, ownerId],
    );
    // Only the first coach is assigned to the batch.
    await client.query(
      "INSERT INTO batch_coaches (academy_id, batch_id, coach_id, created_by) VALUES ($1, $2, $3, $4)",
      [academyId, batchId, coachProfileId, ownerId],
    );
    await client.query(
      "INSERT INTO students (id, academy_id, first_name, last_name, status, created_by) VALUES ($1, $2, 'Aarav', 'Student', 'active', $3)",
      [studentId, academyId, ownerId],
    );
    await client.query(
      "INSERT INTO guardians (id, academy_id, name, email, user_id, created_by) VALUES ($1, $2, 'Asha Parent', 'asha@example.test', $3, $4)",
      [guardianId, academyId, parentUserId, ownerId],
    );
    await client.query(
      "INSERT INTO student_guardians (academy_id, student_id, guardian_id, relationship) VALUES ($1, $2, $3, 'mother')",
      [academyId, studentId, guardianId],
    );
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(() => {
    sent.length = 0;
    responses.clear();
  });

  it("only accepts endpoints on known browser push services", () => {
    expect(isAllowedPushEndpoint(coachEndpoint)).toBe(true);
    expect(isAllowedPushEndpoint(otherCoachEndpoint)).toBe(true);
    expect(isAllowedPushEndpoint(ownerEndpoint)).toBe(true);
    expect(isAllowedPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=abc")).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.example/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://notfcm.googleapis.com/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://user:pass@fcm.googleapis.com/x")).toBe(false);
  });

  it("reports configuration and refuses subscriptions when push is off", async () => {
    const off = await request(disabledApp)
      .get("/api/v1/push/web/config")
      .set("Authorization", "Bearer coach-token");
    expect(off.body.data).toEqual({ enabled: false, publicKey: null });
    const refused = await request(disabledApp)
      .put("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer coach-token")
      .send({ endpoint: coachEndpoint, keys });
    expect(refused.status).toBe(503);
    expect(refused.body.error.code).toBe("PUSH_NOT_CONFIGURED");

    const on = await request(app).get("/api/v1/push/web/config").set("Authorization", "Bearer coach-token");
    expect(on.body.data).toEqual({ enabled: true, publicKey: "test-public-key" });
    const anonymous = await request(app).get("/api/v1/push/web/config");
    expect(anonymous.status).toBe(401);
  });

  it("subscribes, reports status per user, and unsubscribes", async () => {
    const rejected = await request(app)
      .put("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer coach-token")
      .send({ endpoint: "https://internal.example/hook", keys });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe("UNSUPPORTED_PUSH_SERVICE");

    const invalid = await request(app)
      .put("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer coach-token")
      .send({ endpoint: coachEndpoint, keys: { p256dh: "x", auth: "y" } });
    expect(invalid.status).toBe(400);

    for (const [token, endpoint] of [
      ["coach-token", coachEndpoint],
      ["other-coach-token", otherCoachEndpoint],
      ["owner-token", ownerEndpoint],
      ["parent-token", parentEndpoint],
    ] as const) {
      const response = await request(app)
        .put("/api/v1/push/subscriptions")
        .set("Authorization", `Bearer ${token}`)
        .send({ endpoint, keys });
      expect(response.status).toBe(200);
    }

    const mine = await request(app)
      .post("/api/v1/push/subscriptions/status")
      .set("Authorization", "Bearer coach-token")
      .send({ endpoint: coachEndpoint });
    expect(mine.body.data).toEqual({ subscribed: true });
    const someoneElses = await request(app)
      .post("/api/v1/push/subscriptions/status")
      .set("Authorization", "Bearer other-coach-token")
      .send({ endpoint: coachEndpoint });
    expect(someoneElses.body.data).toEqual({ subscribed: false });

    // Another user cannot switch off someone else's subscription.
    await request(app)
      .delete("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer other-coach-token")
      .send({ endpoint: coachEndpoint });
    expect(await repository.isSubscribed({ academyId, userId: coachUserId, endpoint: coachEndpoint })).toBe(true);

    await request(app)
      .delete("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer other-coach-token")
      .send({ endpoint: otherCoachEndpoint });
    expect(
      await repository.isSubscribed({ academyId, userId: otherCoachUserId, endpoint: otherCoachEndpoint }),
    ).toBe(false);
  });

  it("reminds only the assigned coach, once, about classes starting soon", async () => {
    const now = new Date("2026-12-04T03:00:00.000Z");
    await client.query(
      "INSERT INTO training_sessions (id, academy_id, batch_id, starts_at, ends_at, venue, created_by) VALUES ($1, $2, $3, '2026-12-04T03:20:00.000Z', '2026-12-04T04:20:00.000Z', 'Court 2', $5), ($4, $2, $3, '2026-12-04T05:00:00.000Z', '2026-12-04T06:00:00.000Z', null, $5)",
      [soonSessionId, academyId, batchId, laterSessionId, ownerId],
    );

    const first = await push.sendCoachReminders(now);
    expect(first).toEqual({ sessions: 1, targeted: 1, accepted: 1, failed: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      endpoint: coachEndpoint,
      ttl: 20 * 60,
      message: {
        kind: "reminder",
        title: "Class in 20 min · Morning group",
        url: `/coach/classes/${soonSessionId}`,
        tag: `reminder-${soonSessionId}`,
        actions: [
          { action: "check-in", title: "Check in", url: `/coach/classes/${soonSessionId}` },
          { action: "open-today", title: "Today’s classes", url: "/coach" },
        ],
      },
    });
    expect(sent[0]!.message.body).toBe("Starts at 8:50 am at Court 2. Check in when you arrive.");

    sent.length = 0;
    expect(await push.sendCoachReminders(new Date(now.getTime() + 5 * 60_000))).toMatchObject({ sessions: 0 });
    expect(sent).toHaveLength(0);
  });

  it("sends role-specific links and drops subscriptions the browser has expired", async () => {
    await client.query(
      "INSERT INTO attendance_records (academy_id, session_id, student_id, status, recorded_by) VALUES ($1, $2, $3, 'present', $4)",
      [academyId, soonSessionId, studentId, ownerId],
    );
    responses.set(ownerEndpoint, "expired");
    await push.attendanceRecorded(academyId, soonSessionId);
    const byEndpoint = new Map(sent.map((item) => [item.endpoint, item.message.url]));
    expect(byEndpoint).toEqual(
      new Map([
        [ownerEndpoint, "/attendance"],
        [parentEndpoint, "/parent/attendance"],
      ]),
    );
    expect(await repository.isSubscribed({ academyId, userId: ownerId, endpoint: ownerEndpoint })).toBe(false);
    const byRecipient = new Map(sent.map((item) => [item.endpoint, item.message]));
    // Parents hear about their own child by first name; staff get the class totals.
    expect(byRecipient.get(parentEndpoint)).toMatchObject({
      kind: "attendance",
      title: "Attendance · Morning group",
      body: "Aarav was present. Tap to see the full record.",
      actions: [{ action: "open-attendance", title: "View attendance", url: "/parent/attendance" }],
    });
    expect(byRecipient.get(ownerEndpoint)).toMatchObject({
      title: "Attendance submitted · Morning group",
      body: "1 present.",
    });

    sent.length = 0;
    await push.progressShared(academyId, studentId);
    expect(sent.map((item) => [item.endpoint, item.message.url])).toEqual([
      [parentEndpoint, "/parent/progress"],
    ]);
    // No result values or coach notes on a lock screen.
    expect(sent[0]!.message).toMatchObject({
      kind: "progress",
      title: "Progress update · Aarav",
      body: "A coach shared a new result or note. Tap to read it.",
    });
  });

  it("lets each person turn notification types off", async () => {
    const defaults = await request(app)
      .get("/api/v1/push/preferences")
      .set("Authorization", "Bearer parent-token");
    expect(defaults.body.data).toEqual({
      attendance: true,
      notices: true,
      progress: true,
      classReminders: true,
    });
    for (const body of [{}, { progress: "no" }, { unknownType: false }]) {
      const invalid = await request(app)
        .put("/api/v1/push/preferences")
        .set("Authorization", "Bearer parent-token")
        .send(body);
      expect(invalid.status).toBe(400);
    }

    const updated = await request(app)
      .put("/api/v1/push/preferences")
      .set("Authorization", "Bearer parent-token")
      .send({ progress: false });
    expect(updated.body.data).toEqual({
      attendance: true,
      notices: true,
      progress: false,
      classReminders: true,
    });
    sent.length = 0;
    await push.progressShared(academyId, studentId);
    expect(sent).toHaveLength(0);
    // Other types still arrive.
    await push.attendanceRecorded(academyId, soonSessionId);
    expect(sent.map((item) => item.endpoint)).toContain(parentEndpoint);

    // A coach who turns class reminders off gets none, and the class is still marked as handled.
    await request(app)
      .put("/api/v1/push/preferences")
      .set("Authorization", "Bearer coach-token")
      .send({ classReminders: false });
    await client.query(
      "INSERT INTO training_sessions (academy_id, batch_id, starts_at, ends_at, created_by) VALUES ($1, $2, '2026-12-05T03:20:00.000Z', '2026-12-05T04:20:00.000Z', $3)",
      [academyId, batchId, ownerId],
    );
    sent.length = 0;
    const reminders = await push.sendCoachReminders(new Date("2026-12-05T03:00:00.000Z"));
    expect(reminders).toMatchObject({ sessions: 1, targeted: 0 });
    expect(sent).toHaveLength(0);

    // Preferences belong to one person: the parent's choice didn't change the coach's.
    const coachPreferences = await request(app)
      .get("/api/v1/push/preferences")
      .set("Authorization", "Bearer coach-token");
    expect(coachPreferences.body.data).toMatchObject({ progress: true, classReminders: false });
  });
  it("sends notices to the coaches and parents who can see them", async () => {
    await request(app)
      .put("/api/v1/push/subscriptions")
      .set("Authorization", "Bearer other-coach-token")
      .send({ endpoint: otherCoachEndpoint, keys });
    const everyoneId = "0731f5c1-e5e8-4c17-9df1-271cad62b265";
    const batchCoachesId = "0831f5c1-e5e8-4c17-9df1-271cad62b265";
    await client.query(
      "INSERT INTO academy_announcements (id, academy_id, title, body, batch_id, audience, status, published_at, created_by) VALUES ($1, $3, 'Holiday', 'No classes Friday.', null, 'everyone', 'published', now(), $4), ($2, $3, 'Kit check', 'Bring pads.', $5, 'coaches', 'published', now(), $4)",
      [everyoneId, batchCoachesId, academyId, ownerId, batchId],
    );

    sent.length = 0;
    await push.announcementPublished(academyId, everyoneId);
    expect(sent[0]!.message).toMatchObject({
      kind: "notice",
      title: "Notice · Holiday",
      body: "No classes Friday.",
      countsAsUnread: true,
    });
    expect(new Map(sent.map((item) => [item.endpoint, item.message.url]))).toEqual(
      new Map([
        [parentEndpoint, "/parent/notices"],
        [coachEndpoint, "/coach/notices"],
        [otherCoachEndpoint, "/coach/notices"],
      ]),
    );

    // A batch notice for coaches reaches only the coaches assigned to that batch.
    sent.length = 0;
    await push.announcementPublished(academyId, batchCoachesId);
    expect(sent.map((item) => item.endpoint)).toEqual([coachEndpoint]);
  });

  it("sends a test notification only to the requester's own devices", async () => {
    sent.length = 0;
    const response = await request(app)
      .post("/api/v1/push/test")
      .set("Authorization", "Bearer coach-token")
      .send({});
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ targeted: 1, accepted: 1, failed: 0 });
    expect(sent).toEqual([
      expect.objectContaining({ endpoint: coachEndpoint, message: expect.objectContaining({ tag: "test-notification" }) }),
    ]);

    const tooLong = await request(app)
      .post("/api/v1/push/test")
      .set("Authorization", "Bearer coach-token")
      .send({ delaySeconds: 600 });
    expect(tooLong.status).toBe(400);

    const off = await request(disabledApp)
      .post("/api/v1/push/test")
      .set("Authorization", "Bearer coach-token")
      .send({});
    expect(off.status).toBe(503);
    expect(off.body.error.code).toBe("PUSH_NOT_CONFIGURED");
  });
  it("sends a parent one attendance notification naming each of their children", async () => {
    const siblingId = "c231f5c1-e5e8-4c17-9df1-271cad62b265";
    const groupSessionId = "0931f5c1-e5e8-4c17-9df1-271cad62b265";
    await client.query(
      "INSERT INTO students (id, academy_id, first_name, last_name, status, created_by) VALUES ($1, $2, 'Diya', 'Student', 'active', $3)",
      [siblingId, academyId, ownerId],
    );
    await client.query(
      "INSERT INTO student_guardians (academy_id, student_id, guardian_id, relationship) VALUES ($1, $2, $3, 'mother')",
      [academyId, siblingId, guardianId],
    );
    await client.query(
      "INSERT INTO training_sessions (id, academy_id, batch_id, starts_at, ends_at, created_by) VALUES ($1, $2, $3, '2026-12-06T03:00:00.000Z', '2026-12-06T04:00:00.000Z', $4)",
      [groupSessionId, academyId, batchId, ownerId],
    );
    await client.query(
      "INSERT INTO attendance_records (academy_id, session_id, student_id, status, recorded_by) VALUES ($1, $2, $3, 'present', $5), ($1, $2, $4, 'absent', $5)",
      [academyId, groupSessionId, studentId, siblingId, ownerId],
    );

    sent.length = 0;
    await push.attendanceRecorded(academyId, groupSessionId);
    const toParent = sent.filter((item) => item.endpoint === parentEndpoint);
    expect(toParent).toHaveLength(1);
    expect(toParent[0]!.message.body).toBe("Aarav: present · Diya: absent. Tap to see the full record.");
  });
});
