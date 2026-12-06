import { Router } from "express";
import {
  CreateAcademyBranchRequestSchema,
  UpdateAcademyBranchRequestSchema,
} from "@sportdesk/contracts";
import { requireAnyPermission, requirePermission } from "../auth/authorization.js";
import { idParam, type OperationsRouterOptions } from "./route-helpers.js";

/** Branches: the academy's locations and their check-in geofence. */
export function createBranchRoutes(options: OperationsRouterOptions): Router {
  const router = Router();

  router.get("/branches", async (request, response) => {
    const user = await requireAnyPermission(request, options.auth, ["settings:manage", "schedules:read"]);
    response
      .status(200)
      .json({ data: { branches: await options.operations.listBranches(user.academyId) } });
  });

  router.post("/branches", async (request, response) => {
    const user = await requirePermission(request, options.auth, "settings:manage");
    const input = CreateAcademyBranchRequestSchema.parse(request.body);
    const branch = await options.operations.createBranch({
      ...input,
      academyId: user.academyId,
      createdBy: user.id,
    });
    response.status(201).json({ data: branch });
  });

  router.patch("/branches/:branchId", async (request, response) => {
    const user = await requirePermission(request, options.auth, "settings:manage");
    const changes = UpdateAcademyBranchRequestSchema.parse(request.body);
    const branch = await options.operations.updateBranch({
      academyId: user.academyId,
      branchId: idParam(request.params.branchId),
      changes,
    });
    response.status(200).json({ data: branch });
  });

  return router;
}
