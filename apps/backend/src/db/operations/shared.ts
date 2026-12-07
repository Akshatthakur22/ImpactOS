import { and, eq } from "drizzle-orm";
import type { Database } from "../client.js";
import { trainingSessions } from "../schema.js";

/** Shared by the operations queries (branches, coaches, schedules, attendance, coach app). */

export class OperationsRepositoryError extends Error {
  constructor(
    readonly code:
      | "RELATED_RECORD_NOT_FOUND"
      | "COACH_NOT_FOUND"
      | "COACH_HAS_ASSIGNMENTS"
      | "COACH_HAS_HISTORY"
      | "COACH_NOT_ASSIGNED"
      | "SESSION_CLOSED"
      | "ATTENDANCE_INCOMPLETE"
      | "INVALID_ATTENDANCE"
      | "SESSION_NOT_RESCHEDULABLE"
      | "SESSION_NOT_OPEN"
      | "SESSION_NOT_STARTED"
      | "COACH_NOT_CHECKED_IN"
      | "BRANCH_LOCATION_NOT_CONFIGURED"
      | "COACH_OUTSIDE_GEOFENCE",
    readonly geofence?: { distanceMeters: number; radiusMeters: number },
  ) {
    super(code);
    this.name = "OperationsRepositoryError";
  }
}

export type AcademyContext = { academyId: string; createdBy: string };

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Locks one class row for the rest of the transaction. Check-in, attendance saves and completion
 * all take this lock first, so they run one after another for the same class and each sees what
 * the previous one committed.
 */
export async function lockSession(tx: Transaction, academyId: string, sessionId: string) {
  await tx
    .select({ id: trainingSessions.id })
    .from(trainingSessions)
    .where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.academyId, academyId)))
    .for("update")
    .limit(1);
}

export function distanceInMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const earthRadius = 6_371_000;
  const deltaLatitude = radians(lat2 - lat1);
  const deltaLongitude = radians(lon2 - lon1);
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
