import { Router, type Response } from "express";
import {
  ChangePasswordRequestSchema,
  LoginRequestSchema,
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  RefreshRequestSchema,
} from "@sportdesk/contracts";
import type { SportDeskAuthService } from "./auth.service.js";
import { AuthError } from "./auth.service.js";
import { authenticatedUser } from "./authorization.js";
import type { SportDeskPasswordResetService } from "./password-reset.service.js";

export const REFRESH_COOKIE = "sportdesk_refresh";

type AuthRouterOptions = {
  auth: SportDeskAuthService;
  passwordReset?: SportDeskPasswordResetService | undefined;
  webOrigin: string;
  secureCookies: boolean;
  sessionTtlDays: number;
};

function checkWebOrigin(origin: string | undefined, expected: string): void {
  if (origin !== expected) {
    throw new AuthError(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
  }
}

function setRefreshCookie(response: Response, token: string, options: AuthRouterOptions) {
  response.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: options.secureCookies,
    sameSite: "lax",
    path: "/api/v1/auth",
    maxAge: options.sessionTtlDays * 86_400_000,
  });
}

function clearRefreshCookie(response: Response, options: AuthRouterOptions) {
  response.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: options.secureCookies,
    sameSite: "lax",
    path: "/api/v1/auth",
  });
}

/** The response body never carries the refresh token; it only travels in the HttpOnly cookie. */
function publicAuthData(result: Awaited<ReturnType<SportDeskAuthService["login"]>>) {
  return { accessToken: result.accessToken, expiresAt: result.expiresAt, user: result.user };
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const router = Router();

  router.post("/login", async (request, response) => {
    const input = LoginRequestSchema.parse(request.body);
    checkWebOrigin(request.get("origin"), options.webOrigin);

    const result = await options.auth.login(input);
    setRefreshCookie(response, result.refreshToken, options);
    response.status(200).json({ data: publicAuthData(result) });
  });

  router.post("/refresh", async (request, response) => {
    RefreshRequestSchema.parse(request.body);
    checkWebOrigin(request.get("origin"), options.webOrigin);
    const refreshToken: unknown = request.cookies?.[REFRESH_COOKIE];
    if (typeof refreshToken !== "string" || !refreshToken) {
      throw new AuthError(401, "INVALID_SESSION", "Session is invalid or expired.");
    }

    const result = await options.auth.refresh(refreshToken);
    setRefreshCookie(response, result.refreshToken, options);
    response.status(200).json({ data: publicAuthData(result) });
  });

  router.post("/logout", async (request, response) => {
    if (request.body?.clientType !== "web") {
      throw new AuthError(400, "INVALID_REQUEST", "A valid clientType is required.");
    }
    checkWebOrigin(request.get("origin"), options.webOrigin);
    const refreshToken: unknown = request.cookies?.[REFRESH_COOKIE];
    await options.auth.logout(typeof refreshToken === "string" ? refreshToken : undefined);
    clearRefreshCookie(response, options);
    response.status(204).end();
  });

  router.get("/me", async (request, response) => {
    const user = await authenticatedUser(request, options.auth);
    response.status(200).json({ data: user });
  });

  router.post("/password/change", async (request, response) => {
    const user = await authenticatedUser(request, options.auth);
    const input = ChangePasswordRequestSchema.parse(request.body);
    response.status(200).json({ data: await options.auth.changePassword(user.id, input.currentPassword, input.newPassword) });
  });

  const passwordReset = options.passwordReset;
  if (passwordReset) {
    router.post("/password-reset/request", async (request, response) => {
      const { email } = PasswordResetRequestSchema.parse(request.body);
      response.status(200).json({ data: await passwordReset.requestPasswordReset(email) });
    });

    router.post("/password-reset/confirm", async (request, response) => {
      const { token, password } = PasswordResetConfirmSchema.parse(request.body);
      response.status(200).json({ data: await passwordReset.resetPassword(token, password) });
    });
  }

  return router;
}
