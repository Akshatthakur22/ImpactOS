import type { TrainingSession } from "@sportdesk/contracts";

/** Check-in opens this long before a class starts (enforced by the API). */
export const CHECK_IN_OPENS_MS = 15 * 60_000;

export function sessionPhase(session: TrainingSession, now: number) {
  if (session.status === "cancelled") return { key: "cancelled", label: "Cancelled" } as const;
  if (session.status === "completed") return { key: "completed", label: "Completed" } as const;
  const start = Date.parse(session.startsAt);
  const end = Date.parse(session.endsAt);
  if (now > end) return { key: "pending", label: "Attendance due" } as const;
  if (now >= start) return { key: "active", label: "In progress" } as const;
  return { key: "scheduled", label: "Scheduled" } as const;
}

export function canCheckIn(session: TrainingSession, now: number) {
  if (session.status !== "scheduled" || session.coachCheckedInAt) return false;
  return now >= Date.parse(session.startsAt) - CHECK_IN_OPENS_MS && now <= Date.parse(session.endsAt);
}

export function canCheckOut(session: TrainingSession, now: number) {
  return (
    session.status === "scheduled" &&
    Boolean(session.coachCheckedInAt) &&
    !session.coachCheckedOutAt &&
    now >= Date.parse(session.startsAt)
  );
}
