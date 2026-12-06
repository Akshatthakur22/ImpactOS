import {
  and,
  asc,
  eq,
  gte,
  lte,
} from "drizzle-orm";
import type {
  UpdateScheduleRequest,
} from "@sportdesk/contracts";
import type { Database } from "../client.js";
import { academyLocalDateTimeToUtc } from "../../modules/operations/academy-time.js";
import {
  academies,
  academyBranches,
  academyHolidays,
  attendanceRecords,
  batchSchedules,
  batches,
  trainingSessions,
} from "../schema.js";
import { OperationsRepositoryError, type AcademyContext } from "./shared.js";

/** Weekly schedules and the classes (sessions) made from them. */
export function createScheduleQueries(db: Database) {
  return {
    async listSchedules(academyId: string) {
      return db
        .select({
          id: batchSchedules.id,
          batchId: batches.id,
          batchName: batches.name,
          branchId: batchSchedules.branchId,
          branchName: academyBranches.name,
          dayOfWeek: batchSchedules.dayOfWeek,
          startTime: batchSchedules.startTime,
          endTime: batchSchedules.endTime,
          venue: batchSchedules.venue,
          isActive: batchSchedules.isActive,
        })
        .from(batchSchedules)
        .innerJoin(batches, eq(batchSchedules.batchId, batches.id))
        .leftJoin(
          academyBranches,
          and(
            eq(batchSchedules.branchId, academyBranches.id),
            eq(batchSchedules.academyId, academyBranches.academyId),
          ),
        )
        .where(eq(batchSchedules.academyId, academyId))
        .orderBy(asc(batchSchedules.dayOfWeek), asc(batchSchedules.startTime));
    },

    async updateSchedule(input: {
      academyId: string;
      scheduleId: string;
      changes: UpdateScheduleRequest;
    }) {
      const [current] = await db
        .select({ batchId: batchSchedules.batchId, branchId: batchSchedules.branchId })
        .from(batchSchedules)
        .where(
          and(
            eq(batchSchedules.id, input.scheduleId),
            eq(batchSchedules.academyId, input.academyId),
          ),
        )
        .limit(1);
      if (!current) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      if (input.changes.isActive !== false) {
        const nextBatchId = input.changes.batchId ?? current.batchId;
        const [batch] = await db
          .select({ id: batches.id })
          .from(batches)
          .where(
            and(
              eq(batches.id, nextBatchId),
              eq(batches.academyId, input.academyId),
              eq(batches.isActive, true),
            ),
          )
          .limit(1);
        if (!batch) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
        const nextBranchId =
          input.changes.branchId === undefined ? current.branchId : input.changes.branchId;
        if (nextBranchId) {
          const [branch] = await db
            .select({ id: academyBranches.id })
            .from(academyBranches)
            .where(
              and(
                eq(academyBranches.id, nextBranchId),
                eq(academyBranches.academyId, input.academyId),
                eq(academyBranches.isActive, true),
              ),
            )
            .limit(1);
          if (!branch) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
        }
      }
      const [schedule] = await db
        .update(batchSchedules)
        .set({ ...input.changes, updatedAt: new Date() })
        .where(
          and(
            eq(batchSchedules.id, input.scheduleId),
            eq(batchSchedules.academyId, input.academyId),
          ),
        )
        .returning({ id: batchSchedules.id });
      if (!schedule) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      return (await this.listSchedules(input.academyId)).find(
        (item) => item.id === input.scheduleId,
      )!;
    },

    async createSchedule(
      input: AcademyContext & {
        batchId: string;
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        venue?: string;
        branchId?: string | null;
      },
    ) {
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
      if (input.branchId) {
        const [branch] = await db
          .select({ id: academyBranches.id })
          .from(academyBranches)
          .where(
            and(
              eq(academyBranches.id, input.branchId),
              eq(academyBranches.academyId, input.academyId),
              eq(academyBranches.isActive, true),
            ),
          )
          .limit(1);
        if (!branch) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      }
      const [schedule] = await db.insert(batchSchedules).values(input).returning({
        id: batchSchedules.id,
        batchId: batchSchedules.batchId,
        branchId: batchSchedules.branchId,
        dayOfWeek: batchSchedules.dayOfWeek,
        startTime: batchSchedules.startTime,
        endTime: batchSchedules.endTime,
        venue: batchSchedules.venue,
        isActive: batchSchedules.isActive,
      });
      if (!schedule) throw new Error("Schedule insert returned no record.");
      const [branch] = schedule.branchId
        ? await db
            .select({ name: academyBranches.name })
            .from(academyBranches)
            .where(
              and(
                eq(academyBranches.id, schedule.branchId),
                eq(academyBranches.academyId, input.academyId),
              ),
            )
            .limit(1)
        : [];
      return {
        ...schedule,
        branchName: branch?.name ?? null,
        batchName:
          (
            await db
              .select({ name: batches.name })
              .from(batches)
              .where(eq(batches.id, schedule.batchId))
              .limit(1)
          )[0]?.name ?? "",
      };
    },

    async createSession(
      input: AcademyContext & { scheduleId: string; startsAt: Date; endsAt: Date },
    ) {
      const [schedule] = await db
        .select({
          id: batchSchedules.id,
          batchId: batchSchedules.batchId,
          venue: batchSchedules.venue,
          branchId: batchSchedules.branchId,
          branchName: academyBranches.name,
          branchIsActive: academyBranches.isActive,
        })
        .from(batchSchedules)
        .leftJoin(
          academyBranches,
          and(
            eq(batchSchedules.branchId, academyBranches.id),
            eq(batchSchedules.academyId, academyBranches.academyId),
          ),
        )
        .where(
          and(
            eq(batchSchedules.id, input.scheduleId),
            eq(batchSchedules.academyId, input.academyId),
            eq(batchSchedules.isActive, true),
          ),
        )
        .limit(1);
      if (!schedule) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      if (schedule.branchId && !schedule.branchIsActive) {
        throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      }
      const [session] = await db
        .insert(trainingSessions)
        .values({
          ...input,
          batchId: schedule.batchId,
          scheduleId: schedule.id,
          branchId: schedule.branchId,
          venue: schedule.venue,
        })
        .returning({
          id: trainingSessions.id,
          batchId: trainingSessions.batchId,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          venue: trainingSessions.venue,
          status: trainingSessions.status,
        });
      if (!session) throw new Error("Session insert returned no record.");
      const [batch] = await db
        .select({ name: batches.name })
        .from(batches)
        .where(eq(batches.id, session.batchId))
        .limit(1);
      return { ...session, batchName: batch?.name ?? "", branchName: schedule.branchName };
    },

    async listSessions(academyId: string, from: Date, to: Date) {
      return db
        .select({
          id: trainingSessions.id,
          batchId: trainingSessions.batchId,
          scheduleId: trainingSessions.scheduleId,
          batchName: batches.name,
          branchName: academyBranches.name,
          startsAt: trainingSessions.startsAt,
          endsAt: trainingSessions.endsAt,
          venue: trainingSessions.venue,
          status: trainingSessions.status,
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
        .where(
          and(
            eq(trainingSessions.academyId, academyId),
            gte(trainingSessions.startsAt, from),
            lte(trainingSessions.startsAt, to),
          ),
        )
        .orderBy(asc(trainingSessions.startsAt));
    },

    async updateSession(input: {
      academyId: string;
      sessionId: string;
      startsAt?: Date;
      endsAt?: Date;
      cancel?: boolean;
    }) {
      return db.transaction(async (tx) => {
        const [session] = await tx
          .select({ id: trainingSessions.id, status: trainingSessions.status })
          .from(trainingSessions)
          .where(
            and(
              eq(trainingSessions.id, input.sessionId),
              eq(trainingSessions.academyId, input.academyId),
            ),
          )
          .for("update")
          .limit(1);
        if (!session) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
        if (session.status !== "scheduled")
          throw new OperationsRepositoryError("SESSION_NOT_RESCHEDULABLE");
        const [attendance] = await tx
          .select({ id: attendanceRecords.id })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.sessionId, session.id),
              eq(attendanceRecords.academyId, input.academyId),
            ),
          )
          .limit(1);
        if (attendance) throw new OperationsRepositoryError("SESSION_NOT_RESCHEDULABLE");
        const [updated] = await tx
          .update(trainingSessions)
          .set({
            ...(input.cancel
              ? { status: "cancelled" as const }
              : { startsAt: input.startsAt!, endsAt: input.endsAt! }),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(trainingSessions.id, session.id),
              eq(trainingSessions.academyId, input.academyId),
            ),
          )
          .returning({
            id: trainingSessions.id,
            batchId: trainingSessions.batchId,
            scheduleId: trainingSessions.scheduleId,
            branchId: trainingSessions.branchId,
            startsAt: trainingSessions.startsAt,
            endsAt: trainingSessions.endsAt,
            venue: trainingSessions.venue,
            status: trainingSessions.status,
          });
        if (!updated) throw new Error("Session update returned no record.");
        const [batch] = await tx
          .select({ name: batches.name })
          .from(batches)
          .where(eq(batches.id, updated.batchId))
          .limit(1);
        const { branchId, ...rescheduled } = updated;
        const [branch] = branchId
          ? await tx
              .select({ name: academyBranches.name })
              .from(academyBranches)
              .where(
                and(eq(academyBranches.id, branchId), eq(academyBranches.academyId, input.academyId)),
              )
              .limit(1)
          : [];
        return { ...rescheduled, batchName: batch?.name ?? "", branchName: branch?.name ?? null };
      });
    },

    async generateSessions(input: {
      academyId: string;
      createdBy: string;
      from: string;
      to: string;
    }) {
      const [academy] = await db
        .select({ timezone: academies.timezone })
        .from(academies)
        .where(eq(academies.id, input.academyId))
        .limit(1);
      if (!academy) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      const schedules = await db
        .select({
          id: batchSchedules.id,
          batchId: batchSchedules.batchId,
          dayOfWeek: batchSchedules.dayOfWeek,
          startTime: batchSchedules.startTime,
          endTime: batchSchedules.endTime,
          venue: batchSchedules.venue,
          branchId: batchSchedules.branchId,
          branchIsActive: academyBranches.isActive,
        })
        .from(batchSchedules)
        .innerJoin(
          batches,
          and(
            eq(batchSchedules.batchId, batches.id),
            eq(batchSchedules.academyId, batches.academyId),
          ),
        )
        .leftJoin(
          academyBranches,
          and(
            eq(batchSchedules.branchId, academyBranches.id),
            eq(batchSchedules.academyId, academyBranches.academyId),
          ),
        )
        .where(
          and(
            eq(batchSchedules.academyId, input.academyId),
            eq(batchSchedules.isActive, true),
            eq(batches.isActive, true),
          ),
        );
      const holidays = await db
        .select({ date: academyHolidays.date })
        .from(academyHolidays)
        .where(
          and(
            eq(academyHolidays.academyId, input.academyId),
            gte(academyHolidays.date, input.from),
            lte(academyHolidays.date, input.to),
          ),
        );
      const closed = new Set(holidays.map((holiday) => holiday.date));
      const candidates: Array<typeof trainingSessions.$inferInsert> = [];
      const fromDay = new Date(`${input.from}T00:00:00.000Z`);
      const toDay = new Date(`${input.to}T00:00:00.000Z`);
      for (let day = fromDay; day <= toDay; day = new Date(day.getTime() + 86_400_000)) {
        const date = day.toISOString().slice(0, 10);
        if (closed.has(date)) continue;
        for (const schedule of schedules) {
          if (
            schedule.dayOfWeek !== day.getUTCDay() ||
            (schedule.branchId && !schedule.branchIsActive)
          )
            continue;
          try {
            candidates.push({
              academyId: input.academyId,
              batchId: schedule.batchId,
              scheduleId: schedule.id,
              branchId: schedule.branchId,
              startsAt: academyLocalDateTimeToUtc(date, schedule.startTime, academy.timezone),
              endsAt: academyLocalDateTimeToUtc(date, schedule.endTime, academy.timezone),
              venue: schedule.venue,
              createdBy: input.createdBy,
            });
          } catch (error) {
            if (!(error instanceof RangeError)) throw error;
          }
        }
      }
      if (!candidates.length) return { createdCount: 0 };
      return db.transaction(async (tx) => {
        let createdCount = 0;
        for (let index = 0; index < candidates.length; index += 500) {
          const chunk = candidates.slice(index, index + 500);
          const inserted = await tx
            .insert(trainingSessions)
            .values(chunk)
            .onConflictDoNothing()
            .returning({ id: trainingSessions.id });
          createdCount += inserted.length;
        }
        return { createdCount };
      });
    },
  };
}
