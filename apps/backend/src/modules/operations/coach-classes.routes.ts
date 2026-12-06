import { Router } from "express";
import {
  CoachCheckInRequestSchema,
  RecordAttendanceRequestSchema,
  UpdateCoachProfileRequestSchema,
} from "@sportdesk/contracts";
import { OperationsError } from "./operations.service.js";
import {
  coachFromRequest,
  dateQuery,
  idParam,
  type OperationsRouterOptions,
} from "./route-helpers.js";

const DAY_MS = 86_400_000;

/**
 * The coach app: today's classes, roster, check-in and check-out, attendance, and finishing a
 * class. Every route is for the signed-in coach and only reaches classes of batches they teach.
 */
export function createCoachClassRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/coach/me/sessions", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const now = new Date();
    const from = dateQuery(request.query.from, new Date(now.getTime() - DAY_MS));
    const to = dateQuery(request.query.to, new Date(now.getTime() + 14 * DAY_MS));
    const sessions = await options.operations.listCoachSessions(user.academyId, user.id, from, to);
    response.status(200).json({ data: { sessions } });
  });

  router.get("/coach/me/students", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const students = await options.operations.listCoachStudents(user.academyId, user.id);
    response.status(200).json({ data: { students } });
  });

  router.put("/coach/me/profile", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const input = UpdateCoachProfileRequestSchema.parse(request.body);
    const profile = await options.operations.updateCoachSelfProfile(
      user.academyId,
      user.id,
      input.displayName,
    );
    response.status(200).json({ data: profile });
  });

  router.get("/coach/sessions/:sessionId/roster", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const roster = await options.operations.getSessionRoster(
      user.academyId,
      idParam(request.params.sessionId),
      user.id,
    );
    response.status(200).json({ data: roster });
  });

  router.post("/coach/sessions/:sessionId/check-in", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const position = CoachCheckInRequestSchema.parse(request.body);
    const presence = await options.operations.checkInCoach(
      user.academyId,
      idParam(request.params.sessionId),
      user.id,
      position,
    );
    response.status(200).json({ data: presence });
  });

  router.post("/coach/sessions/:sessionId/check-out", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const presence = await options.operations.checkOutCoach(
      user.academyId,
      idParam(request.params.sessionId),
      user.id,
    );
    response.status(200).json({ data: presence });
  });

  router.put("/coach/sessions/:sessionId/attendance", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const input = RecordAttendanceRequestSchema.parse(request.body);
    const records = await options.operations.recordAttendance({
      ...input,
      academyId: user.academyId,
      sessionId: idParam(request.params.sessionId),
      userId: user.id,
    });
    response.status(200).json({ data: { records } });
  });

  router.post("/coach/sessions/:sessionId/complete", async (request, response) => {
    const user = await coachFromRequest(request, options.auth);
    const session = await options.operations.completeSession(
      user.academyId,
      idParam(request.params.sessionId),
      user.id,
    );
    if (!session) throw new OperationsError(404, "SESSION_NOT_FOUND", "The session was not found.");
    if (options.push) {
      try {
        await options.push.attendanceRecorded(user.academyId, session.id);
      } catch (error) {
        console.warn(
          "Attendance push alert could not be queued.",
          error instanceof Error ? error.message : "unknown error",
        );
      }
    }
    response.status(200).json({ data: session });
  });

  return router;
}
