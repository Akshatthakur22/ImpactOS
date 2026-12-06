import { and, asc, eq, notExists, sql } from "drizzle-orm";
import type { Database } from "../client.js";
import { academies, academyHolidays, attendanceRecords, trainingSessions } from "../schema.js";
import { OperationsRepositoryError, type AcademyContext } from "./shared.js";

const holidayColumns = {
  id: academyHolidays.id,
  date: academyHolidays.date,
  name: academyHolidays.name,
};

/** Days the academy is closed. */
export function createHolidayQueries(db: Database) {
  return {
    listHolidays(academyId: string) {
      return db
        .select(holidayColumns)
        .from(academyHolidays)
        .where(eq(academyHolidays.academyId, academyId))
        .orderBy(asc(academyHolidays.date));
    },

    /**
     * Adds the holiday and cancels that day's scheduled classes, in one transaction. Classes that
     * already have attendance are left alone, the same rule as cancelling a single class.
     */
    createHoliday(input: AcademyContext & { date: string; name: string }) {
      return db.transaction(async (tx) => {
        const [academy] = await tx
          .select({ timezone: academies.timezone })
          .from(academies)
          .where(eq(academies.id, input.academyId))
          .limit(1);
        if (!academy) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
        const [holiday] = await tx
          .insert(academyHolidays)
          .values({
            academyId: input.academyId,
            date: input.date,
            name: input.name,
            createdBy: input.createdBy,
          })
          .returning(holidayColumns);
        if (!holiday) throw new Error("Holiday insert returned no record.");
        const cancelled = await tx
          .update(trainingSessions)
          .set({ status: "cancelled", updatedAt: new Date() })
          .where(
            and(
              eq(trainingSessions.academyId, input.academyId),
              eq(trainingSessions.status, "scheduled"),
              sql`(${trainingSessions.startsAt} at time zone ${academy.timezone})::date = ${input.date}`,
              notExists(
                tx
                  .select({ id: attendanceRecords.id })
                  .from(attendanceRecords)
                  .where(
                    and(
                      eq(attendanceRecords.sessionId, trainingSessions.id),
                      eq(attendanceRecords.academyId, input.academyId),
                    ),
                  ),
              ),
            ),
          )
          .returning({ id: trainingSessions.id });
        return { ...holiday, cancelledSessions: cancelled.length };
      });
    },

    /** Removes the holiday. Classes it cancelled stay cancelled. */
    async deleteHoliday(academyId: string, holidayId: string) {
      const [deleted] = await db
        .delete(academyHolidays)
        .where(and(eq(academyHolidays.id, holidayId), eq(academyHolidays.academyId, academyId)))
        .returning({ id: academyHolidays.id });
      if (!deleted) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      return deleted;
    },
  };
}
