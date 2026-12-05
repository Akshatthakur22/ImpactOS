import { expect, test } from "@playwright/test";
import { academyId, json, mockPortalApi, signIn, type MockUser } from "./portal-mocks";

const parent: MockUser = {
  id: "e321f5c1-e5e8-4c17-9df1-271cad62b265",
  academyId,
  email: "asha@example.test",
  displayName: "Asha Mehta",
  role: "parent",
  academyName: "Impact Fit Academy",
  academyTimezone: "Asia/Kolkata",
};

const studentId = "a321f5c1-e5e8-4c17-9df1-271cad62b265";
const noticeId = "0a21f5c1-e5e8-4c17-9df1-271cad62b265";

function charge(overrides: Record<string, unknown>) {
  return {
    studentId,
    studentName: "Aarav Mehta",
    billingPeriod: "December 2026",
    dueDate: "2026-12-10",
    discountPaise: 0,
    discountReason: null,
    currency: "INR",
    paidPaise: 0,
    refundedPaise: 0,
    createdAt: "2026-12-01T04:30:00.000Z",
    payments: [],
    ...overrides,
  };
}

test("parent sees their child, a balance that ignores voided invoices, and reads a notice", async ({
  page,
}) => {
  const reads: string[] = [];
  let readAt: string | null = null;

  await mockPortalApi(page, parent, async (route, pathname, method) => {
    if (pathname === "/parent/me/students") {
      await json(route, {
        students: [
          {
            id: studentId,
            firstName: "Aarav",
            lastName: "Mehta",
            status: "active",
            batchNames: ["Morning group"],
          },
        ],
      });
      return true;
    }
    if (pathname === "/parent/me/profile") {
      await json(route, { displayName: parent.displayName, phone: null });
      return true;
    }
    if (pathname === "/parent/announcements") {
      await json(route, {
        announcements: [
          {
            id: noticeId,
            title: "Holiday schedule",
            body: "No classes on 25 December.",
            batchName: null,
            publishedAt: "2026-12-02T04:30:00.000Z",
            readAt,
          },
        ],
      });
      return true;
    }
    if (pathname === `/parent/announcements/${noticeId}/read` && method === "POST") {
      reads.push(noticeId);
      readAt = new Date().toISOString();
      await json(route, { updated: true });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/schedule`) {
      await json(route, { schedules: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/attendance`) {
      await json(route, { records: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/progress`) {
      await json(route, { entries: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/finance`) {
      await json(route, {
        studentId,
        currency: "INR",
        charges: [
          charge({
            id: "f121f5c1-e5e8-4c17-9df1-271cad62b265",
            invoiceNumber: "INV-0007",
            description: "Monthly training fee",
            amountPaise: 250_000,
            status: "issued",
            balancePaise: 250_000,
          }),
          charge({
            id: "f221f5c1-e5e8-4c17-9df1-271cad62b265",
            invoiceNumber: "INV-0006",
            description: "Duplicate invoice",
            amountPaise: 400_000,
            status: "voided",
            balancePaise: 400_000,
          }),
        ],
      });
      return true;
    }
    return false;
  });

  await signIn(page, parent.email);
  await expect(page).toHaveURL(/\/parent$/);
  await expect(page.getByRole("heading", { name: "Hi, Asha" })).toBeVisible();
  await expect(page.getByText("Here’s Aarav’s week at Impact Fit Academy.")).toBeVisible();
  // The voided invoice is not part of what the family owes.
  await expect(page.getByText("₹2,500 due")).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Payments" })
    .click();
  await expect(page.getByRole("heading", { name: "Payments" })).toBeVisible();
  await expect(page.getByText("INV-0007")).toBeVisible();
  // Only the issued invoice counts towards the balance; the voided one does not.
  await expect(page.getByText("Balance due").locator("..")).toContainText("₹2,500");
  await expect(page.getByText("Balance due").locator("..")).not.toContainText("₹6,500");

  await page.getByRole("link", { name: /Academy notices, 1 unread/ }).click();
  await expect(page.getByRole("heading", { name: "Holiday schedule" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByRole("button", { name: "Mark as read" })).toHaveCount(0);
  expect(reads).toEqual([noticeId]);

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Profile" })
    .click();
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeVisible();

  // A parent is sent back to their own app if they open a coach address.
  await page.goto("/coach/classes");
  await expect(page).toHaveURL(/\/parent$/);
});

test("parent withdraws consent, which hides attendance, and can give it again", async ({
  page,
}) => {
  let consentStatus: "granted" | "revoked" = "granted";
  const consentCalls: unknown[] = [];
  let attendanceReadsWhileWithdrawn = 0;
  const record = (status: "granted" | "revoked", revokedAt: string | null, id: string) => ({
    id,
    studentId,
    studentName: "Aarav Mehta",
    policyVersion: "2026.1",
    consentType: "student_data_processing",
    status,
    grantedAt: "2026-11-01T04:30:00.000Z",
    revokedAt,
  });
  let consents = [record("granted", null, "c121f5c1-e5e8-4c17-9df1-271cad62b265")];

  page.on("dialog", (dialog) => void dialog.accept());
  await mockPortalApi(page, parent, async (route, pathname, method) => {
    if (pathname === "/parent/me/students") {
      await json(route, {
        students: [
          {
            id: studentId,
            firstName: "Aarav",
            lastName: "Mehta",
            status: "active",
            batchNames: ["Morning group"],
            consentStatus,
          },
        ],
      });
      return true;
    }
    if (pathname === "/parent/me/consents") {
      await json(route, { consents });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/consent/withdraw` && method === "POST") {
      consentCalls.push("withdraw");
      consentStatus = "revoked";
      consents = [record("revoked", new Date().toISOString(), consents[0]!.id)];
      await json(route, { revoked: true });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/consent` && method === "POST") {
      consentCalls.push(route.request().postDataJSON());
      consentStatus = "granted";
      consents = [record("granted", null, "c221f5c1-e5e8-4c17-9df1-271cad62b265"), ...consents];
      await json(route, { granted: true });
      return true;
    }
    if (pathname === "/parent/me/profile") {
      await json(route, { displayName: parent.displayName, phone: null });
      return true;
    }
    if (pathname === "/parent/announcements") {
      await json(route, { announcements: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/schedule`) {
      await json(route, { schedules: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/attendance`) {
      if (consentStatus !== "granted") attendanceReadsWhileWithdrawn += 1;
      await json(route, { records: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/progress`) {
      await json(route, { entries: [] });
      return true;
    }
    if (pathname === `/parent/students/${studentId}/finance`) {
      await json(route, { studentId, currency: "INR", charges: [] });
      return true;
    }
    return false;
  });

  await signIn(page, parent.email);
  await expect(page).toHaveURL(/\/parent$/);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Profile" })
    .click();
  await page.getByRole("link", { name: /Privacy and consent/ }).click();
  await expect(page.getByRole("heading", { name: "Privacy and consent" })).toBeVisible();
  await expect(page.getByText("Consent given")).toBeVisible();

  await page.getByRole("button", { name: "Withdraw consent" }).click();
  await expect(page.getByRole("button", { name: "Give consent" })).toBeVisible();

  // Attendance is hidden, and the app no longer asks for it.
  await page.goto("/parent/attendance");
  await expect(page.getByText("You withdrew consent for Aarav")).toBeVisible();
  expect(attendanceReadsWhileWithdrawn).toBe(0);

  await page.getByRole("link", { name: "Review consent" }).click();
  await expect(page).toHaveURL(/\/parent\/profile\/privacy$/);
  // Consent needs the box ticked first.
  await page.getByRole("button", { name: "Give consent" }).click();
  await expect(page.getByText("Tick the box to confirm before giving consent.")).toBeVisible();
  await page.getByRole("checkbox", { name: /consent/i }).check();
  await page.getByRole("button", { name: "Give consent" }).click();
  await expect(page.getByRole("button", { name: "Withdraw consent" })).toBeVisible();
  expect(consentCalls).toEqual(["withdraw", { policyVersion: "2026.1", accepted: true }]);
});
