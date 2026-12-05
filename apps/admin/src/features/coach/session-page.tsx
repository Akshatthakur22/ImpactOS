"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AttendanceStatusSchema,
  SessionRosterSchema,
  type AttendanceStatus,
  type SessionRoster,
} from "@sportdesk/contracts";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/status-badge";
import { NetworkError, errorText } from "@/lib/portal-api";
import {
  BackLink,
  EmptyState,
  Initial,
  Notice,
  Panel,
  SectionHeading,
  Spinner,
} from "@/features/portal/portal-ui";
import { useCoach } from "./coach-provider";
import { formatDate, formatTime, venueLabel } from "./coach-time";
import { SessionProgress } from "./session-progress";
import { canCheckIn, canCheckOut, sessionPhase } from "./session-status";
import { useNow } from "./use-now";
import { usePresenceAction } from "./use-presence-action";

const statusLabels: Record<AttendanceStatus, string> = {
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
};

const selectedStyles: Record<AttendanceStatus, string> = {
  present: "border-[#34c759] bg-[#ebf9ee] text-[#1d6b31]",
  absent: "border-[#ff3b30] bg-[#fff1f0] text-[#a3271d]",
  late: "border-[#ff9500] bg-[#fff6eb] text-[#8a4b00]",
  excused: "border-[#5856d6] bg-[#f5f3ff] text-[#3f3da3]",
};

export default function CoachSessionPage({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const { request, sessions, timeZone, queue, saveAttendance, completeSession, setFlash } = useCoach();
  const now = useNow();
  const presence = usePresenceAction();
  const [roster, setRoster] = useState<SessionRoster | null>(null);
  const [attendance, setAttendance] = useState<Record<string, AttendanceStatus>>({});
  const [initial, setInitial] = useState<Record<string, AttendanceStatus>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(
    null,
  );

  // The class list keeps presence times current after check-in/out; fall back to the roster copy.
  const session = sessions.find((item) => item.id === sessionId) ?? roster?.session ?? null;
  const queued = queue.find((item) => item.sessionId === sessionId);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await request(`/coach/sessions/${sessionId}/roster`, SessionRosterSchema);
      const saved: Record<string, AttendanceStatus> = {};
      for (const student of data.students) saved[student.studentId] = student.status ?? "present";
      setRoster(data);
      setInitial(saved);
      setAttendance(saved);
    } catch (caught) {
      setLoadError(
        caught instanceof NetworkError
          ? "You’re offline and this class roster isn’t loaded yet. Open the class while connected to take attendance offline."
          : errorText(caught, "Could not load this class roster."),
      );
    } finally {
      setLoading(false);
    }
  }, [request, sessionId]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  // Show offline-saved marks (not yet synced) instead of the server's older copy.
  useEffect(() => {
    if (!queued || !roster) return;
    const merge = (current: Record<string, AttendanceStatus>) => {
      const next = { ...current };
      for (const record of queued.records) next[record.studentId] = record.status;
      return next;
    };
    setAttendance(merge);
    setInitial(merge);
  }, [queued, roster]);

  const dirty = useMemo(
    () => Object.entries(attendance).some(([studentId, status]) => initial[studentId] !== status),
    [attendance, initial],
  );
  const editable = session?.status === "scheduled";

  async function handleSave() {
    if (!session) return;
    setSaving(true);
    setMessage(null);
    const records = Object.entries(attendance).map(([studentId, status]) => ({ studentId, status }));
    try {
      const result = await saveAttendance(session, records);
      setInitial(attendance);
      setMessage(
        result === "saved"
          ? { tone: "success", text: "Attendance saved." }
          : {
              tone: "warning",
              text: "You’re offline, so attendance was saved on this device. It will sync automatically when you reconnect.",
            },
      );
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not save attendance.") });
    } finally {
      setSaving(false);
    }
  }

  async function handleComplete() {
    if (!session) return;
    if (dirty || queued) {
      setMessage({
        tone: "error",
        text: queued
          ? "Attendance for this class is still waiting to sync. Reconnect and sync before completing the class."
          : "Save attendance before completing the class.",
      });
      return;
    }
    setCompleting(true);
    setMessage(null);
    try {
      await completeSession(session);
      setFlash({ tone: "success", message: `${session.batchName} is marked complete.` });
      router.push("/coach/classes");
    } catch (caught) {
      setMessage({ tone: "error", text: errorText(caught, "Could not complete this class.") });
      setCompleting(false);
    }
  }

  if (loading && !roster) return <Spinner label="Loading class…" />;

  if (!session) {
    return (
      <>
        <BackLink href="/coach/classes" label="Classes" />
        {loadError ? <Notice tone="error">{loadError}</Notice> : null}
        <EmptyState icon="calendar" title="Class not found" detail="This class isn’t assigned to you, or it was removed." />
      </>
    );
  }

  const phase = sessionPhase(session, now);

  return (
    <>
      <BackLink href="/coach/classes" label="Classes" />

      <Panel className="p-5">
        <div className="flex items-center justify-between gap-3">
          <StatusBadge status={phase.key} label={phase.label} />
          <span className="text-sm font-medium text-text-secondary">
            {formatDate(session.startsAt, timeZone)} · {formatTime(session.startsAt, timeZone)} –{" "}
            {formatTime(session.endsAt, timeZone)}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-[-0.03em]">{session.batchName}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-text-secondary">
          <Icon name="map-pin" size={15} />
          {venueLabel(session)}
        </p>

        <div className="mt-4 flex items-center gap-3 rounded-xl bg-surface-secondary p-3.5">
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">
              {session.coachCheckedInAt
                ? `Checked in at ${formatTime(session.coachCheckedInAt, timeZone)}`
                : "Not checked in"}
            </p>
            <p className="text-text-secondary">
              {session.coachCheckedOutAt
                ? `Checked out at ${formatTime(session.coachCheckedOutAt, timeZone)}`
                : session.coachCheckedInAt
                  ? "Check out when the class ends."
                  : "Check-in opens 15 minutes before the class."}
            </p>
          </div>
          {canCheckIn(session, now) ? (
            <Button
              size="sm"
              disabled={presence.busySessionId === session.id}
              onClick={() => void presence.run(session, "check-in")}
            >
              <Icon name="map-pin" size={15} />
              {presence.busySessionId === session.id ? "Locating…" : "Check in"}
            </Button>
          ) : canCheckOut(session, now) ? (
            <Button
              size="sm"
              variant="outline"
              disabled={presence.busySessionId === session.id}
              onClick={() => void presence.run(session, "check-out")}
            >
              {presence.busySessionId === session.id ? "Checking out…" : "Check out"}
            </Button>
          ) : null}
        </div>
      </Panel>

      <SectionHeading
        title={`Attendance (${roster?.students.length ?? 0})`}
        action={dirty ? { label: "Unsaved changes" } : queued ? { label: "Saved offline" } : undefined}
      />
      {loadError ? (
        <Notice
          tone="error"
          action={
            <button
              type="button"
              onClick={() => void loadRoster()}
              className="-my-1 min-h-8 rounded-lg px-2 text-xs font-semibold hover:bg-black/5"
            >
              Retry
            </button>
          }
        >
          {loadError}
        </Notice>
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      {roster && roster.students.length === 0 ? (
        <EmptyState icon="people" title="No students in this class" detail="No active students are enrolled in this batch." />
      ) : roster ? (
        <ul className="space-y-2">
          {roster.students.map((student) => {
            const current = attendance[student.studentId] ?? "present";
            return (
              <li key={student.studentId}>
                <Panel as="div" className="p-3.5">
                  <fieldset disabled={!editable}>
                    <legend className="flex items-center gap-3 font-semibold">
                      <Initial name={student.studentName} />
                      {student.studentName}
                    </legend>
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                      {AttendanceStatusSchema.options.map((status) => {
                        const id = `att-${student.studentId}-${status}`;
                        const checked = current === status;
                        return (
                          <label
                            key={status}
                            htmlFor={id}
                            className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border text-[13px] font-semibold transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                              checked
                                ? selectedStyles[status]
                                : "border-line bg-white text-text-secondary hover:bg-surface-secondary"
                            } ${editable ? "" : "cursor-not-allowed opacity-70"}`}
                          >
                            <input
                              id={id}
                              type="radio"
                              name={`attendance-${student.studentId}`}
                              value={status}
                              checked={checked}
                              onChange={() =>
                                setAttendance((previous) => ({ ...previous, [student.studentId]: status }))
                              }
                              className="sr-only"
                            />
                            {checked ? <Icon name="check" size={14} className="mr-1" /> : null}
                            {statusLabels[status]}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </Panel>
              </li>
            );
          })}
        </ul>
      ) : null}

      {roster && roster.students.length > 0 && editable ? (
        <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 mt-4 rounded-2xl border border-line bg-white/95 p-3 shadow-[var(--shadow-elevated)] backdrop-blur">
          <Button className="w-full" disabled={saving || !dirty} onClick={() => void handleSave()}>
            {saving ? "Saving attendance…" : dirty ? "Save attendance" : "Attendance saved"}
          </Button>
        </div>
      ) : null}

      {editable ? (
        <SessionProgress sessionId={session.id} students={roster?.students ?? []} />
      ) : null}

      {editable && roster ? (
        <>
          <SectionHeading title="Finish class" />
          <Panel>
            <p className="text-sm leading-6 text-text-secondary">
              Complete the class after you’ve checked out and saved attendance for every student.
              Once completed, attendance can only be corrected by the academy office.
            </p>
            <Button
              variant="outline"
              className="mt-4 w-full"
              disabled={completing}
              onClick={() => void handleComplete()}
            >
              {completing ? "Completing…" : "Mark class complete"}
            </Button>
          </Panel>
        </>
      ) : null}
    </>
  );
}
