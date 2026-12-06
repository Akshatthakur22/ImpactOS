import { Router } from "express";
import {
  CreateScheduleRequestSchema,
  CreateSessionRequestSchema,
  GenerateSessionsRequestSchema,
  RescheduleSessionRequestSchema,
  UpdateScheduleRequestSchema,
} from "@sportdesk/contracts";
import { requirePermission } from "../auth/authorization.js";
import { idParam, sessionRange, type OperationsRouterOptions } from "./route-helpers.js";

/** Weekly schedules and the classes (sessions) made from them. */
export function createScheduleRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/schedules", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:read");
    response
      .status(200)
      .json({ data: { schedules: await options.operations.listSchedules(user.academyId) } });
  });

  router.post("/schedules", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const input = CreateScheduleRequestSchema.parse(request.body);
    const schedule = await options.operations.createSchedule({
      ...input,
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(201).json({ data: schedule });
  });

  router.patch("/schedules/:scheduleId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const changes = UpdateScheduleRequestSchema.parse(request.body);
    const schedule = await options.operations.updateSchedule({
      academyId: user.academyId,
      scheduleId: idParam(request.params.scheduleId),
      changes,
    });
    response.status(200).json({ data: schedule });
  });

  router.post("/schedules/generate-sessions", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const input = GenerateSessionsRequestSchema.parse(request.body);
    const result = await options.operations.generateSessions({
      ...input,
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(200).json({ data: result });
  });

  router.post("/schedules/:scheduleId/sessions", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const input = CreateSessionRequestSchema.parse(request.body);
    const session = await options.operations.createSession({
      ...input,
      scheduleId: idParam(request.params.scheduleId),
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(201).json({ data: session });
  });

  router.get("/sessions", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:read");
    const { from, to } = sessionRange(request);
    response.status(200).json({
      data: { sessions: await options.operations.listSessions(user.academyId, from, to) },
    });
  });

  router.patch("/sessions/:sessionId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const input = RescheduleSessionRequestSchema.parse(request.body);
    const session = await options.operations.rescheduleSession({
      ...input,
      academyId: user.academyId,
      sessionId: idParam(request.params.sessionId),
    });
    response.status(200).json({ data: session });
  });

  router.post("/sessions/:sessionId/cancel", async (request, response) => {
    const user = await requirePermission(request, options.auth, "schedules:write");
    const session = await options.operations.cancelSession({
      academyId: user.academyId,
      sessionId: idParam(request.params.sessionId),
    });
    response.status(200).json({ data: session });
  });

  return router;
}
