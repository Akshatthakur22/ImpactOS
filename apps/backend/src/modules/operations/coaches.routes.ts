import { Router } from "express";
import {
  AssignCoachRequestSchema,
  CreateCoachRequestSchema,
  UpdateCoachRequestSchema,
} from "@sportdesk/contracts";
import { requirePermission } from "../auth/authorization.js";
import { idParam, type OperationsRouterOptions } from "./route-helpers.js";

/** Coaches: accounts, profiles, and which batches they teach. */
export function createCoachRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/coaches", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:read");
    response
      .status(200)
      .json({ data: { coaches: await options.operations.listCoaches(user.academyId) } });
  });

  router.get("/coaches/:coachId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:read");
    const coachId = idParam(request.params.coachId);
    response
      .status(200)
      .json({ data: await options.operations.getCoachDetail(user.academyId, coachId) });
  });

  router.post("/coaches", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:write");
    const input = CreateCoachRequestSchema.parse(request.body);
    const coach = await options.operations.createCoach({
      ...input,
      academyId: user.academyId,
      academyName: user.academyName,
      createdBy: user.id,
    });
    response.status(201).json({ data: coach });
  });

  router.patch("/coaches/:coachId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:write");
    const coachId = idParam(request.params.coachId);
    const changes = UpdateCoachRequestSchema.parse(request.body);
    const result = await options.operations.updateCoach({
      academyId: user.academyId,
      coachId,
      changes,
    });
    response.status(200).json({ data: result });
  });

  router.delete("/coaches/:coachId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:write");
    const coachId = idParam(request.params.coachId);
    response
      .status(200)
      .json({ data: await options.operations.deleteCoach({ academyId: user.academyId, coachId }) });
  });

  router.post("/batches/:batchId/coaches", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:write");
    const input = AssignCoachRequestSchema.parse(request.body);
    const assignment = await options.operations.assignCoach({
      ...input,
      batchId: idParam(request.params.batchId),
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(201).json({ data: assignment });
  });

  router.delete("/batches/:batchId/coaches/:coachId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "coaches:write");
    response.status(200).json({
      data: await options.operations.unassignCoach({
        academyId: user.academyId,
        batchId: idParam(request.params.batchId),
        coachId: idParam(request.params.coachId),
      }),
    });
  });

  return router;
}
