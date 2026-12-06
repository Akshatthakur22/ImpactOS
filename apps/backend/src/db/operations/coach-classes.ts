import {
  and,
  asc,
  eq,
  gte,
  isNotNull,
  isNull,
  lte,
  or,
} from "drizzle-orm";
import type { Database } from "../client.js";
import {
  academyBranches,
  attendanceCorrections,
  attendanceRecords,
  batchCoaches,
  batchSchedules,
  batches,
  coachProfiles,
  coachSessionPresence,
  enrollments,
  students,
  trainingSessions,
  users,
} from "../schema.js";
import { OperationsRepositoryError, lockSession, distanceInMeters, type Transaction } from "./shared.js";

/** The coach app: today's classes, roster, check-in and check-out, attendance, and finishing a class. */
export function createCoachClassQueries(db: Database) {
  return {
    async listCoachSessions(academyId: string, userId: string, from: Date, to: Date) {
      return db
        .select({
          id: trainingSessions.id,
          batchId: batches.id,
          batchName: batches.name,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          venue: trainingSessions.venue,
          branchName: academyBranches.name,
          status: trainingSessions.status,
          coachCheckedInAt: coachSessionPresence.checkedInAt,
          coachCheckedOutAt: coachSessionPresence.checkedOutAt,
        })
        .from(trainingSessions)
        .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
        .leftJoin(batchSchedules, eq(trainingSessions.scheduleId, batchSchedules.id))
        .leftJoin(
          academyBranches,
          and(
            eq(trainingSessions.branchId, academyBranches.id),
            eq(trainingSessions.academyId, academyBranches.academyId),
          ),
        )
        .innerJoin(batchCoaches, eq(batchCoaches.batchId, batches.id))
        .innerJoin(coachProfiles, eq(batchCoaches.coachId, coachProfiles.id))
        .leftJoin(
          coachSessionPresence,
          and(
            eq(coachSessionPresence.sessionId, trainingSessions.id),
            eq(coachSessionPresence.coachId, coachProfiles.userId),
          ),
        )
        .where(
          and(
            eq(trainingSessions.academyId, academyId),
            eq(coachProfiles.userId, userId),
            eq(coachProfiles.status, "active"),
            gte(trainingSessions.startsAt, from),
            lte(trainingSessions.startsAt, to),
          ),
        )
        .orderBy(asc(trainingSessions.startsAt));
    },

    async listCoachStudents(academyId: string, userId: string) {
      const rows = await db
        .select({
          studentId: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          batchId: batches.id,
          batchName: batches.name,
        })
        .from(coachProfiles)
        .innerJoin(batchCoaches, eq(batchCoaches.coachId, coachProfiles.id))
        .innerJoin(batches, eq(batchCoaches.batchId, batches.id))
        .innerJoin(
          enrollments,
          and(eq(enrollments.batchId, batches.id), eq(enrollments.academyId, batches.academyId)),
        )
        .innerJoin(
          students,
          and(
            eq(students.id, enrollments.studentId),
            eq(students.academyId, enrollments.academyId),
          ),
        )
        .where(
          and(
            eq(coachProfiles.academyId, academyId),
            eq(coachProfiles.userId, userId),
            eq(coachProfiles.status, "active"),
            eq(batches.isActive, true),
            eq(enrollments.status, "active"),
            eq(students.status, "active"),
          ),
        )
        .orderBy(asc(students.lastName), asc(students.firstName), asc(batches.name));

      const result = new Map<
        string,
        { studentId: string; studentName: string; batches: { id: string; name: string }[] }
      >();
      for (const row of rows) {
        const student = result.get(row.studentId) ?? {
          studentId: row.studentId,
          studentName: `${row.firstName} ${row.lastName}`,
          batches: [],
        };
        if (!student.batches.some((batch) => batch.id === row.batchId)) {
          student.batches.push({ id: row.batchId, name: row.batchName });
        }
        result.set(row.studentId, student);
      }
      return [...result.values()];
    },

    async updateCoachSelfProfile(academyId: string, userId: string, displayName: string) {
      const [activeCoach] = await db
        .select({ id: coachProfiles.id })
        .from(coachProfiles)
        .where(
          and(
            eq(coachProfiles.academyId, academyId),
            eq(coachProfiles.userId, userId),
            eq(coachProfiles.status, "active"),
          ),
        )
        .limit(1);
      if (!activeCoach) return null;
      const [updated] = await db
        .update(users)
        .set({ displayName, updatedAt: new Date() })
        .where(and(eq(users.id, userId), eq(users.academyId, academyId), eq(users.role, "coach")))
        .returning({ id: users.id, displayName: users.displayName, email: users.email });
      return updated ?? null;
    },

    async getSessionRoster(
      academyId: string,
      sessionId: string,
      userId: string,
      executor: Database | Transaction = db,
    ) {
      const [session] = await executor
        .select({
          id: trainingSessions.id,
          batchId: batches.id,
          batchName: batches.name,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          venue: trainingSessions.venue,
          branchName: academyBranches.name,
          status: trainingSessions.status,
          coachCheckedInAt: coachSessionPresence.checkedInAt,
          coachCheckedOutAt: coachSessionPresence.checkedOutAt,
        })
        .from(trainingSessions)
        .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
        .leftJoin(batchSchedules, eq(trainingSessions.scheduleId, batchSchedules.id))
        .leftJoin(
          academyBranches,
          and(
            eq(trainingSessions.branchId, academyBranches.id),
            eq(trainingSessions.academyId, academyBranches.academyId),
          ),
        )
        .innerJoin(batchCoaches, eq(batchCoaches.batchId, batches.id))
        .innerJoin(coachProfiles, eq(batchCoaches.coachId, coachProfiles.id))
        .leftJoin(
          coachSessionPresence,
          and(
            eq(coachSessionPresence.sessionId, trainingSessions.id),
            eq(coachSessionPresence.coachId, coachProfiles.userId),
          ),
        )
        .where(
          and(
            eq(trainingSessions.id, sessionId),
            eq(trainingSessions.academyId, academyId),
            eq(coachProfiles.userId, userId),
            eq(coachProfiles.status, "active"),
          ),
        )
        .limit(1);
      if (!session) throw new OperationsRepositoryError("COACH_NOT_ASSIGNED");
      const studentsRows = await executor
        .select({
          studentId: students.id,
          studentName: students.firstName,
          lastName: students.lastName,
          status: attendanceRecords.status,
        })
        .from(students)
        .leftJoin(
          enrollments,
          and(
            eq(enrollments.studentId, students.id),
            eq(enrollments.academyId, academyId),
            eq(enrollments.batchId, session.batchId),
            eq(enrollments.status, "active"),
            eq(students.status, "active"),
          ),
        )
        .leftJoin(
          attendanceRecords,
          and(
            eq(attendanceRecords.studentId, students.id),
            eq(attendanceRecords.sessionId, sessionId),
          ),
        )
        .where(
          and(
            eq(students.academyId, academyId),
            session.status === "completed"
              ? isNotNull(attendanceRecords.id)
              : or(isNotNull(enrollments.id), isNotNull(attendanceRecords.id)),
          ),
        )
        .orderBy(asc(students.lastName), asc(students.firstName));
      return {
        session,
        students: studentsRows.map((student) => ({
          studentId: student.studentId,
          studentName: `${student.studentName} ${student.lastName}`,
          status: student.status,
        })),
      };
    },

    async recordCoachCheckIn(input: {
      academyId: string;
      sessionId: string;
      userId: string;
      now: Date;
      latitude: number;
      longitude: number;
      accuracyMeters: number;
    }) {
      return db.transaction(async (tx) => {
        const [session] = await tx
          .select({
            startsAt: trainingSessions.startsAt,
            status: trainingSessions.status,
            scheduleId: trainingSessions.scheduleId,
            geofenceLatitude: academyBranches.geofenceLatitude,
            geofenceLongitude: academyBranches.geofenceLongitude,
            geofenceRadiusMeters: academyBranches.geofenceRadiusMeters,
          })
          .from(trainingSessions)
          .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
          .leftJoin(batchSchedules, eq(trainingSessions.scheduleId, batchSchedules.id))
          .leftJoin(
            academyBranches,
            and(
              eq(trainingSessions.branchId, academyBranches.id),
              eq(trainingSessions.academyId, academyBranches.academyId),
            ),
          )
          .innerJoin(
            batchCoaches,
            and(eq(batchCoaches.batchId, batches.id), eq(batchCoaches.academyId, input.academyId)),
          )
          .innerJoin(
            coachProfiles,
            and(
              eq(coachProfiles.id, batchCoaches.coachId),
              eq(coachProfiles.academyId, input.academyId),
              eq(coachProfiles.status, "active"),
            ),
          )
          .where(
            and(
              eq(trainingSessions.id, input.sessionId),
              eq(trainingSessions.academyId, input.academyId),
              eq(coachProfiles.userId, input.userId),
            ),
          )
          .for("update", { of: trainingSessions })
          .limit(1);
        if (!session) throw new OperationsRepositoryError("COACH_NOT_ASSIGNED");
        if (session.status !== "scheduled") throw new OperationsRepositoryError("SESSION_CLOSED");
        if (session.geofenceLatitude === null || session.geofenceLongitude === null)
          throw new OperationsRepositoryError("BRANCH_LOCATION_NOT_CONFIGURED");
        const distanceMeters = distanceInMeters(
          input.latitude,
          input.longitude,
          session.geofenceLatitude,
          session.geofenceLongitude,
        );
        if (distanceMeters > (session.geofenceRadiusMeters ?? 150) + 10)
          throw new OperationsRepositoryError("COACH_OUTSIDE_GEOFENCE");
        // Coaches can check in during the 15 minutes before a scheduled class.
        if (input.now.getTime() < session.startsAt.getTime() - 15 * 60_000) {
          throw new OperationsRepositoryError("SESSION_NOT_OPEN");
        }
        const [existing] = await tx
          .select({
            checkedInAt: coachSessionPresence.checkedInAt,
            checkedOutAt: coachSessionPresence.checkedOutAt,
            checkedInDistanceMeters: coachSessionPresence.checkedInDistanceMeters,
          })
          .from(coachSessionPresence)
          .where(
            and(
              eq(coachSessionPresence.academyId, input.academyId),
              eq(coachSessionPresence.sessionId, input.sessionId),
              eq(coachSessionPresence.coachId, input.userId),
            ),
          )
          .limit(1);
        if (existing) return existing;
        const [presence] = await tx
          .insert(coachSessionPresence)
          .values({
            academyId: input.academyId,
            sessionId: input.sessionId,
            coachId: input.userId,
            checkedInAt: input.now,
            checkedInLatitude: input.latitude,
            checkedInLongitude: input.longitude,
            checkedInAccuracyMeters: input.accuracyMeters,
            checkedInDistanceMeters: Math.round(distanceMeters),
          })
          .returning({
            checkedInAt: coachSessionPresence.checkedInAt,
            checkedOutAt: coachSessionPresence.checkedOutAt,
            checkedInDistanceMeters: coachSessionPresence.checkedInDistanceMeters,
          });
        if (!presence) throw new Error("Coach check-in insert returned no record.");
        return presence;
      });
    },

    async recordCoachCheckOut(input: {
      academyId: string;
      sessionId: string;
      userId: string;
      now: Date;
    }) {
      return db.transaction(async (tx) => {
        const [session] = await tx
          .select({ startsAt: trainingSessions.startsAt, status: trainingSessions.status })
          .from(trainingSessions)
          .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
          .innerJoin(
            batchCoaches,
            and(eq(batchCoaches.batchId, batches.id), eq(batchCoaches.academyId, input.academyId)),
          )
          .innerJoin(
            coachProfiles,
            and(
              eq(coachProfiles.id, batchCoaches.coachId),
              eq(coachProfiles.academyId, input.academyId),
              eq(coachProfiles.status, "active"),
            ),
          )
          .where(
            and(
              eq(trainingSessions.id, input.sessionId),
              eq(trainingSessions.academyId, input.academyId),
              eq(coachProfiles.userId, input.userId),
            ),
          )
          .for("update", { of: trainingSessions })
          .limit(1);
        if (!session) throw new OperationsRepositoryError("COACH_NOT_ASSIGNED");
        if (session.status !== "scheduled") throw new OperationsRepositoryError("SESSION_CLOSED");
        if (input.now < session.startsAt)
          throw new OperationsRepositoryError("SESSION_NOT_STARTED");
        const [existing] = await tx
          .select({
            checkedInAt: coachSessionPresence.checkedInAt,
            checkedOutAt: coachSessionPresence.checkedOutAt,
          })
          .from(coachSessionPresence)
          .where(
            and(
              eq(coachSessionPresence.academyId, input.academyId),
              eq(coachSessionPresence.sessionId, input.sessionId),
              eq(coachSessionPresence.coachId, input.userId),
            ),
          )
          .for("update")
          .limit(1);
        if (!existing) throw new OperationsRepositoryError("COACH_NOT_CHECKED_IN");
        if (existing.checkedOutAt) return existing;
        const [presence] = await tx
          .update(coachSessionPresence)
          .set({ checkedOutAt: input.now })
          .where(
            and(
              eq(coachSessionPresence.academyId, input.academyId),
              eq(coachSessionPresence.sessionId, input.sessionId),
              eq(coachSessionPresence.coachId, input.userId),
            ),
          )
          .returning({
            checkedInAt: coachSessionPresence.checkedInAt,
            checkedOutAt: coachSessionPresence.checkedOutAt,
          });
        if (!presence) throw new Error("Coach check-out update returned no record.");
        return presence;
      });
    },

    async recordAttendance(input: {
      academyId: string;
      sessionId: string;
      userId: string;
      now: Date;
      records: { studentId: string; status: "present" | "absent" | "late" | "excused" }[];
    }) {
      return db.transaction(async (tx) => {
        await lockSession(tx, input.academyId, input.sessionId);
        const roster = await this.getSessionRoster(
          input.academyId,
          input.sessionId,
          input.userId,
          tx,
        );
        if (roster.session.status !== "scheduled")
          throw new OperationsRepositoryError("SESSION_CLOSED");
        if (input.now < roster.session.startsAt)
          throw new OperationsRepositoryError("SESSION_NOT_STARTED");
        if (!roster.session.coachCheckedInAt)
          throw new OperationsRepositoryError("COACH_NOT_CHECKED_IN");
        const allowedStudents = new Set(roster.students.map((student) => student.studentId));
        if (input.records.some((record) => !allowedStudents.has(record.studentId))) {
          throw new OperationsRepositoryError("INVALID_ATTENDANCE");
        }
        const output = [];
        for (const record of input.records) {
          const [existing] = await tx
            .select({ id: attendanceRecords.id, status: attendanceRecords.status })
            .from(attendanceRecords)
            .where(
              and(
                eq(attendanceRecords.academyId, input.academyId),
                eq(attendanceRecords.sessionId, input.sessionId),
                eq(attendanceRecords.studentId, record.studentId),
              ),
            )
            .limit(1);
          if (existing && existing.status !== record.status) {
            await tx.insert(attendanceCorrections).values({
              academyId: input.academyId,
              attendanceId: existing.id,
              previousStatus: existing.status,
              nextStatus: record.status,
              correctedBy: input.userId,
              reason: "Attendance updated by an authorized coach.",
            });
          }
          const [saved] = await tx
            .insert(attendanceRecords)
            .values({
              academyId: input.academyId,
              sessionId: input.sessionId,
              studentId: record.studentId,
              status: record.status,
              recordedBy: input.userId,
            })
            .onConflictDoUpdate({
              target: [attendanceRecords.sessionId, attendanceRecords.studentId],
              set: { status: record.status, recordedBy: input.userId, updatedAt: new Date() },
            })
            .returning({
              id: attendanceRecords.id,
              studentId: attendanceRecords.studentId,
              status: attendanceRecords.status,
              recordedBy: attendanceRecords.recordedBy,
              recordedAt: attendanceRecords.recordedAt,
            });
          if (saved) output.push(saved);
        }
        return output;
      });
    },

    /**
     * Finishes a class: every student on the roster needs an attendance mark (a class with no
     * enrolled students can be finished too), and the coach must have checked in. Also checks the
     * coach out if they skipped that step. One transaction, after locking the class.
     */
    async completeSession(academyId: string, sessionId: string, userId: string, now = new Date()) {
      return db.transaction(async (tx) => {
        await lockSession(tx, academyId, sessionId);
        const roster = await this.getSessionRoster(academyId, sessionId, userId, tx);
        if (roster.session.status !== "scheduled")
          throw new OperationsRepositoryError("SESSION_CLOSED");
        if (!roster.session.coachCheckedInAt)
          throw new OperationsRepositoryError("COACH_NOT_CHECKED_IN");
        if (roster.students.some((student) => student.status === null)) {
          throw new OperationsRepositoryError("ATTENDANCE_INCOMPLETE");
        }
        await tx
          .update(coachSessionPresence)
          .set({ checkedOutAt: now })
          .where(
            and(
              eq(coachSessionPresence.academyId, academyId),
              eq(coachSessionPresence.sessionId, sessionId),
              eq(coachSessionPresence.coachId, userId),
              isNull(coachSessionPresence.checkedOutAt),
            ),
          );
        const [session] = await tx
          .update(trainingSessions)
          .set({ status: "completed", updatedAt: now })
          .where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.academyId, academyId)))
          .returning({ id: trainingSessions.id, status: trainingSessions.status });
        return session;
      });
    },
  };
}
