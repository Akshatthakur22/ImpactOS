import type { Database } from "./client.js";
import { createAttendanceQueries } from "./operations/attendance.js";
import { createBranchQueries } from "./operations/branches.js";
import { createCoachClassQueries } from "./operations/coach-classes.js";
import { createCoachQueries } from "./operations/coaches.js";
import { createHolidayQueries } from "./operations/holidays.js";
import { createScheduleQueries } from "./operations/schedules.js";

export { OperationsRepositoryError } from "./operations/shared.js";

/**
 * Data access for academy operations, one file per area in ./operations. Combined into one
 * object so the operations service sees a single repository.
 */
export function createOperationsRepository(db: Database) {
  return {
    ...createBranchQueries(db),
    ...createCoachQueries(db),
    ...createScheduleQueries(db),
    ...createHolidayQueries(db),
    ...createAttendanceQueries(db),
    ...createCoachClassQueries(db),
  };
}

export type OperationsRepository = ReturnType<typeof createOperationsRepository>;
