import type { Page, Route } from "@playwright/test";

export const academyId = "1121f5c1-e5e8-4c17-9df1-271cad62b265";

export type MockUser = {
  id: string;
  academyId: string;
  email: string;
  displayName: string;
  role: "owner" | "staff" | "coach" | "parent";
  academyName: string;
  academyTimezone?: string;
};

function corsHeaders(origin = "http://127.0.0.1:3200") {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": "Content-Type,Authorization",
    "content-type": "application/json",
  };
}

function originOf(route: Route) {
  return route.request().headers()["origin"] ?? "http://127.0.0.1:3200";
}

export async function json(route: Route, data: unknown, status = 200) {
  await route.fulfill({ status, headers: corsHeaders(originOf(route)), body: JSON.stringify({ data }) });
}

/**
 * Mock the Sport Desk API for one signed-in role. `handle` answers everything except auth and CORS
 * preflight; return false to fall through to a 404.
 */
export async function mockPortalApi(
  page: Page,
  user: MockUser,
  handle: (route: Route, pathname: string, method: string) => Promise<boolean>,
) {
  let signedIn = false;
  const authData = () => ({
    accessToken: `synthetic-access-token-${user.role}`,
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    user,
  });

  // Match the API on any host so the tests also work when NEXT_PUBLIC_API_URL is overridden.
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const headers = corsHeaders(originOf(route));
    const pathname = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    const method = request.method();
    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (pathname === "/auth/refresh") {
      if (signedIn) await json(route, authData());
      else {
        await route.fulfill({
          status: 401,
          headers,
          body: JSON.stringify({
            error: { code: "INVALID_SESSION", message: "Session is invalid or expired." },
          }),
        });
      }
      return;
    }
    if (pathname === "/auth/login") {
      signedIn = true;
      await route.fulfill({
        status: 200,
        headers: {
          ...headers,
          "set-cookie":
            "sportdesk_refresh=synthetic-refresh-token; HttpOnly; SameSite=Lax; Path=/api/v1/auth",
        },
        body: JSON.stringify({ data: authData() }),
      });
      return;
    }
    if (pathname === "/auth/logout") {
      signedIn = false;
      await json(route, { loggedOut: true });
      return;
    }
    if (await handle(route, pathname, method)) return;
    await route.fulfill({
      status: 404,
      headers,
      body: JSON.stringify({ error: { code: "NOT_FOUND", message: `No mock for ${method} ${pathname}` } }),
    });
  });
}

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("synthetic-local-password");
  await page.getByRole("button", { name: "Sign in" }).click();
}
