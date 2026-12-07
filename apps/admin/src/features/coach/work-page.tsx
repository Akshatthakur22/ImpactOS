"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { PageHeading, Panel, SectionHeading, Spinner } from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";
import { formatDate, formatTime, sameAcademyDay } from "./coach-time";
import { canCheckIn, canCheckOut } from "./session-status";
import { useNow } from "./use-now";
import { usePresenceAction } from "./use-presence-action";

export default function CoachWorkPage() {
  const { sessions, timeZone, loading } = useCoach();
  const now = useNow();
  const presence = usePresenceAction();
  const router = useRouter();

  const today = useMemo(
    () => sessions.filter((session) => sameAcademyDay(session.startsAt, timeZone, new Date(now))),
    [sessions, timeZone, now],
  );
  const active = today.find((session) => canCheckOut(session, now));
  const ready = today.find((session) => canCheckIn(session, now));
  const past = sessions.filter((session) => Date.parse(session.startsAt) <= now);
  const checkIns = past.filter((session) => session.coachCheckedInAt);
  const completed = past.filter((session) => session.status === "completed");
  const recentShifts = [...checkIns]
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 10);

  if (loading) return <Spinner label="Loading your work…" />;

  return (
    <>
      <PageHeading title="My work" description="Check-in times and classes you’ve taught." />

      <Panel className="p-5">
        <h2 className="font-semibold">{active ? `On duty: ${active.batchName}` : "Not checked in"}</h2>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          {active
            ? `Checked in at ${formatTime(active.coachCheckedInAt!, timeZone)}.`
            : ready
              ? `Check-in is open for ${ready.batchName}.`
              : "Check-in opens 15 minutes before each class."}
        </p>
        {active ? (
          <Button
            variant="outline"
            className="mt-4 w-full"
            disabled={presence.busySessionId === active.id}
            onClick={() => void presence.run(active, "check-out")}
          >
            {presence.busySessionId === active.id ? "Checking out…" : "Check out"}
          </Button>
        ) : ready ? (
          <Button
            className="mt-4 w-full"
            disabled={presence.busySessionId === ready.id}
            onClick={async () => {
              if (await presence.run(ready, "check-in")) router.push(`/coach/classes/${ready.id}`);
            }}
          >
            <Icon name="map-pin" size={17} />
            {presence.busySessionId === ready.id ? "Checking your location…" : `Check in to ${ready.batchName}`}
          </Button>
        ) : null}
      </Panel>

      <SectionHeading title="Last 11 weeks" />
      <dl className="grid grid-cols-2 gap-2">
        <Panel as="div">
          <dt className="text-sm text-text-secondary">Classes checked in</dt>
          <dd className="mt-1 text-2xl font-bold">{checkIns.length}</dd>
        </Panel>
        <Panel as="div">
          <dt className="text-sm text-text-secondary">Classes completed</dt>
          <dd className="mt-1 text-2xl font-bold">{completed.length}</dd>
        </Panel>
      </dl>

      <SectionHeading title="Recent check-ins" />
      {recentShifts.length ? (
        <Panel className="p-0">
          <ul className="divide-y divide-line">
            {recentShifts.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{session.batchName}</span>
                  <span className="text-text-secondary">{formatDate(session.startsAt, timeZone)}</span>
                </span>
                <span className="shrink-0 text-right text-text-secondary">
                  {formatTime(session.coachCheckedInAt!, timeZone)}
                  {" – "}
                  {session.coachCheckedOutAt ? formatTime(session.coachCheckedOutAt, timeZone) : "no check-out"}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : (
        <p className="text-sm text-text-secondary">No check-ins recorded yet.</p>
      )}

      <SectionHeading title="How check-in works" />
      <Panel className="space-y-3 text-sm leading-6 text-text-secondary">
        <p className="flex gap-3">
          <Icon name="clock" size={17} className="mt-1 shrink-0 text-accent" />
          Check-in opens 15 minutes before a class and closes when it ends.
        </p>
        <p className="flex gap-3">
          <Icon name="map-pin" size={17} className="mt-1 shrink-0 text-accent" />
          Sport Desk asks for your location when you check in. If your branch has a check-in area,
          you need to be inside it.
        </p>
        <p className="flex gap-3">
          <Icon name="shield" size={17} className="mt-1 shrink-0 text-muted" />
          Missed check-ins and corrections are handled by the academy office.
        </p>
      </Panel>
    </>
  );
}
