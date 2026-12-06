import {
  and,
  asc,
  eq,
} from "drizzle-orm";
import type {
  CreateAcademyBranchRequest,
  UpdateAcademyBranchRequest,
} from "@sportdesk/contracts";
import type { Database } from "../client.js";
import {
  academyBranches,
} from "../schema.js";
import { OperationsRepositoryError, type AcademyContext } from "./shared.js";

/** Branches: the academy's locations and their check-in geofence. */
export function createBranchQueries(db: Database) {
  return {
    async listBranches(academyId: string) {
      return db
        .select({
          id: academyBranches.id,
          name: academyBranches.name,
          address: academyBranches.address,
          geofenceLatitude: academyBranches.geofenceLatitude,
          geofenceLongitude: academyBranches.geofenceLongitude,
          geofenceRadiusMeters: academyBranches.geofenceRadiusMeters,
          isActive: academyBranches.isActive,
        })
        .from(academyBranches)
        .where(eq(academyBranches.academyId, academyId))
        .orderBy(asc(academyBranches.isActive), asc(academyBranches.name));
    },

    async createBranch(input: CreateAcademyBranchRequest & AcademyContext) {
      const [branch] = await db
        .insert(academyBranches)
        .values({
          academyId: input.academyId,
          createdBy: input.createdBy,
          name: input.name,
          address: input.address || null,
          geofenceLatitude: input.geofenceLatitude ?? null,
          geofenceLongitude: input.geofenceLongitude ?? null,
          ...(input.geofenceRadiusMeters ? { geofenceRadiusMeters: input.geofenceRadiusMeters } : {}),
        })
        .returning({
          id: academyBranches.id,
          name: academyBranches.name,
          address: academyBranches.address,
          geofenceLatitude: academyBranches.geofenceLatitude,
          geofenceLongitude: academyBranches.geofenceLongitude,
          geofenceRadiusMeters: academyBranches.geofenceRadiusMeters,
          isActive: academyBranches.isActive,
        });
      if (!branch) throw new Error("Branch insert returned no record.");
      return branch;
    },

    async updateBranch(input: {
      academyId: string;
      branchId: string;
      changes: UpdateAcademyBranchRequest;
    }) {
      const [branch] = await db
        .update(academyBranches)
        .set({ ...input.changes, updatedAt: new Date() })
        .where(
          and(
            eq(academyBranches.id, input.branchId),
            eq(academyBranches.academyId, input.academyId),
          ),
        )
        .returning({
          id: academyBranches.id,
          name: academyBranches.name,
          address: academyBranches.address,
          geofenceLatitude: academyBranches.geofenceLatitude,
          geofenceLongitude: academyBranches.geofenceLongitude,
          geofenceRadiusMeters: academyBranches.geofenceRadiusMeters,
          isActive: academyBranches.isActive,
        });
      if (!branch) throw new OperationsRepositoryError("RELATED_RECORD_NOT_FOUND");
      return branch;
    },
  };
}
