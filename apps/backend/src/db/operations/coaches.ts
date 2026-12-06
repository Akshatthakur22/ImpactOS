import {
  and,
  asc,
  count,
  desc,
  eq,
  isNull,
  sql,
} from "drizzle-orm";
import type {
  CreateCoachRequest,
  UpdateCoachRequest,
} from "@sportdesk/contracts";
import type { Database } from "../client.js";
import {
  academyBranches,
  attendanceRecords,
  authSessions,
  batchCoaches,
  batchSchedules,
  batches,
  coachProfiles,
  coachSessionPresence,
  coachStudentFeedback,
  disciplines,
  progressEntries,
  programs,
  students,
  trainingSessions,
  users,
} from "../schema.js";
import { OperationsRepositoryError, type AcademyContext } from "./shared.js";

/** Coaches: accounts, profiles, and which batches they teach. */
export function createCoachQueries(db: Database) {
  async function readCoaches(academyId: string) {
    const rows = await db
      .select({
        id: coachProfiles.id,
        userId: users.id,
        displayName: users.displayName,
        email: users.email,
        phone: coachProfiles.phone,
        dateOfBirth: coachProfiles.dateOfBirth,
        address: coachProfiles.address,
        emergencyContactName: coachProfiles.emergencyContactName,
        emergencyContactPhone: coachProfiles.emergencyContactPhone,
        qualifications: coachProfiles.qualifications,
        yearsExperience: coachProfiles.yearsExperience,
        joinedOn: coachProfiles.joinedOn,
        specializations: coachProfiles.specializations,
        status: coachProfiles.status,
        batchId: batchCoaches.batchId,
      })
      .from(coachProfiles)
      .innerJoin(users, eq(coachProfiles.userId, users.id))
      .leftJoin(
        batchCoaches,
        and(eq(batchCoaches.coachId, coachProfiles.id), eq(batchCoaches.academyId, academyId)),
      )
      .where(eq(coachProfiles.academyId, academyId))
      .orderBy(asc(users.displayName));
    const coaches = new Map<string, (typeof rows)[number] & { batchIds: string[] }>();
    for (const row of rows) {
      const current = coaches.get(row.id) ?? { ...row, batchIds: [] };
      if (row.batchId) current.batchIds.push(row.batchId);
      coaches.set(row.id, current);
    }
    return [...coaches.values()].map(({ batchId: _batchId, ...coach }) => coach);
  }

  return {
    async createCoach(
      input: AcademyContext & Omit<CreateCoachRequest, "password"> & { passwordHash: string },
    ) {
      return db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({
            academyId: input.academyId,
            email: input.email,
            passwordHash: input.passwordHash,
            displayName: input.displayName,
            role: "coach",
          })
          .returning({ id: users.id, displayName: users.displayName, email: users.email });
        if (!user) throw new Error("Coach user insert returned no record.");
        const [profile] = await tx
          .insert(coachProfiles)
          .values({
            academyId: input.academyId,
            userId: user.id,
            createdBy: input.createdBy,
            specializations: input.specializations,
            ...(input.phone ? { phone: input.phone } : {}),
            ...(input.dateOfBirth ? { dateOfBirth: input.dateOfBirth } : {}),
            ...(input.address ? { address: input.address } : {}),
            ...(input.emergencyContactName ? { emergencyContactName: input.emergencyContactName } : {}),
            ...(input.emergencyContactPhone ? { emergencyContactPhone: input.emergencyContactPhone } : {}),
            qualifications: input.qualifications,
            ...(input.yearsExperience !== undefined ? { yearsExperience: input.yearsExperience } : {}),
            ...(input.joinedOn ? { joinedOn: input.joinedOn } : {}),
          })
          .returning({
            id: coachProfiles.id,
            phone: coachProfiles.phone,
            dateOfBirth: coachProfiles.dateOfBirth,
            address: coachProfiles.address,
            emergencyContactName: coachProfiles.emergencyContactName,
            emergencyContactPhone: coachProfiles.emergencyContactPhone,
            qualifications: coachProfiles.qualifications,
            yearsExperience: coachProfiles.yearsExperience,
            joinedOn: coachProfiles.joinedOn,
            status: coachProfiles.status,
          });
        if (!profile) throw new Error("Coach profile insert returned no record.");
        return {
          id: profile.id,
          userId: user.id,
          displayName: user.displayName,
          email: user.email,
          phone: profile.phone,
          dateOfBirth: profile.dateOfBirth,
          address: profile.address,
          emergencyContactName: profile.emergencyContactName,
          emergencyContactPhone: profile.emergencyContactPhone,
          qualifications: profile.qualifications,
          yearsExperience: profile.yearsExperience,
          joinedOn: profile.joinedOn,
          specializations: input.specializations,
          status: profile.status,
          batchIds: [],
        };
      });
    },

    async listCoaches(academyId: string) {
      return readCoaches(academyId);
    },

    async getCoachDetail(academyId: string, coachId: string) {
      const coach = (await readCoaches(academyId)).find((item) => item.id === coachId);
      if (!coach) return null;
      const [assignedBatches, schedules, recentSessions, recentProgress, sessionCounts, attendanceCounts, progressCounts] = await Promise.all([
        db.select({
          id: batches.id,
          name: batches.name,
          programName: programs.name,
          disciplineName: disciplines.name,
        }).from(batchCoaches)
          .innerJoin(coachProfiles, and(eq(coachProfiles.id, batchCoaches.coachId), eq(coachProfiles.academyId, academyId)))
          .innerJoin(batches, and(eq(batches.id, batchCoaches.batchId), eq(batches.academyId, academyId)))
          .innerJoin(programs, and(eq(programs.id, batches.programId), eq(programs.academyId, academyId)))
          .innerJoin(disciplines, and(eq(disciplines.id, programs.disciplineId), eq(disciplines.academyId, academyId)))
          .where(and(eq(batchCoaches.academyId, academyId), eq(batchCoaches.coachId, coachId)))
          .orderBy(asc(batches.name), asc(programs.name)),
        db.select({
          id: batchSchedules.id,
          batchId: batches.id,
          batchName: batches.name,
          branchName: academyBranches.name,
          dayOfWeek: batchSchedules.dayOfWeek,
          startTime: batchSchedules.startTime,
          endTime: batchSchedules.endTime,
        }).from(batchSchedules)
          .innerJoin(batches, and(eq(batches.id, batchSchedules.batchId), eq(batches.academyId, academyId)))
          .innerJoin(batchCoaches, and(eq(batchCoaches.batchId, batches.id), eq(batchCoaches.academyId, academyId)))
          .leftJoin(academyBranches, and(eq(academyBranches.id, batchSchedules.branchId), eq(academyBranches.academyId, academyId)))
          .where(and(eq(batchCoaches.coachId, coachId), eq(batchSchedules.academyId, academyId), eq(batchSchedules.isActive, true)))
          .orderBy(asc(batchSchedules.dayOfWeek), asc(batchSchedules.startTime)),
        db.select({
          id: trainingSessions.id,
          batchName: batches.name,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          status: trainingSessions.status,
          checkedInAt: coachSessionPresence.checkedInAt,
          checkedOutAt: coachSessionPresence.checkedOutAt,
        }).from(coachSessionPresence)
          .innerJoin(trainingSessions, and(eq(trainingSessions.id, coachSessionPresence.sessionId), eq(trainingSessions.academyId, academyId)))
          .innerJoin(batches, and(eq(batches.id, trainingSessions.batchId), eq(batches.academyId, academyId)))
          .where(and(eq(coachSessionPresence.academyId, academyId), eq(coachSessionPresence.coachId, coach.userId)))
          .orderBy(desc(trainingSessions.startsAt)).limit(8),
        db.select({
          id: progressEntries.id,
          studentName: sql<string>`concat(${students.firstName}, ' ', ${students.lastName})`,
          batchName: batches.name,
          assessmentName: progressEntries.assessmentName,
          value: progressEntries.value,
          coachNote: progressEntries.coachNote,
          parentVisible: progressEntries.parentVisible,
          createdAt: progressEntries.createdAt,
        }).from(progressEntries)
          .innerJoin(students, and(eq(students.id, progressEntries.studentId), eq(students.academyId, academyId)))
          .innerJoin(trainingSessions, and(eq(trainingSessions.id, progressEntries.sessionId), eq(trainingSessions.academyId, academyId)))
          .innerJoin(batches, and(eq(batches.id, trainingSessions.batchId), eq(batches.academyId, academyId)))
          .where(and(eq(progressEntries.academyId, academyId), eq(progressEntries.coachId, coach.userId)))
          .orderBy(desc(progressEntries.createdAt)).limit(8),
        db.select({ value: count() }).from(coachSessionPresence).where(and(eq(coachSessionPresence.academyId, academyId), eq(coachSessionPresence.coachId, coach.userId))),
        db.select({ value: count() }).from(attendanceRecords).where(and(eq(attendanceRecords.academyId, academyId), eq(attendanceRecords.recordedBy, coach.userId))),
        db.select({ value: count() }).from(progressEntries).where(and(eq(progressEntries.academyId, academyId), eq(progressEntries.coachId, coach.userId))),
      ]);
      return {
        coach,
        assignedBatches,
        schedules,
        stats: {
          classesCheckedIn: sessionCounts[0]?.value ?? 0,
          attendanceMarks: attendanceCounts[0]?.value ?? 0,
          progressEntries: progressCounts[0]?.value ?? 0,
        },
        recentSessions: recentSessions.map((session) => ({
          ...session,
          startsAt: session.startsAt.toISOString(),
          endsAt: session.endsAt.toISOString(),
          checkedInAt: session.checkedInAt.toISOString(),
          checkedOutAt: session.checkedOutAt?.toISOString() ?? null,
        })),
        recentProgress: recentProgress.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })),
      };
    },

    async updateCoach(input: { academyId: string; coachId: string; changes: UpdateCoachRequest }) {
      return db.transaction(async (tx) => {
        const [coach] = await tx
          .select({ id: coachProfiles.id, userId: coachProfiles.userId })
          .from(coachProfiles)
          .innerJoin(users, eq(coachProfiles.userId, users.id))
          .where(
            and(
              eq(coachProfiles.id, input.coachId),
              eq(coachProfiles.academyId, input.academyId),
              eq(users.academyId, input.academyId),
              eq(users.role, "coach"),
            ),
          )
          .for("update")
          .limit(1);
        if (!coach) throw new OperationsRepositoryError("COACH_NOT_FOUND");

        const { displayName, email, status, ...profileChanges } = input.changes;
        if (Object.keys(profileChanges).length > 0 || status !== undefined) {
          await tx
            .update(coachProfiles)
            .set({
              ...profileChanges,
              ...(status !== undefined ? { status } : {}),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(coachProfiles.id, input.coachId),
                eq(coachProfiles.academyId, input.academyId),
              ),
            );
        }
        if (displayName !== undefined || email !== undefined || status !== undefined) {
          await tx
            .update(users)
            .set({
              ...(displayName !== undefined ? { displayName } : {}),
              ...(email !== undefined ? { email } : {}),
              ...(status !== undefined ? { isActive: status === "active" } : {}),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(users.id, coach.userId),
                eq(users.academyId, input.academyId),
                eq(users.role, "coach"),
              ),
            );
        }
        if (status === "inactive") {
          await tx
            .update(authSessions)
            .set({ revokedAt: new Date() })
            .where(and(eq(authSessions.userId, coach.userId), isNull(authSessions.revokedAt)));
        }
        return { updated: true };
      });
    },

    async deleteCoach(input: { academyId: string; coachId: string }) {
      return db.transaction(async (tx) => {
        const [coach] = await tx.select({ id: coachProfiles.id, userId: coachProfiles.userId })
          .from(coachProfiles)
          .where(and(eq(coachProfiles.id, input.coachId), eq(coachProfiles.academyId, input.academyId)))
          .for("update").limit(1);
        if (!coach) throw new OperationsRepositoryError("COACH_NOT_FOUND");
        const [assignment] = await tx.select({ value: count() }).from(batchCoaches)
          .where(and(eq(batchCoaches.academyId, input.academyId), eq(batchCoaches.coachId, input.coachId)));
        if ((assignment?.value ?? 0) > 0) throw new OperationsRepositoryError("COACH_HAS_ASSIGNMENTS");
        const [presence, attendance, progress, feedback] = await Promise.all([
          tx.select({ value: count() }).from(coachSessionPresence).where(and(eq(coachSessionPresence.academyId, input.academyId), eq(coachSessionPresence.coachId, coach.userId))),
          tx.select({ value: count() }).from(attendanceRecords).where(and(eq(attendanceRecords.academyId, input.academyId), eq(attendanceRecords.recordedBy, coach.userId))),
          tx.select({ value: count() }).from(progressEntries).where(and(eq(progressEntries.academyId, input.academyId), eq(progressEntries.coachId, coach.userId))),
          tx.select({ value: count() }).from(coachStudentFeedback).where(and(eq(coachStudentFeedback.academyId, input.academyId), eq(coachStudentFeedback.coachId, coach.userId))),
        ]);
        if ([presence, attendance, progress, feedback].some((rows) => (rows[0]?.value ?? 0) > 0)) {
          throw new OperationsRepositoryError("COACH_HAS_HISTORY");
        }
        await tx.delete(coachProfiles).where(and(eq(coachProfiles.id, input.coachId), eq(coachProfiles.academyId, input.academyId)));
        await tx.delete(users).where(and(eq(users.id, coach.userId), eq(users.academyId, input.academyId), eq(users.role, "coach")));
        return { deleted: true };
      });
    },

    async assignCoach(input: AcademyContext & { batchId: string; coachId: string }) {
      const [coach] = await db
        .select({ id: coachProfiles.id })
        .from(coachProfiles)
        .where(
          and(
            eq(coachProfiles.id, input.coachId),
            eq(coachProfiles.academyId, input.academyId),
            eq(coachProfiles.status, "active"),
          ),
        )
        .limit(1);
      if (!coach) throw new OperationsRepositoryError("COACH_NOT_FOUND");
      const [batch] = await db
        .select({ id: batches.id })
        .from(batches)
        .where(
          and(
            eq(batches.id, input.batchId),
            eq(batches.academyId, input.academyId),
            eq(batches.isActive, true),
          ),
        )
        .limit(1);
      if (!batch) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      const [assignment] = await db
        .insert(batchCoaches)
        .values(input)
        .onConflictDoNothing()
        .returning({
          id: batchCoaches.id,
          batchId: batchCoaches.batchId,
          coachId: batchCoaches.coachId,
        });
      if (assignment) return assignment;
      const [existing] = await db
        .select({
          id: batchCoaches.id,
          batchId: batchCoaches.batchId,
          coachId: batchCoaches.coachId,
        })
        .from(batchCoaches)
        .where(
          and(
            eq(batchCoaches.academyId, input.academyId),
            eq(batchCoaches.batchId, input.batchId),
            eq(batchCoaches.coachId, input.coachId),
          ),
        )
        .limit(1);
      if (!existing) throw new Error("Coach assignment insert returned no record.");
      return existing;
    },

    async unassignCoach(input: { academyId: string; batchId: string; coachId: string }) {
      const [assignment] = await db.delete(batchCoaches).where(and(
        eq(batchCoaches.academyId, input.academyId),
        eq(batchCoaches.batchId, input.batchId),
        eq(batchCoaches.coachId, input.coachId),
      )).returning({ id: batchCoaches.id });
      if (!assignment) throw new OperationsRepositoryError("COACH_NOT_ASSIGNED");
      return { deleted: true };
    },
  };
}
