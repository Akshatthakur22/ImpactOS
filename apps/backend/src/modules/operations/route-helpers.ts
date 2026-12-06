import type { Request } from "express";
import { z } from "zod";
import type { SportDeskAuthService } from "../auth/auth.service.js";
import { AuthError } from "../auth/auth.service.js";
import { authenticatedUser } from "../auth/authorization.js";
import type { SportDeskPushService } from "../push/push.service.js";
import { OperationsError, type SportDeskOperationsService } from "./operations.service.js";

/** What every operations router needs. */
export type OperationsRouterOptions = {
  auth: SportDeskAuthService;
  operations: SportDeskOperationsService;
  push?: SportDeskPushService;
};

const DAY_MS = 86_400_000;

/** A record id from the URL. A malformed id is a 400, never a database error. */
export function idParam(value: string | undefined) {
  return z.string().uuid().parse(value);
}

export async function coachFromRequest(request: Request, auth: SportDeskAuthService) {
  const user = await authenticatedUser(request, auth);
  if (user.role !== "coach") {
    throw new AuthError(403, "FORBIDDEN", "Coach access is required for this operation.");
  }
  return user;
}

/** An optional date in the query string; anything unreadable falls back to the default. */
export function dateQuery(value: unknown, fallback: Date) {
  if (typeof value !== "string") return fallback;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

function readRange(
  request: Request,
  defaults: { from: Date; to: Date },
  maxDays: number,
  message: string,
) {
  const from =
    typeof request.query.from === "string" ? new Date(request.query.from) : defaults.from;
  const to = typeof request.query.to === "string" ? new Date(request.query.to) : defaults.to;
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from > to ||
    to.getTime() - from.getTime() > maxDays * DAY_MS
  ) {
    throw new OperationsError(400, "INVALID_DATE_RANGE", message);
  }
  return { from, to };
}

/** Attendance records: the last 30 days by default, at most a year. */
export function attendanceRange(request: Request) {
  const now = new Date();
  return readRange(
    request,
    { from: new Date(now.getTime() - 30 * DAY_MS), to: now },
    366,
    "Use a valid attendance date range no longer than one year.",
  );
}

/** Classes (sessions): a week back to 60 days ahead by default, at most 90 days. */
export function sessionRange(request: Request) {
  const now = new Date();
  return readRange(
    request,
    { from: new Date(now.getTime() - 7 * DAY_MS), to: new Date(now.getTime() + 60 * DAY_MS) },
    90,
    "Use a valid session date range of no more than 90 days.",
  );
}
