import type { UserRole } from "@sportdesk/contracts";

/** The first screen each role sees after sign-in. */
export function homePathForRole(role: UserRole): string {
  if (role === "coach") return "/coach";
  if (role === "parent") return "/parent";
  return "/dashboard";
}
