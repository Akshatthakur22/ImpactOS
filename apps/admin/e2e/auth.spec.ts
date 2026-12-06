import { expect, test } from "@playwright/test";
import { academyId, json, mockPortalApi, signIn, type MockUser } from "./portal-mocks";

const owner: MockUser = {
  id: "f121f5c1-e5e8-4c17-9df1-271cad62b265",
  academyId,
  email: "owner@impactfit.example",
  displayName: "Impact Owner",
  role: "owner",
  academyName: "Impact Fit Academy",
  academyTimezone: "Asia/Kolkata",
};

const disciplineId = "8b5c67e0-6fc0-4876-bac4-1fe16058cb33";
const programId = "f8ef6e73-606a-4fd5-9b4f-2e2dd0d6eb4a";
const batchId = "b26f524f-e606-42eb-a46e-a264ae392c63";
const guardianId = "da2aac1a-5d83-4b6b-af9d-065e0883a8e7";
const inviteToken = "invite-token-for-browser-test-01234567890123456789012345";

test("owner signs in, adds a student to a batch, and invites the parent", async ({ page }) => {
  let loginPayload: unknown;
  let students: Record<string, unknown>[] = [];
  const created: unknown[] = [];

  page.on("request", (request) => {
    if (request.url().endsWith("/auth/login")) loginPayload = request.postDataJSON();
  });

  await mockPortalApi(page, owner, async (route, pathname, method) => {
    if (pathname === "/admin/overview") {
      await json(route, {
        academyName: owner.academyName,
        user: owner,
        timezone: "Asia/Kolkata",
        metrics: {
          activeStudents: students.length,
          pendingStudents: 0,
          activeCoaches: 1,
          activePrograms: 1,
          activeBatches: 1,
          sessionsToday: 0,
          scheduledSessionsToday: 0,
          completedSessionsToday: 0,
          cancelledSessionsToday: 0,
          attendanceToday: {
            expected: 0,
            marked: 0,
            present: 0,
            absent: 0,
            late: 0,
            excused: 0,
            toRecord: 0,
          },
        },
        todaySessions: [],
        recentAttendance: [],
      });
      return true;
    }
    if (pathname === "/academy/catalog") {
      await json(route, {
        disciplines: [{ id: disciplineId, name: "Wushu", isActive: true }],
        programs: [
          {
            id: programId,
            name: "Foundations",
            disciplineId,
            disciplineName: "Wushu",
            isActive: true,
          },
        ],
        batches: [
          {
            id: batchId,
            name: "Morning group",
            programId,
            programName: "Foundations",
            disciplineName: "Wushu",
            capacity: 12,
            activeEnrollmentCount: students.length,
            isActive: true,
          },
        ],
      });
      return true;
    }
    if (pathname === "/students" && method === "GET") {
      await json(route, { students, total: students.length });
      return true;
    }
    if (pathname.startsWith("/students/") && method === "GET") {
      const student = students.find((record) => pathname === `/students/${String(record.id)}`);
      if (!student) return false;
      await json(route, student);
      return true;
    }
    if (pathname === "/students" && method === "POST") {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      created.push(payload);
      const guardian = payload.guardian as Record<string, unknown> | undefined;
      const student = {
        id: "fe230ce7-4985-4d8b-8b6c-379251198424",
        firstName: payload.firstName,
        lastName: payload.lastName,
        status: payload.status,
        createdAt: "2026-10-17T12:00:00.000Z",
        guardians: guardian
          ? [
              {
                id: guardianId,
                name: guardian.name,
                relationship: guardian.relationship,
                email: guardian.email ?? null,
                phone: null,
                hasAccount: false,
                inviteStatus: "not_sent",
              },
            ]
          : [],
        enrollments: payload.batchId
          ? [
              {
                id: "78ee7f03-598d-41d6-99ee-9fa7c26e6e39",
                batchId,
                batchName: "Morning group",
                programName: "Foundations",
                status: "active",
              },
            ]
          : [],
      };
      students = [student];
      await json(route, student, 201);
      return true;
    }
    if (pathname === `/guardians/${guardianId}/invites` && method === "POST") {
      await json(
        route,
        { token: inviteToken, email: "nisha@example.test", expiresAt: "2026-10-24T12:00:00.000Z" },
        201,
      );
      return true;
    }
    return false;
  });

  await signIn(page, owner.email);
  await expect(page.getByRole("heading", { name: "Welcome back, Impact" })).toBeVisible();
  expect(loginPayload).toEqual({
    email: owner.email,
    password: "synthetic-local-password",
    clientType: "web",
  });
  // Tokens and refresh credentials never land in web storage.
  // The only thing kept is where to open next launch (home path and academy name), never a credential.
  const stored = await page.evaluate(() => ({ ...localStorage }));
  expect(Object.keys(stored)).toEqual(["sportdesk.launch"]);
  expect(Object.keys(JSON.parse(stored["sportdesk.launch"] ?? "{}")).sort()).toEqual(["academyName", "home"]);
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]);

  await page.getByRole("link", { name: "Students", exact: true }).first().click();
  await expect(page).toHaveURL(/\/students$/);
  await page.getByRole("button", { name: /Add student/ }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill("Aarav");
  await dialog.getByLabel("Last name").fill("Mehta");
  await dialog.getByLabel("Student status").selectOption("active");
  await dialog.getByLabel("Guardian name").fill("Nisha Mehta");
  await dialog.getByLabel("Guardian email").fill("nisha@example.test");
  await dialog.getByLabel("Initial batch").selectOption(batchId);
  await dialog.getByRole("button", { name: "Create student" }).click();

  await expect(page.getByText("Student added to the academy.")).toBeVisible();
  expect(created).toEqual([
    expect.objectContaining({
      firstName: "Aarav",
      lastName: "Mehta",
      status: "active",
      batchId,
      guardian: { name: "Nisha Mehta", relationship: "Parent", email: "nisha@example.test" },
    }),
  ]);

  // The student's own page is where the parent is invited.
  await page.getByRole("row", { name: /Aarav Mehta/ }).click();
  await expect(page).toHaveURL(/\/students\/fe230ce7-4985-4d8b-8b6c-379251198424$/);
  await expect(page.getByText("Nisha Mehta")).toBeVisible();
  await page.getByRole("button", { name: "Create invite" }).click();
  await expect(page.getByRole("heading", { name: "Parent invite ready" })).toBeVisible();
  // Email isn't set up in this test, so staff are asked to send the link themselves.
  await expect(page.getByText("Send this link to")).toBeVisible();
  await expect(page.getByLabel("Invite link")).toHaveValue(new RegExp(`/invite#code=${inviteToken}$`));
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
});
