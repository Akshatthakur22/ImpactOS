import { expect, test, type Page } from "@playwright/test";
// The app-open intro (components/brand/launch-intro.tsx): only in the installed app, once per launch.
import { academyId, json, mockPortalApi, type MockUser } from "./portal-mocks";

const coach: MockUser = { academyId, academyName: "Impact Fit Academy", academyTimezone: "Asia/Kolkata", id: "c221f5c1-e5e8-4c17-9df1-271cad62b265", email: "priya@x.example", displayName: "Priya Coach", role: "coach" };

async function asInstalledApp(page: Page, extra: Record<string, boolean> = {}) {
  await page.addInitScript((overrides) => {
    const real = window.matchMedia.bind(window);
    const fake: Record<string, boolean> = { "(display-mode: standalone)": true, ...overrides };
    window.matchMedia = (q: string) => (q in fake ? ({ matches: fake[q], media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } as unknown as MediaQueryList) : real(q));
  }, extra);
}
async function signedInCoach(page: Page) {
  // Returning user: the session refresh succeeds and the launch memory points at /coach.
  await mockPortalApi(page, coach, async (route, pathname) => {
    if (pathname === "/coach/me/sessions") { await json(route, { sessions: [] }); return true; }
    if (pathname === "/coach/announcements") { await json(route, { announcements: [] }); return true; }
    return false;
  });
  await page.route(/\/auth\/refresh/, async (route) => json(route, { accessToken: "synthetic", expiresAt: new Date(Date.now() + 9e5).toISOString(), user: coach }));
  await page.addInitScript(() => localStorage.setItem("sportdesk.launch", JSON.stringify({ home: "/coach", academyName: "Impact Fit Academy" })));
}
const launching = (page: Page) => page.evaluate(() => document.documentElement.hasAttribute("data-launch"));

test("installed app: intro plays once per launch, on the workspace", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await asInstalledApp(page);
  await signedInCoach(page);
  await page.goto("/");
  await page.waitForURL(/\/coach$/);
  // The intro covers the workspace on open, then removes itself without waiting for the app.
  expect(await launching(page)).toBe(true);
  await expect.poll(() => launching(page), { timeout: 3000 }).toBe(false);
  await expect(page.getByRole("heading", { name: "Hello, Priya" })).toBeVisible();
  // A reload in the same launch (an app update, for example) does not replay it.
  await page.reload();
  expect(await launching(page)).toBe(false);
  expect(errors.filter((e) => /hydrat|did not match/i.test(e))).toEqual([]);
});

test("browser tab: no intro", async ({ page }) => {
  await signedInCoach(page);
  await page.goto("/coach");
  expect(await launching(page)).toBe(false);
});

test("reduce motion: no intro", async ({ page }) => {
  await asInstalledApp(page, { "(prefers-reduced-motion: reduce)": true });
  await signedInCoach(page);
  await page.goto("/coach");
  expect(await launching(page)).toBe(false);
});

test("first open, signed out: intro plays on the start page", async ({ page }) => {
  await asInstalledApp(page);
  await mockPortalApi(page, coach, async () => false);
  await page.goto("/");
  expect(await launching(page)).toBe(true);
});
