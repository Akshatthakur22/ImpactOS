import { expect, test } from "@playwright/test";
import { academyId, json, mockPortalApi, signIn, type MockUser } from "./portal-mocks";

const coach: MockUser = {
  id: "c221f5c1-e5e8-4c17-9df1-271cad62b265",
  academyId,
  email: "priya@impactfit.example",
  displayName: "Priya Coach",
  role: "coach",
  academyName: "Impact Fit Academy",
  academyTimezone: "Asia/Kolkata",
};

const sessionId = "5e221f5c-e5e8-4c17-9df1-271cad62b265";
const batchId = "b221f5c1-e5e8-4c17-9df1-271cad62b265";
const aarav = "a221f5c1-e5e8-4c17-9df1-271cad62b265";
const mira = "d221f5c1-e5e8-4c17-9df1-271cad62b265";

test("coach records attendance, including while offline, and it syncs on reconnect", async ({
  page,
  context,
}) => {
  const now = Date.now();
  const session = {
    id: sessionId,
    batchId,
    scheduleId: null,
    batchName: "Morning group",
    branchName: "Main hall",
    startsAt: new Date(now - 10 * 60_000).toISOString(),
    endsAt: new Date(now + 50 * 60_000).toISOString(),
    venue: "Court 2",
    status: "scheduled",
    coachCheckedInAt: new Date(now - 12 * 60_000).toISOString(),
    coachCheckedOutAt: null,
  };
  const saves: unknown[] = [];
  let offline = false;

  await mockPortalApi(page, coach, async (route, pathname, method) => {
    if (pathname === "/coach/me/sessions") {
      await json(route, { sessions: [session] });
      return true;
    }
    if (pathname === "/coach/announcements") {
      await json(route, { announcements: [] });
      return true;
    }
    if (pathname === "/coach/me/students") {
      await json(route, {
        students: [
          { studentId: aarav, studentName: "Aarav Mehta", batches: [{ id: batchId, name: "Morning group" }] },
          { studentId: mira, studentName: "Mira Shah", batches: [{ id: batchId, name: "Morning group" }] },
        ],
      });
      return true;
    }
    if (pathname === `/coach/sessions/${sessionId}/roster`) {
      await json(route, {
        session,
        students: [
          { studentId: aarav, studentName: "Aarav Mehta", status: null },
          { studentId: mira, studentName: "Mira Shah", status: null },
        ],
      });
      return true;
    }
    if (pathname === `/coach/sessions/${sessionId}/progress`) {
      await json(route, { entries: [] });
      return true;
    }
    if (pathname === `/coach/sessions/${sessionId}/attendance` && method === "PUT") {
      // Requests made while "offline" never reach the API.
      if (offline) {
        await route.abort("internetdisconnected");
        return true;
      }
      saves.push(route.request().postDataJSON());
      await json(route, { records: [] });
      return true;
    }
    return false;
  });

  await signIn(page, coach.email);
  await expect(page).toHaveURL(/\/coach$/);
  await expect(page.getByRole("heading", { name: "Hello, Priya" })).toBeVisible();
  // Tokens and refresh credentials never land in web storage.
  // The only thing kept is where to open next launch (home path and academy name), never a credential.
  const stored = await page.evaluate(() => ({ ...localStorage }));
  expect(Object.keys(stored)).toEqual(["sportdesk.launch"]);
  expect(Object.keys(JSON.parse(stored["sportdesk.launch"] ?? "{}")).sort()).toEqual(["academyName", "home"]);

  await page.getByRole("link", { name: /Morning group/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/coach/classes/${sessionId}$`));
  await expect(page.getByRole("group", { name: "Mira Shah" })).toBeVisible();
  // Nothing is saved yet: students show as present, and Save is available straight away.
  await expect(page.getByRole("button", { name: "Save attendance" })).toBeEnabled();

  // Online save.
  await page.getByRole("group", { name: "Mira Shah" }).getByText("Absent").click();
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText("Attendance saved.")).toBeVisible();
  expect(saves).toEqual([
    {
      records: [
        { studentId: aarav, status: "present" },
        { studentId: mira, status: "absent" },
      ],
    },
  ]);

  // Offline save is kept on the device…
  offline = true;
  await context.setOffline(true);
  await page.getByRole("group", { name: "Aarav Mehta" }).getByText("Late").click();
  await page.getByRole("button", { name: "Save attendance" }).click();
  await expect(page.getByText(/attendance was saved on this device/)).toBeVisible();
  expect(saves).toHaveLength(1);

  // …and sent when the connection returns.
  offline = false;
  await context.setOffline(false);
  await expect.poll(() => saves.length).toBe(2);
  expect(saves[1]).toEqual({
    records: [
      { studentId: aarav, status: "late" },
      { studentId: mira, status: "absent" },
    ],
  });
  await expect(page.getByText("Saved offline")).toHaveCount(0);
});

test("a coach can’t open the parent app", async ({ page }) => {
  await mockPortalApi(page, coach, async (route, pathname) => {
    if (pathname === "/coach/me/sessions") {
      await json(route, { sessions: [] });
      return true;
    }
    if (pathname === "/coach/announcements") {
      await json(route, { announcements: [] });
      return true;
    }
    if (pathname === "/coach/me/students") {
      await json(route, { students: [] });
      return true;
    }
    return false;
  });
  await signIn(page, coach.email);
  await expect(page).toHaveURL(/\/coach$/);
  await page.goto("/parent/payments");
  await expect(page).toHaveURL(/\/coach$/);
});
