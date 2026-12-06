import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Database } from "./client.js";
import {
  academies,
  academyAnnouncements,
  attendanceRecords,
  batchCoaches,
  batches,
  coachProfiles,
  guardians,
  notificationPreferences,
  studentGuardians,
  students,
  trainingSessions,
  users,
  webPushSubscriptions,
} from "./schema.js";

export type PushRecipient = {
  endpoint: string;
  p256dh: string;
  authSecret: string;
  role: "owner" | "staff" | "coach" | "parent";
};

const recipientColumns = {
  endpoint: webPushSubscriptions.endpoint,
  p256dh: webPushSubscriptions.p256dh,
  authSecret: webPushSubscriptions.authSecret,
  role: users.role,
};

/** Join condition: an active subscription that belongs to an active user in the same academy. */
const activeSubscriptionOwner = and(
  eq(users.id, webPushSubscriptions.userId),
  eq(users.academyId, webPushSubscriptions.academyId),
  eq(users.isActive, true),
  eq(webPushSubscriptions.isActive, true),
);

type PreferenceColumn = "attendance" | "notices" | "progress" | "classReminders";

/** People without a preferences row get every notification type. */
function wants(type: PreferenceColumn) {
  return sql`coalesce(${notificationPreferences[type]}, true)`;
}

const preferencesOfOwner = eq(notificationPreferences.userId, webPushSubscriptions.userId);

const defaultPreferences = {
  attendance: true,
  notices: true,
  progress: true,
  classReminders: true,
};

export function createPushRepository(db: Database) {
  return {
    async subscribe(input: {
      academyId: string;
      userId: string;
      endpoint: string;
      p256dh: string;
      authSecret: string;
    }) {
      // A browser endpoint identifies one browser profile. If someone else signs in on the same
      // device and turns notifications on, the subscription moves to them.
      await db
        .insert(webPushSubscriptions)
        .values({ ...input, isActive: true })
        .onConflictDoUpdate({
          target: webPushSubscriptions.endpoint,
          set: {
            academyId: input.academyId,
            userId: input.userId,
            p256dh: input.p256dh,
            authSecret: input.authSecret,
            isActive: true,
            updatedAt: new Date(),
          },
        });
    },
    async unsubscribe(input: { academyId: string; userId: string; endpoint: string }) {
      await db
        .update(webPushSubscriptions)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(webPushSubscriptions.academyId, input.academyId),
            eq(webPushSubscriptions.userId, input.userId),
            eq(webPushSubscriptions.endpoint, input.endpoint),
          ),
        );
    },
    async isSubscribed(input: { academyId: string; userId: string; endpoint: string }) {
      const [row] = await db
        .select({ id: webPushSubscriptions.id })
        .from(webPushSubscriptions)
        .where(
          and(
            eq(webPushSubscriptions.academyId, input.academyId),
            eq(webPushSubscriptions.userId, input.userId),
            eq(webPushSubscriptions.endpoint, input.endpoint),
            eq(webPushSubscriptions.isActive, true),
          ),
        )
        .limit(1);
      return Boolean(row);
    },
    /** Owners and staff who get attendance alerts. */
    async listAttendanceStaffRecipients(academyId: string): Promise<PushRecipient[]> {
      return db
        .select(recipientColumns)
        .from(webPushSubscriptions)
        .innerJoin(users, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            eq(webPushSubscriptions.academyId, academyId),
            inArray(users.role, ["owner", "staff"]),
            wants("attendance"),
          ),
        );
    },
    /** Guardians of students recorded in the session, one row per device and child. */
    async listAttendanceParentRecipients(academyId: string, sessionId: string) {
      return db
        .select({
          ...recipientColumns,
          studentId: students.id,
          studentFirstName: students.firstName,
          status: attendanceRecords.status,
        })
        .from(attendanceRecords)
        .innerJoin(
          students,
          and(eq(students.id, attendanceRecords.studentId), eq(students.academyId, attendanceRecords.academyId)),
        )
        .innerJoin(studentGuardians, eq(studentGuardians.studentId, attendanceRecords.studentId))
        .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
        .innerJoin(
          webPushSubscriptions,
          and(
            eq(webPushSubscriptions.userId, guardians.userId),
            eq(webPushSubscriptions.academyId, guardians.academyId),
          ),
        )
        .innerJoin(users, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            wants("attendance"),
            eq(attendanceRecords.sessionId, sessionId),
            eq(attendanceRecords.academyId, academyId),
            eq(studentGuardians.academyId, academyId),
            eq(users.role, "parent"),
          ),
        )
        .orderBy(students.firstName);
    },
    /** Batch name and attendance counts for a session. */
    async getSessionSummary(academyId: string, sessionId: string) {
      const [session] = await db
        .select({ batchName: batches.name })
        .from(trainingSessions)
        .innerJoin(batches, eq(batches.id, trainingSessions.batchId))
        .where(and(eq(trainingSessions.id, sessionId), eq(trainingSessions.academyId, academyId)))
        .limit(1);
      const rows = await db
        .select({ status: attendanceRecords.status, count: sql<number>`count(*)::int` })
        .from(attendanceRecords)
        .where(and(eq(attendanceRecords.sessionId, sessionId), eq(attendanceRecords.academyId, academyId)))
        .groupBy(attendanceRecords.status);
      return {
        batchName: session?.batchName ?? null,
        counts: Object.fromEntries(rows.map((row) => [row.status, Number(row.count)])) as Partial<
          Record<"present" | "absent" | "late" | "excused", number>
        >,
      };
    },
    /** Parents and coaches who can see the announcement, matching their notice lists. */
    async listAnnouncementRecipients(academyId: string, announcementId: string) {
      const announcementColumns = {
        ...recipientColumns,
        title: academyAnnouncements.title,
        body: academyAnnouncements.body,
      };
      const parents = await db
        .select(announcementColumns)
        .from(academyAnnouncements)
        .innerJoin(
          users,
          and(eq(users.academyId, academyAnnouncements.academyId), eq(users.role, "parent")),
        )
        .innerJoin(
          guardians,
          and(eq(guardians.userId, users.id), eq(guardians.academyId, users.academyId)),
        )
        .innerJoin(webPushSubscriptions, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            wants("notices"),
            eq(academyAnnouncements.id, announcementId),
            eq(academyAnnouncements.academyId, academyId),
            inArray(academyAnnouncements.audience, ["everyone", "parents"]),
            or(
              sql`${academyAnnouncements.batchId} is null`,
              sql`exists (select 1 from student_guardians sg join enrollments e on e.student_id = sg.student_id where sg.guardian_id = ${guardians.id} and e.batch_id = ${academyAnnouncements.batchId} and e.status = 'active')`,
            ),
          ),
        );
      const coaches = await db
        .select(announcementColumns)
        .from(academyAnnouncements)
        .innerJoin(
          users,
          and(eq(users.academyId, academyAnnouncements.academyId), eq(users.role, "coach")),
        )
        .innerJoin(
          coachProfiles,
          and(eq(coachProfiles.userId, users.id), eq(coachProfiles.academyId, users.academyId)),
        )
        .innerJoin(webPushSubscriptions, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            wants("notices"),
            eq(academyAnnouncements.id, announcementId),
            eq(academyAnnouncements.academyId, academyId),
            inArray(academyAnnouncements.audience, ["everyone", "coaches"]),
            or(
              sql`${academyAnnouncements.batchId} is null`,
              sql`exists (select 1 from batch_coaches bc where bc.coach_id = ${coachProfiles.id} and bc.academy_id = ${academyAnnouncements.academyId} and bc.batch_id = ${academyAnnouncements.batchId})`,
            ),
          ),
        );
      return [...parents, ...coaches];
    },
    /** The person's own active devices, for a test notification. */
    async listUserRecipients(academyId: string, userId: string): Promise<PushRecipient[]> {
      return db
        .select(recipientColumns)
        .from(webPushSubscriptions)
        .innerJoin(users, activeSubscriptionOwner)
        .where(and(eq(webPushSubscriptions.academyId, academyId), eq(webPushSubscriptions.userId, userId)));
    },
    async listStudentParentRecipients(academyId: string, studentId: string) {
      return db
        .select({ ...recipientColumns, studentFirstName: students.firstName })
        .from(studentGuardians)
        .innerJoin(
          students,
          and(eq(students.id, studentGuardians.studentId), eq(students.academyId, studentGuardians.academyId)),
        )
        .innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
        .innerJoin(
          webPushSubscriptions,
          and(
            eq(webPushSubscriptions.userId, guardians.userId),
            eq(webPushSubscriptions.academyId, guardians.academyId),
          ),
        )
        .innerJoin(users, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            wants("progress"),
            eq(studentGuardians.academyId, academyId),
            eq(studentGuardians.studentId, studentId),
            eq(users.role, "parent"),
          ),
        );
    },
    /**
     * Claim scheduled sessions starting within the window that have not had a coach reminder.
     * The update marks them in the same statement, so two API instances never remind twice.
     */
    async claimDueCoachReminders(now: Date, windowMinutes: number) {
      const until = new Date(now.getTime() + windowMinutes * 60_000);
      const claimed = await db
        .update(trainingSessions)
        .set({ coachReminderSentAt: now })
        .where(
          and(
            eq(trainingSessions.status, "scheduled"),
            isNull(trainingSessions.coachReminderSentAt),
            gt(trainingSessions.startsAt, now),
            lte(trainingSessions.startsAt, until),
          ),
        )
        .returning({
          id: trainingSessions.id,
          academyId: trainingSessions.academyId,
          batchId: trainingSessions.batchId,
          startsAt: trainingSessions.startsAt,
          venue: trainingSessions.venue,
        });
      if (claimed.length === 0) return [];
      const details = await db
        .select({
          batchId: batches.id,
          batchName: batches.name,
          timeZone: academies.timezone,
        })
        .from(batches)
        .innerJoin(academies, eq(academies.id, batches.academyId))
        .where(inArray(batches.id, [...new Set(claimed.map((session) => session.batchId))]));
      const byBatch = new Map(details.map((row) => [row.batchId, row]));
      return claimed.map((session) => ({
        ...session,
        batchName: byBatch.get(session.batchId)?.batchName ?? "Your class",
        timeZone: byBatch.get(session.batchId)?.timeZone ?? "UTC",
      }));
    },
    async listBatchCoachRecipients(academyId: string, batchId: string) {
      return db
        .select(recipientColumns)
        .from(batchCoaches)
        .innerJoin(
          coachProfiles,
          and(
            eq(coachProfiles.id, batchCoaches.coachId),
            eq(coachProfiles.academyId, batchCoaches.academyId),
          ),
        )
        .innerJoin(
          webPushSubscriptions,
          and(
            eq(webPushSubscriptions.userId, coachProfiles.userId),
            eq(webPushSubscriptions.academyId, coachProfiles.academyId),
          ),
        )
        .innerJoin(users, activeSubscriptionOwner)
        .leftJoin(notificationPreferences, preferencesOfOwner)
        .where(
          and(
            wants("classReminders"),
            eq(batchCoaches.academyId, academyId),
            eq(batchCoaches.batchId, batchId),
            eq(users.role, "coach"),
          ),
        );
    },
    async getPreferences(academyId: string, userId: string) {
      const [row] = await db
        .select({
          attendance: notificationPreferences.attendance,
          notices: notificationPreferences.notices,
          progress: notificationPreferences.progress,
          classReminders: notificationPreferences.classReminders,
        })
        .from(notificationPreferences)
        .where(
          and(
            eq(notificationPreferences.academyId, academyId),
            eq(notificationPreferences.userId, userId),
          ),
        )
        .limit(1);
      return row ?? defaultPreferences;
    },
    async updatePreferences(
      academyId: string,
      userId: string,
      changes: Partial<Record<PreferenceColumn, boolean>>,
    ) {
      await db
        .insert(notificationPreferences)
        .values({ academyId, userId, ...defaultPreferences, ...changes })
        .onConflictDoUpdate({
          target: notificationPreferences.userId,
          set: { ...changes, updatedAt: new Date() },
        });
    },
    async deactivateEndpoint(endpoint: string) {
      await db
        .update(webPushSubscriptions)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(webPushSubscriptions.endpoint, endpoint));
    },
  };
}

export type PushRepository = ReturnType<typeof createPushRepository>;
