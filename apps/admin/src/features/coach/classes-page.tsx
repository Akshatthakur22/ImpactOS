"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, LinkPanel, PageHeading, Spinner } from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";
import { formatDate, formatTime, venueLabel } from "./coach-time";
import { sessionPhase } from "./session-status";
import { useNow } from "./use-now";

type View = "upcoming" | "history";

export default function CoachClassesPage() {
  const { sessions, timeZone, loading } = useCoach();
  const now = useNow();
  const [view, setView] = useState<View>("upcoming");

  const visible = useMemo(() => {
    const filtered = sessions.filter((session) =>
      view === "upcoming" ? session.status === "scheduled" : session.status !== "scheduled",
    );
    return filtered.sort((a, b) =>
      view === "upcoming"
        ? Date.parse(a.startsAt) - Date.parse(b.startsAt)
        : Date.parse(b.startsAt) - Date.parse(a.startsAt),
    );
  }, [sessions, view]);

  return (
    <>
      <PageHeading title="Classes" description="Your assigned classes for the next two weeks and recent history." />
      <div role="tablist" aria-label="Class list" className="mb-4 grid grid-cols-2 rounded-xl bg-[#e9e9ee] p-1">
        {(
          [
            ["upcoming", "Upcoming"],
            ["history", "History"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`min-h-10 rounded-lg text-sm font-semibold transition ${
              view === id ? "bg-white text-foreground shadow-sm" : "text-text-secondary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner label="Loading classes…" />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="calendar"
          title={view === "upcoming" ? "No upcoming classes" : "No class history yet"}
          detail={
            view === "upcoming"
              ? "Classes assigned to you will appear here."
              : "Completed and cancelled classes from the last 11 weeks appear here."
          }
        />
      ) : (
        <ul className="space-y-2">
          {visible.map((session) => {
            const phase = sessionPhase(session, now);
            return (
              <li key={session.id}>
                <LinkPanel href={`/coach/classes/${session.id}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-text-secondary">
                      {formatDate(session.startsAt, timeZone)} · {formatTime(session.startsAt, timeZone)}
                    </p>
                    <StatusBadge status={phase.key} label={phase.label} />
                  </div>
                  <p className="mt-1.5 font-semibold">{session.batchName}</p>
                  <p className="mt-0.5 truncate text-sm text-text-secondary">{venueLabel(session)}</p>
                </LinkPanel>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
