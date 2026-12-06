import { Router } from "express";
import { z } from "zod";
import { CorrectAttendanceRequestSchema } from "@sportdesk/contracts";
import { requireAnyPermission, requirePermission } from "../auth/authorization.js";
import {
  attendanceRange,
  idParam,
  sessionRange,
  type OperationsRouterOptions,
} from "./route-helpers.js";

const optionalId = (value: unknown) =>
  typeof value === "string" ? z.string().uuid().parse(value) : undefined;

/** Attendance review for the academy office: lists, summaries and corrections. */
export function createAttendanceRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/attendance", async (request, response) => {
    const user = await requireAnyPermission(request, options.auth, ["attendance:read", "reports:read"]);
    const { from, to } = attendanceRange(request);
    const { offset, limit } = z
      .object({
        offset: z.coerce.number().int().min(0).default(0),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      })
      .parse(request.query);
    const batchId = optionalId(request.query.batchId);
    const recordedBy = optionalId(request.query.recordedBy);
    const sessionId = optionalId(request.query.sessionId);
    const records = await options.operations.listAttendance(user.academyId, from, to, {
      ...(batchId ? { batchId } : {}),
      ...(recordedBy ? { recordedBy } : {}),
      ...(sessionId ? { sessionId } : {}),
      offset,
      limit,
    });
    response.status(200).json({ data: records });
  });

  router.get("/attendance/sessions", async (request, response) => {
    const user = await requirePermission(request, options.auth, "attendance:read");
    const { from, to } = sessionRange(request);
    const sessions = await options.operations.listAttendanceSessions(
      user.academyId,
      from,
      to,
      optionalId(request.query.batchId),
    );
    response.status(200).json({ data: { sessions } });
  });

  router.patch("/attendance/:attendanceId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "attendance:correct");
    const input = CorrectAttendanceRequestSchema.parse(request.body);
    const correction = await options.operations.correctAttendance({
      ...input,
      academyId: user.academyId,
      correctedBy: user.id,
      attendanceId: idParam(request.params.attendanceId),
    });
    response.status(200).json({ data: correction });
  });

  router.get("/attendance/:attendanceId/corrections", async (request, response) => {
    const user = await requirePermission(request, options.auth, "attendance:read");
    const corrections = await options.operations.listAttendanceCorrections(
      user.academyId,
      idParam(request.params.attendanceId),
    );
    response.status(200).json({ data: { corrections } });
  });

  return router;
}
