import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lte,
  sql,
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
import { OperationsRepositoryError } from "./shared.js";

/** Attendance review for the academy office: lists, summaries and corrections. */
export function createAttendanceQueries(db: Database) {
  return {
    async listAttendance(
      academyId: string,
      from: Date,
      to: Date,
      filters: { batchId?: string; recordedBy?: string; sessionId?: string; offset?: number; limit?: number } = {},
    ) {
      const conditions = [
        eq(attendanceRecords.academyId, academyId),
        gte(trainingSessions.startsAt, from),
        lte(trainingSessions.startsAt, to),
      ];
      if (filters.batchId) conditions.push(eq(batches.id, filters.batchId));
      if (filters.recordedBy) conditions.push(eq(users.id, filters.recordedBy));
      if (filters.sessionId) conditions.push(eq(trainingSessions.id, filters.sessionId));
      const pageSize = filters.limit ?? 50;
      const rows = await db
        .select({
          id: attendanceRecords.id,
          sessionId: trainingSessions.id,
          batchId: batches.id,
          studentId: students.id,
          studentName: sql<string>`concat(${students.firstName}, ' ', ${students.lastName})`,
          batchName: batches.name,
          scheduledStart: trainingSessions.startsAt,
          status: attendanceRecords.status,
          recordedBy: users.id,
          recorderName: users.displayName,
          recordedAt: attendanceRecords.recordedAt,
        })
        .from(attendanceRecords)
        .innerJoin(trainingSessions, eq(attendanceRecords.sessionId, trainingSessions.id))
        .innerJoin(students, eq(attendanceRecords.studentId, students.id))
        .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
        .innerJoin(users, eq(attendanceRecords.recordedBy, users.id))
        .where(and(...conditions))
        .orderBy(
          desc(trainingSessions.startsAt),
          asc(students.lastName),
          asc(students.firstName),
          asc(attendanceRecords.id),
        )
        .limit(pageSize + 1)
        .offset(filters.offset ?? 0);
      const hasMore = rows.length > pageSize;
      const records = rows.slice(0, pageSize);
      if (records.length === 0) return { records: [], hasMore };
      const counts = await db
        .select({ attendanceId: attendanceCorrections.attendanceId, value: count() })
        .from(attendanceCorrections)
        .where(
          and(
            eq(attendanceCorrections.academyId, academyId),
            inArray(
              attendanceCorrections.attendanceId,
              records.map((record) => record.id),
            ),
          ),
        )
        .groupBy(attendanceCorrections.attendanceId);
      const countByAttendanceId = new Map(
        counts.map((record) => [record.attendanceId, record.value]),
      );
      return { records: records.map((record) => ({
        ...record,
        correctionCount: countByAttendanceId.get(record.id) ?? 0,
      })), hasMore };
    },

    async listAttendanceSessions(academyId: string, from: Date, to: Date, batchId?: string) {
      const conditions = [
        eq(trainingSessions.academyId, academyId),
        gte(trainingSessions.startsAt, from),
        lte(trainingSessions.startsAt, to),
        sql`${trainingSessions.status} <> 'cancelled'`,
      ];
      if (batchId) conditions.push(eq(batches.id, batchId));
      const sessions = await db
        .select({
          id: trainingSessions.id,
          batchId: batches.id,
          batchName: batches.name,
          branchName: academyBranches.name,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          status: trainingSessions.status,
          expectedCount: sql<number>`count(distinct ${enrollments.studentId})::int`,
          markedCount: sql<number>`count(distinct ${attendanceRecords.studentId})::int`,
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
        .leftJoin(
          enrollments,
          and(
            eq(enrollments.academyId, academyId),
            eq(enrollments.batchId, batches.id),
            eq(enrollments.status, "active"),
          ),
        )
        .leftJoin(
          attendanceRecords,
          and(
            eq(attendanceRecords.academyId, academyId),
            eq(attendanceRecords.sessionId, trainingSessions.id),
          ),
        )
        .where(and(...conditions))
        .groupBy(trainingSessions.id, batches.id, batches.name, academyBranches.name)
        .orderBy(desc(trainingSessions.startsAt));
      if (sessions.length === 0) return [];
      const coachRows = await db
        .select({
          sessionId: trainingSessions.id,
          coachName: users.displayName,
          checkedInAt: coachSessionPresence.checkedInAt,
          checkedOutAt: coachSessionPresence.checkedOutAt,
        })
        .from(trainingSessions)
        .innerJoin(
          batchCoaches,
          and(
            eq(batchCoaches.batchId, trainingSessions.batchId),
            eq(batchCoaches.academyId, academyId),
          ),
        )
        .innerJoin(
          coachProfiles,
          and(
            eq(coachProfiles.id, batchCoaches.coachId),
            eq(coachProfiles.academyId, academyId),
            eq(coachProfiles.status, "active"),
          ),
        )
        .innerJoin(users, and(eq(users.id, coachProfiles.userId), eq(users.isActive, true)))
        .leftJoin(
          coachSessionPresence,
          and(
            eq(coachSessionPresence.sessionId, trainingSessions.id),
            eq(coachSessionPresence.coachId, users.id),
          ),
        )
        .where(
          and(
            eq(trainingSessions.academyId, academyId),
            inArray(
              trainingSessions.id,
              sessions.map((session) => session.id),
            ),
          ),
        );
      const coachesBySession = new Map<string, typeof coachRows>();
      for (const coach of coachRows) {
        const existing = coachesBySession.get(coach.sessionId) ?? [];
        existing.push(coach);
        coachesBySession.set(coach.sessionId, existing);
      }
      return sessions.map((session) => ({
        ...session,
        coachPresence: (coachesBySession.get(session.id) ?? []).map(
          ({ coachName, checkedInAt, checkedOutAt }) => ({
            coachName,
            checkedInAt,
            checkedOutAt,
          }),
        ),
      }));
    },

    async listAttendanceCorrections(academyId: string, attendanceId: string) {
      return db
        .select({
          id: attendanceCorrections.id,
          attendanceId: attendanceCorrections.attendanceId,
          previousStatus: attendanceCorrections.previousStatus,
          nextStatus: attendanceCorrections.nextStatus,
          correctedBy: users.id,
          correctedByName: users.displayName,
          reason: attendanceCorrections.reason,
          correctedAt: attendanceCorrections.correctedAt,
        })
        .from(attendanceCorrections)
        .innerJoin(users, eq(attendanceCorrections.correctedBy, users.id))
        .where(
          and(
            eq(attendanceCorrections.academyId, academyId),
            eq(attendanceCorrections.attendanceId, attendanceId),
          ),
        )
        .orderBy(asc(attendanceCorrections.correctedAt));
    },

    async correctAttendance(input: {
      academyId: string;
      attendanceId: string;
      correctedBy: string;
      status: "present" | "absent" | "late" | "excused";
      reason: string;
      now: Date;
    }) {
      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ id: attendanceRecords.id, status: attendanceRecords.status })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.id, input.attendanceId),
              eq(attendanceRecords.academyId, input.academyId),
            ),
          )
          .for("update")
          .limit(1);
        if (!existing) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
        if (existing.status === input.status) {
          return {
            id: existing.id,
            previousStatus: existing.status,
            nextStatus: existing.status,
            correctedAt: input.now,
          };
        }

        await tx.insert(attendanceCorrections).values({
          academyId: input.academyId,
          attendanceId: existing.id,
          previousStatus: existing.status,
          nextStatus: input.status,
          correctedBy: input.correctedBy,
          reason: input.reason,
          correctedAt: input.now,
        });
        await tx
          .update(attendanceRecords)
          .set({ status: input.status, updatedAt: input.now })
          .where(
            and(
              eq(attendanceRecords.id, existing.id),
              eq(attendanceRecords.academyId, input.academyId),
            ),
          );
        return {
          id: existing.id,
          previousStatus: existing.status,
          nextStatus: input.status,
          correctedAt: input.now,
        };
      });
    },
  };
}
