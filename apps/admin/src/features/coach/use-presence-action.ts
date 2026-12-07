"use client";

import { useState } from "react";
import type { TrainingSession } from "@sportdesk/contracts";
import { errorText } from "@/lib/portal-api";
import { useCoach } from "./coach-provider";

/** Check-in/check-out with a per-session busy state and a flash message for the result. */
export function usePresenceAction() {
  const { recordPresence, setFlash } = useCoach();
  const [busySessionId, setBusySessionId] = useState<string | null>(null);

  /** Returns true when it worked, so a caller can move on (for example, open the class). */
  async function run(session: TrainingSession, action: "check-in" | "check-out") {
    setBusySessionId(session.id);
    setFlash(null);
    try {
      await recordPresence(session, action);
      setFlash({
        tone: "success",
        message:
          action === "check-in"
            ? `Checked in to ${session.batchName}.`
            : `Checked out of ${session.batchName}.`,
      });
      return true;
    } catch (caught) {
      setFlash({
        tone: "error",
        message: errorText(caught, action === "check-in" ? "Could not check in." : "Could not check out."),
      });
      return false;
    } finally {
      setBusySessionId(null);
    }
  }

  return { busySessionId, run };
}
