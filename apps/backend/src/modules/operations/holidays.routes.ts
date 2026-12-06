import { Router } from "express";
import { CreateHolidayRequestSchema } from "@sportdesk/contracts";
import { requirePermission } from "../auth/authorization.js";
import { idParam, type OperationsRouterOptions } from "./route-helpers.js";

/** Days the academy is closed. Adding one cancels that day's classes. */
export function createHolidayRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/holidays", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:read");
    const holidays = await options.operations.listHolidays(user.academyId);
    response.status(200).json({ data: { holidays } });
  });

  router.post("/holidays", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const input = CreateHolidayRequestSchema.parse(request.body);
    const holiday = await options.operations.createHoliday({
      ...input,
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(201).json({ data: holiday });
  });

  router.delete("/holidays/:holidayId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const deleted = await options.operations.deleteHoliday(
      user.academyId,
      idParam(request.params.holidayId),
    );
    response.status(200).json({ data: deleted });
  });

  return router;
}
