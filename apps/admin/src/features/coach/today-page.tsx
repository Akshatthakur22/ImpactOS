"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { InstallNudge } from "@/features/pwa/install-card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  EmptyState,
  LinkPanel,
  PageHeading,
  Panel,
  SectionHeading,
  Spinner,
} from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";
import { formatLongToday, formatTime, sameAcademyDay, venueLabel } from "./coach-time";
import { canCheckIn, canCheckOut, sessionPhase } from "./session-status";
import { useNow } from "./use-now";
import { usePresenceAction } from "./use-presence-action";

export default function CoachTodayPage() {
  const { user, timeZone, sessions, announcements, loading, refresh } = useCoach();
  const now = useNow();
  const presence = usePresenceAction();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const firstName = user.displayName.split(" ")[0];

  const today = useMemo(
    () =>
      sessions
        .filter((session) => sameAcademyDay(session.startsAt, timeZone, new Date(now)))
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
    [sessions, timeZone, now],
  );
  const active = today.find((session) => canCheckOut(session, now));
  const checkInReady = today.find((session) => canCheckIn(session, now));
  const next =
    today.find(
      (session) => session.status === "scheduled" && Date.parse(session.endsAt) > now,
    ) ??
    today.find((session) => session.status === "scheduled") ??
    null;
  const attendanceDue = today.filter(
    (session) => session.status === "scheduled" && Date.parse(session.startsAt) <= now,
  );
  const completed = today.filter((session) => session.status === "completed").length;
  const unread = announcements.filter((item) => !item.readAt);

  async function handleRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  if (loading) return <Spinner label="Loading today’s classes…" />;

  return (
    <>
      <InstallNudge />
      <PageHeading
        title={`Hello, ${firstName}`}
        description={formatLongToday(timeZone)}
        action={
          <Button
            variant="outline"
            size="icon"
            className="h-11 w-11 rounded-full"
            aria-label="Refresh classes"
            disabled={refreshing}
            onClick={() => void handleRefresh()}
          >
            <Icon name="refresh" size={18} className={refreshing ? "animate-spin" : undefined} />
          </Button>
        }
      />

      <Panel className="p-5">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2.5 w-2.5 rounded-full ${
              active ? "bg-success" : checkInReady ? "bg-accent" : "bg-muted"
            }`}
          />
          <h2 className="text-sm font-semibold">
            {active ? "Checked in" : checkInReady ? "Check-in is open" : "Your day"}
          </h2>
        </div>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {active
            ? `Checked in at ${formatTime(active.coachCheckedInAt!, timeZone)} for ${active.batchName}.`
            : checkInReady
              ? `You can check in for ${checkInReady.batchName}. We’ll ask for your location to confirm you’re at the branch.`
              : today.length
                ? `${today.length} ${today.length === 1 ? "class" : "classes"} today · ${completed} completed.`
                : "No classes on your timetable today."}
        </p>
        {active ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              disabled={presence.busySessionId === active.id}
              onClick={() => void presence.run(active, "check-out")}
            >
              {presence.busySessionId === active.id ? "Checking out…" : "Check out"}
            </Button>
            <Button asChild>
              <Link href={`/coach/classes/${active.id}`}>Take attendance</Link>
            </Button>
          </div>
        ) : checkInReady ? (
          <Button
            className="mt-4 w-full"
            disabled={presence.busySessionId === checkInReady.id}
            onClick={async () => {
              if (await presence.run(checkInReady, "check-in")) router.push(`/coach/classes/${checkInReady.id}`);
            }}
          >
            <Icon name="map-pin" size={17} />
            {presence.busySessionId === checkInReady.id ? "Checking your location…" : "Check in"}
          </Button>
        ) : null}
      </Panel>

      {next ? (
        <>
          <SectionHeading title="Next class" action={{ label: "All classes", href: "/coach/classes" }} />
          <LinkPanel href={`/coach/classes/${next.id}`} className="p-5">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge status={sessionPhase(next, now).key} label={sessionPhase(next, now).label} />
              <span className="text-sm font-medium text-text-secondary">
                {formatTime(next.startsAt, timeZone)} – {formatTime(next.endsAt, timeZone)}
              </span>
            </div>
            <p className="mt-3 text-lg font-semibold tracking-tight">{next.batchName}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-text-secondary">
              <Icon name="map-pin" size={15} />
              <span className="truncate">{venueLabel(next)}</span>
            </p>
            <p className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
              <span className="text-text-secondary">
                {next.coachCheckedInAt
                  ? "You’re checked in"
                  : canCheckIn(next, now)
                    ? "Check-in is open"
                    : "Check-in opens 15 min before"}
              </span>
              <span className="flex items-center gap-1 font-semibold text-accent">
                Open class <Icon name="chevron-right" size={16} />
              </span>
            </p>
          </LinkPanel>
        </>
      ) : null}

      {today.length > 1 ? (
        <>
          <SectionHeading title="Today’s schedule" action={{ label: `${completed} of ${today.length} done` }} />
          <ul className="space-y-2">
            {today
              .filter((session) => session.id !== next?.id)
              .map((session) => (
                <li key={session.id}>
                  <LinkPanel href={`/coach/classes/${session.id}`} className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{session.batchName}</p>
                      <p className="text-sm text-text-secondary">
                        {formatTime(session.startsAt, timeZone)} – {formatTime(session.endsAt, timeZone)}
                      </p>
                    </div>
                    <StatusBadge
                      status={sessionPhase(session, now).key}
                      label={sessionPhase(session, now).label}
                    />
                  </LinkPanel>
                </li>
              ))}
          </ul>
        </>
      ) : null}

      <SectionHeading title="Attendance to record" />
      {attendanceDue.length ? (
        <ul className="space-y-2">
          {attendanceDue.map((session) => (
            <li key={session.id}>
              <LinkPanel href={`/coach/classes/${session.id}`} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fff6eb] text-warning">
                  <Icon name="alert" size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{session.batchName}</p>
                  <p className="text-sm text-text-secondary">
                    Started {formatTime(session.startsAt, timeZone)} · not completed yet
                  </p>
                </div>
                <Icon name="chevron-right" size={18} className="text-muted" />
              </LinkPanel>
            </li>
          ))}
        </ul>
      ) : (
        <Panel className="flex items-center gap-3 text-sm text-text-secondary">
          <Icon name="check" size={18} className="text-success" />
          Nothing waiting. Attendance for today’s started classes is complete.
        </Panel>
      )}

      <SectionHeading
        title="Academy notices"
        action={{ label: unread.length ? `${unread.length} unread` : "View all", href: "/coach/notices" }}
      />
      {announcements.length ? (
        <ul className="space-y-2">
          {announcements.slice(0, 2).map((item) => (
            <li key={item.id}>
              <LinkPanel href="/coach/notices">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate font-semibold">{item.title}</p>
                  {!item.readAt ? <StatusBadge status="scheduled" label="New" /> : null}
                </div>
                <p className="mt-1 line-clamp-2 text-sm leading-6 text-text-secondary">{item.body}</p>
              </LinkPanel>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="bell" title="No notices" detail="Announcements from the academy will appear here." />
      )}
    </>
  );
}
