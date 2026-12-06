import { Router } from "express";
import { createAttendanceRoutes } from "./attendance.routes.js";
import { createBranchRoutes } from "./branches.routes.js";
import { createCoachClassRoutes } from "./coach-classes.routes.js";
import { createCoachRoutes } from "./coaches.routes.js";
import { createHolidayRoutes } from "./holidays.routes.js";
import type { OperationsRouterOptions } from "./route-helpers.js";
import { createScheduleRoutes } from "./schedules.routes.js";

/**
 * Academy operations API, one router per area: branches, coaches, schedules and classes, holidays,
 * attendance review, and the coach app.
 */
export function createOperationsRouter(options: OperationsRouterOptions): Router {
  const router = Router();
  router.use(createBranchRoutes(options));
  router.use(createCoachRoutes(options));
  router.use(createScheduleRoutes(options));
  router.use(createHolidayRoutes(options));
  router.use(createAttendanceRoutes(options));
  router.use(createCoachClassRoutes(options));
  return router;
}
