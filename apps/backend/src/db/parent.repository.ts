import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "./client.js";
import {
  academies,
  academyBranches,
  attendanceRecords,
  progressEntries,
  programs,
  disciplines,
  batchSchedules,
  batches,
  guardianInvites,
  guardians,
  guardianConsents,
  enrollments,
  students,
  studentGuardians,
  trainingSessions,
  users,
} from "./schema.js";

export class ParentRepositoryError extends Error {
  constructor(
    readonly code:
      | "GUARDIAN_NOT_FOUND"
      | "GUARDIAN_NEEDS_EMAIL"
      | "GUARDIAN_ALREADY_LINKED"
      | "INVALID_INVITE"
      | "EMAIL_IN_USE"
      | "STUDENT_NOT_LINKED"
      | "CONSENT_REQUIRED",
  ) {
    super(code);
    this.name = "ParentRepositoryError";
  }
}

export function createParentRepository(db: Database) {
  return {
    async getProfile(academyId: string, userId: string) {
      const [row] = await db
        .select({ displayName: users.displayName, phone: guardians.phone })
        .from(users)
        .leftJoin(
          guardians,
          and(eq(guardians.userId, users.id), eq(guardians.academyId, users.academyId)),
        )
        .where(and(eq(users.id, userId), eq(users.academyId, academyId), eq(users.role, "parent")))
        .limit(1);
      return row ?? null;
    },
    async updateProfile(input: { academyId: string; userId: string; displayName: string }) {
      return db.transaction(async (tx) => {
        const [user] = await tx
          .update(users)
          .set({ displayName: input.displayName, updatedAt: new Date() })
          .where(
            and(
              eq(users.id, input.userId),
              eq(users.academyId, input.academyId),
              eq(users.role, "parent"),
            ),
          )
          .returning({ id: users.id });
        if (!user) return false;
        await tx
          .update(guardians)
          .set({ name: input.displayName, updatedAt: new Date() })
          .where(and(eq(guardians.userId, input.userId), eq(guardians.academyId, input.academyId)));
        return true;
      });
    },
    async revokeInvite(input: { academyId: string; guardianId: string; now: Date }) {
      const [guardian] = await db
        .select({ id: guardians.id })
        .from(guardians)
        .where(and(eq(guardians.id, input.guardianId), eq(guardians.academyId, input.academyId)))
        .limit(1);
      if (!guardian) throw new ParentRepositoryError("GUARDIAN_NOT_FOUND");
      const revoked = await db
        .update(guardianInvites)
        .set({ revokedAt: input.now })
        .where(
          and(
            eq(guardianInvites.academyId, input.academyId),
            eq(guardianInvites.guardianId, input.guardianId),
            isNull(guardianInvites.redeemedAt),
            isNull(guardianInvites.revokedAt),
          ),
        )
        .returning({ id: guardianInvites.id });
      return { revoked: revoked.length > 0 };
    },

    async createInvite(input: {
      academyId: string;
      guardianId: string;
      tokenHash: string;
      expiresAt: Date;
      createdBy: string;
      now: Date;
    }) {
      return db.transaction(async (tx) => {
        const [guardian] = await tx
          .select({
            id: guardians.id,
            name: guardians.name,
            email: guardians.email,
            userId: guardians.userId,
          })
          .from(guardians)
          .where(and(eq(guardians.id, input.guardianId), eq(guardians.academyId, input.academyId)))
          .for("update")
          .limit(1);
        if (!guardian) throw new ParentRepositoryError("GUARDIAN_NOT_FOUND");
        if (!guardian.email) throw new ParentRepositoryError("GUARDIAN_NEEDS_EMAIL");
        if (guardian.userId) throw new ParentRepositoryError("GUARDIAN_ALREADY_LINKED");
        const [existingUser] = await tx
          .select({ academyId: users.academyId, role: users.role, isActive: users.isActive })
          .from(users)
          .where(sql`lower(${users.email}) = lower(${guardian.email})`)
          .limit(1);
        if (
          existingUser &&
          (existingUser.academyId !== input.academyId ||
            existingUser.role !== "parent" ||
            !existingUser.isActive)
        ) {
          throw new ParentRepositoryError("EMAIL_IN_USE");
        }

        await tx
          .update(guardianInvites)
          .set({ revokedAt: input.now })
          .where(
            and(
              eq(guardianInvites.guardianId, guardian.id),
              isNull(guardianInvites.redeemedAt),
              isNull(guardianInvites.revokedAt),
            ),
          );
        const [invite] = await tx
          .insert(guardianInvites)
          .values({
            academyId: input.academyId,
            guardianId: guardian.id,
            tokenHash: input.tokenHash,
            expiresAt: input.expiresAt,
            createdBy: input.createdBy,
            createdAt: input.now,
          })
          .returning({ expiresAt: guardianInvites.expiresAt });
        const [academy] = await tx
          .select({ name: academies.name })
          .from(academies)
          .where(eq(academies.id, input.academyId))
          .limit(1);
        return {
          email: guardian.email,
          guardianName: guardian.name,
          academyName: academy?.name ?? null,
          expiresAt: invite?.expiresAt ?? input.expiresAt,
        };
      });
    },

    async inspectInvite(tokenHash: string, now: Date) {
      const [row] = await db
        .select({
          id: guardianInvites.id,
          academyId: guardianInvites.academyId,
          guardianId: guardians.id,
          guardianName: guardians.name,
          email: guardians.email,
          userId: users.id,
          userAcademyId: users.academyId,
          userRole: users.role,
          passwordHash: users.passwordHash,
          userIsActive: users.isActive,
        })
        .from(guardianInvites)
        .innerJoin(guardians, eq(guardianInvites.guardianId, guardians.id))
        .leftJoin(users, sql`lower(${users.email}) = lower(${guardians.email})`)
        .where(
          and(
            eq(guardianInvites.tokenHash, tokenHash),
            isNull(guardianInvites.redeemedAt),
            isNull(guardianInvites.revokedAt),
            gt(guardianInvites.expiresAt, now),
          ),
        )
        .limit(1);
      if (!row?.email) return null;
      return {
        id: row.id,
        academyId: row.academyId,
        guardianId: row.guardianId,
        guardianName: row.guardianName,
        email: row.email,
        existingUser:
          row.userId &&
          row.userAcademyId &&
          row.userRole &&
          row.passwordHash &&
          row.userIsActive !== null
            ? {
                id: row.userId,
                academyId: row.userAcademyId,
                role: row.userRole,
                passwordHash: row.passwordHash,
                isActive: row.userIsActive,
              }
            : null,
      };
    },

    async redeemInvite(input: {
      tokenHash: string;
      now: Date;
      existingUserId?: string;
      passwordHash?: string;
      consent: {
        policyVersion: string;
        accepted: boolean;
      };
      ipAddress?: string | null;
      userAgent?: string | null;
    }) {
      return db.transaction(async (tx) => {
        const [invite] = await tx
          .select({
            id: guardianInvites.id,
            academyId: guardianInvites.academyId,
            guardianId: guardianInvites.guardianId,
          })
          .from(guardianInvites)
          .where(
            and(
              eq(guardianInvites.tokenHash, input.tokenHash),
              isNull(guardianInvites.redeemedAt),
              isNull(guardianInvites.revokedAt),
              gt(guardianInvites.expiresAt, input.now),
            ),
          )
          .for("update")
          .limit(1);
        if (!invite) throw new ParentRepositoryError("INVALID_INVITE");

        const [guardian] = await tx
          .select({
            id: guardians.id,
            academyId: guardians.academyId,
            name: guardians.name,
            email: guardians.email,
            userId: guardians.userId,
          })
          .from(guardians)
          .where(
            and(eq(guardians.id, invite.guardianId), eq(guardians.academyId, invite.academyId)),
          )
          .for("update")
          .limit(1);
        if (!guardian?.email) throw new ParentRepositoryError("INVALID_INVITE");
        if (guardian.userId) throw new ParentRepositoryError("GUARDIAN_ALREADY_LINKED");

        const [existingUser] = await tx
          .select({
            id: users.id,
            academyId: users.academyId,
            role: users.role,
            isActive: users.isActive,
          })
          .from(users)
          .where(sql`lower(${users.email}) = lower(${guardian.email})`)
          .limit(1);
        let userId: string;
        if (existingUser) {
          if (
            existingUser.role !== "parent" ||
            existingUser.academyId !== invite.academyId ||
            existingUser.id !== input.existingUserId ||
            !existingUser.isActive
          ) {
            throw new ParentRepositoryError("EMAIL_IN_USE");
          }
          userId = existingUser.id;
        } else {
          if (input.existingUserId || !input.passwordHash)
            throw new ParentRepositoryError("EMAIL_IN_USE");
          const [user] = await tx
            .insert(users)
            .values({
              academyId: invite.academyId,
              email: guardian.email.toLowerCase(),
              passwordHash: input.passwordHash,
              displayName: guardian.name,
              role: "parent",
            })
            .returning({ id: users.id });
          if (!user) throw new Error("Parent account insert returned no record.");
          userId = user.id;
        }

        if (!userId) throw new Error("Parent account resolution returned no user id.");
        await tx
          .update(guardians)
          .set({ userId, updatedAt: input.now })
          .where(and(eq(guardians.id, guardian.id), eq(guardians.academyId, invite.academyId)));
        await tx
          .update(guardianInvites)
          .set({ redeemedAt: input.now })
          .where(eq(guardianInvites.id, invite.id));

        const links = await tx
          .select({
            id: studentGuardians.id,
            studentId: studentGuardians.studentId,
          })
          .from(studentGuardians)
          .where(
            and(
              eq(studentGuardians.guardianId, guardian.id),
              eq(studentGuardians.academyId, invite.academyId),
            ),
          );

        for (const link of links) {
          await tx
            .update(studentGuardians)
            .set({
              consentStatus: "granted",
              consentUpdatedAt: input.now,
            })
            .where(eq(studentGuardians.id, link.id));

          await tx.insert(guardianConsents).values({
            academyId: invite.academyId,
            guardianId: guardian.id,
            studentId: link.studentId,
            userId,
            consentType: "dpdp_minor_data_processing",
            policyVersion: input.consent.policyVersion,
            status: "granted",
            ipAddress: input.ipAddress ?? null,
            userAgent: input.userAgent ?? null,
            grantedAt: input.now,
            createdAt: input.now,
            updatedAt: input.now,
          });
        }

        return { email: guardian.email };
      });
    },

    async listStudents(academyId: string, userId: string) {
      const rows = await db
        .select({
          id: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          status: students.status,
          consentStatus: studentGuardians.consentStatus,
          batchName: batches.name,
        })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .innerJoin(students, eq(studentGuardians.studentId, students.id))
        .leftJoin(
          enrollments,
          and(eq(enrollments.studentId, students.id), eq(enrollments.status, "active")),
        )
        .leftJoin(batches, eq(enrollments.batchId, batches.id))
        .where(and(eq(studentGuardians.academyId, academyId), eq(guardians.userId, userId)))
        .orderBy(asc(students.lastName), asc(students.firstName));
      const mapped = new Map<
        string,
        {
          id: string;
          firstName: string;
          lastName: string;
          status: (typeof rows)[number]["status"];
          consentStatus: "pending" | "granted" | "revoked";
          batchNames: string[];
        }
      >();
      for (const row of rows) {
        const student = mapped.get(row.id) ?? {
          id: row.id,
          firstName: row.firstName,
          lastName: row.lastName,
          status: row.status,
          consentStatus: (row.consentStatus as "pending" | "granted" | "revoked") ?? "pending",
          batchNames: [],
        };
        if (row.batchName && !student.batchNames.includes(row.batchName))
          student.batchNames.push(row.batchName);
        mapped.set(row.id, student);
      }
      return [...mapped.values()];
    },

    async listStudentSchedule(academyId: string, userId: string, studentId: string) {
      const rows = await db
        .select({
          id: batchSchedules.id,
          batchId: batches.id,
          batchName: batches.name,
          branchName: academyBranches.name,
          dayOfWeek: batchSchedules.dayOfWeek,
          startTime: batchSchedules.startTime,
          endTime: batchSchedules.endTime,
          venue: batchSchedules.venue,
        })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .innerJoin(enrollments, eq(studentGuardians.studentId, enrollments.studentId))
        .innerJoin(batches, eq(enrollments.batchId, batches.id))
        .innerJoin(batchSchedules, eq(batchSchedules.batchId, batches.id))
        .leftJoin(
          academyBranches,
          and(
            eq(batchSchedules.branchId, academyBranches.id),
            eq(batchSchedules.academyId, academyBranches.academyId),
          ),
        )
        .where(
          and(
            eq(studentGuardians.academyId, academyId),
            eq(studentGuardians.studentId, studentId),
            eq(guardians.userId, userId),
            eq(enrollments.status, "active"),
            eq(batchSchedules.isActive, true),
          ),
        )
        .orderBy(asc(batchSchedules.dayOfWeek), asc(batchSchedules.startTime));
      return rows;
    },

    async ownsStudent(academyId: string, userId: string, studentId: string) {
      const [link] = await db
        .select({ studentId: studentGuardians.studentId })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(
            eq(studentGuardians.academyId, academyId),
            eq(studentGuardians.studentId, studentId),
            eq(guardians.userId, userId),
          ),
        )
        .limit(1);
      return Boolean(link);
    },

    async listStudentAttendance(academyId: string, userId: string, studentId: string) {
      return db
        .select({
          id: attendanceRecords.id,
          sessionId: trainingSessions.id,
          batchName: batches.name,
          scheduledStart: trainingSessions.startsAt,
          status: attendanceRecords.status,
        })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .innerJoin(attendanceRecords, eq(studentGuardians.studentId, attendanceRecords.studentId))
        .innerJoin(trainingSessions, eq(attendanceRecords.sessionId, trainingSessions.id))
        .innerJoin(batches, eq(trainingSessions.batchId, batches.id))
        .where(
          and(
            eq(studentGuardians.academyId, academyId),
            eq(studentGuardians.studentId, studentId),
            eq(guardians.userId, userId),
          ),
        )
        .orderBy(desc(trainingSessions.startsAt))
        .limit(100);
    },
    async listStudentProgress(academyId: string, userId: string, studentId: string) {
      return db
        .select({
          id: progressEntries.id,
          studentId: progressEntries.studentId,
          studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
          sessionId: progressEntries.sessionId,
          batchName: batches.name,
          sportName: disciplines.name,
          assessmentName: progressEntries.assessmentName,
          value: progressEntries.value,
          coachNote: progressEntries.coachNote,
          parentVisible: progressEntries.parentVisible,
          coachName: users.displayName,
          createdAt: progressEntries.createdAt,
        })
        .from(progressEntries)
        .innerJoin(studentGuardians, eq(studentGuardians.studentId, progressEntries.studentId))
        .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
        .innerJoin(students, eq(students.id, progressEntries.studentId))
        .innerJoin(trainingSessions, eq(trainingSessions.id, progressEntries.sessionId))
        .innerJoin(batches, eq(batches.id, trainingSessions.batchId))
        .innerJoin(programs, eq(programs.id, batches.programId))
        .innerJoin(disciplines, eq(disciplines.id, programs.disciplineId))
        .innerJoin(users, eq(users.id, progressEntries.coachId))
        .where(
          and(
            eq(progressEntries.academyId, academyId),
            eq(progressEntries.studentId, studentId),
            eq(guardians.userId, userId),
            eq(progressEntries.parentVisible, true),
          ),
        )
        .orderBy(desc(progressEntries.createdAt))
        .limit(100);
    },

    async hasConsent(academyId: string, userId: string, studentId: string) {
      const [link] = await db
        .select({ consentStatus: studentGuardians.consentStatus })
        .from(studentGuardians)
        .innerJoin(guardians, eq(studentGuardians.guardianId, guardians.id))
        .where(
          and(
            eq(studentGuardians.academyId, academyId),
            eq(studentGuardians.studentId, studentId),
            eq(guardians.userId, userId),
          ),
        )
        .limit(1);
      return link?.consentStatus === "granted";
    },

    async listConsents(academyId: string, userId: string) {
      const [guardian] = await db
        .select({ id: guardians.id })
        .from(guardians)
        .where(and(eq(guardians.userId, userId), eq(guardians.academyId, academyId)))
        .limit(1);
      if (!guardian) return [];

      return db
        .select({
          id: guardianConsents.id,
          studentId: guardianConsents.studentId,
          studentName: sql<string>`${students.firstName} || ' ' || ${students.lastName}`,
          policyVersion: guardianConsents.policyVersion,
          consentType: guardianConsents.consentType,
          status: sql<"pending" | "granted" | "revoked">`${guardianConsents.status}`,
          grantedAt: guardianConsents.grantedAt,
          revokedAt: guardianConsents.revokedAt,
        })
        .from(guardianConsents)
        .innerJoin(students, eq(guardianConsents.studentId, students.id))
        .where(
          and(
            eq(guardianConsents.academyId, academyId),
            eq(guardianConsents.guardianId, guardian.id),
          ),
        )
        .orderBy(desc(guardianConsents.createdAt));
    },

    /** Record a parent's consent for one linked child, e.g. after withdrawing it or for a newly linked child. */
    async grantConsent(input: {
      academyId: string;
      userId: string;
      studentId: string;
      policyVersion: string;
      ipAddress: string | null;
      userAgent: string | null;
      now: Date;
    }) {
      return db.transaction(async (tx) => {
        const [guardian] = await tx
          .select({ id: guardians.id })
          .from(guardians)
          .where(and(eq(guardians.userId, input.userId), eq(guardians.academyId, input.academyId)))
          .limit(1);
        if (!guardian) throw new ParentRepositoryError("GUARDIAN_NOT_FOUND");

        const [link] = await tx
          .select({ id: studentGuardians.id, consentStatus: studentGuardians.consentStatus })
          .from(studentGuardians)
          .where(
            and(
              eq(studentGuardians.guardianId, guardian.id),
              eq(studentGuardians.studentId, input.studentId),
              eq(studentGuardians.academyId, input.academyId),
            ),
          )
          .limit(1);
        if (!link) throw new ParentRepositoryError("STUDENT_NOT_LINKED");
        // Already given: keep the existing record rather than adding a duplicate.
        if (link.consentStatus === "granted") return { granted: true };

        await tx
          .update(studentGuardians)
          .set({ consentStatus: "granted", consentUpdatedAt: input.now })
          .where(eq(studentGuardians.id, link.id));
        await tx.insert(guardianConsents).values({
          academyId: input.academyId,
          guardianId: guardian.id,
          studentId: input.studentId,
          userId: input.userId,
          consentType: "dpdp_minor_data_processing",
          policyVersion: input.policyVersion,
          status: "granted",
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          grantedAt: input.now,
          createdAt: input.now,
          updatedAt: input.now,
        });
        return { granted: true };
      });
    },

    async withdrawConsent(input: {
      academyId: string;
      userId: string;
      studentId: string;
      now: Date;
    }) {
      return db.transaction(async (tx) => {
        const [guardian] = await tx
          .select({ id: guardians.id })
          .from(guardians)
          .where(and(eq(guardians.userId, input.userId), eq(guardians.academyId, input.academyId)))
          .limit(1);
        if (!guardian) throw new ParentRepositoryError("GUARDIAN_NOT_FOUND");

        const [link] = await tx
          .select({ id: studentGuardians.id })
          .from(studentGuardians)
          .where(
            and(
              eq(studentGuardians.guardianId, guardian.id),
              eq(studentGuardians.studentId, input.studentId),
              eq(studentGuardians.academyId, input.academyId),
            ),
          )
          .limit(1);
        if (!link) throw new ParentRepositoryError("STUDENT_NOT_LINKED");

        await tx
          .update(studentGuardians)
          .set({ consentStatus: "revoked", consentUpdatedAt: input.now })
          .where(eq(studentGuardians.id, link.id));

        await tx
          .update(guardianConsents)
          .set({ status: "revoked", revokedAt: input.now, updatedAt: input.now })
          .where(
            and(
              eq(guardianConsents.guardianId, guardian.id),
              eq(guardianConsents.studentId, input.studentId),
              eq(guardianConsents.academyId, input.academyId),
              eq(guardianConsents.status, "granted"),
            ),
          );

        return { withdrawn: true };
      });
    },
  };
}

export type ParentRepository = ReturnType<typeof createParentRepository>;
