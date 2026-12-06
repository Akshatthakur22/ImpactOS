"use client";

import { useEffect, useMemo, useState } from "react";
import type { AttendanceSessionSummary, AttendanceStatus } from "@sportdesk/contracts";
import { PageLoader } from "@/components/brand/page-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { academyDate, dateRangeInTimezone } from "@/lib/academy-time";
import { correctAttendance, getAttendance, getAttendanceSessions } from "@/lib/operations-api";

type AttendanceRow = {
  recordId: string;
  studentName: string;
  /** What is saved now. */
  saved: AttendanceStatus;
  /** What the admin has chosen; differs from `saved` until the correction is saved. */
  status: AttendanceStatus;
};

const STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused"];

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "bg-[#dcfce7] text-[#15803d] ring-1 ring-[#22c55e]",
  absent: "bg-[#fee2e2] text-[#b91c1c] ring-1 ring-[#ef4444]",
  late: "bg-[#fef9c3] text-[#854d0e] ring-1 ring-[#eab308]",
  excused: "bg-[#f3e8ff] text-[#7e22ce] ring-1 ring-[#a855f7]",
};

/**
 * Attendance review for one class. Coaches record attendance in the coach app; here the office
 * sees it and, with permission, corrects it. Every correction keeps its reason in the history.
 */
export default function AttendanceOperationsPage() {
  const { accessToken, refreshSession, user } = useAuth();
  const timeZone = user?.academyTimezone ?? "Asia/Kolkata";
  const canCorrect = user?.role === "owner" || user?.permissions?.includes("attendance:correct") === true;
  const time = (value: string) =>
    new Intl.DateTimeFormat("en-IN", { timeStyle: "short", timeZone }).format(new Date(value));

  const [selectedDate, setSelectedDate] = useState(() => academyDate(new Date(), timeZone));
  const [sessions, setSessions] = useState<AttendanceSessionSummary[] | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [roster, setRoster] = useState<AttendanceRow[] | null>(null);
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Classes on the chosen day, in the academy's timezone.
  useEffect(() => {
    if (!accessToken || !selectedDate) return;
    let current = true;
    setSessions(null);
    const range = dateRangeInTimezone(selectedDate, selectedDate, timeZone);
    getAttendanceSessions(accessToken, refreshSession, range.from, range.to)
      .then((result) => {
        if (!current) return;
        setSessions(result);
        setSelectedSessionId((id) => (result.some((session) => session.id === id) ? id : (result[0]?.id ?? "")));
      })
      .catch((caught: unknown) => {
        if (!current) return;
        setSessions([]);
        setError(caught instanceof Error ? caught.message : "Could not load classes.");
      });
    return () => {
      current = false;
    };
  }, [accessToken, refreshSession, selectedDate, timeZone]);

  const session = sessions?.find((item) => item.id === selectedSessionId) ?? null;

  // The class's recorded attendance.
  useEffect(() => {
    if (!accessToken || !session) {
      setRoster(sessions === null ? null : []);
      return;
    }
    let current = true;
    setRoster(null);
    setReason("");
    const day = 86_400_000;
    getAttendance(
      accessToken,
      refreshSession,
      new Date(new Date(session.startsAt).getTime() - day).toISOString(),
      new Date(new Date(session.endsAt).getTime() + day).toISOString(),
      { sessionId: session.id },
      { limit: 100 },
    )
      .then((result) => {
        if (!current) return;
        setRoster(
          result.records.map((record) => ({
            recordId: record.id,
            studentName: record.studentName,
            saved: record.status,
            status: record.status,
          })),
        );
      })
      .catch((caught: unknown) => {
        if (!current) return;
        setRoster([]);
        setError(caught instanceof Error ? caught.message : "Could not load attendance for this class.");
      });
    return () => {
      current = false;
    };
  }, [accessToken, refreshSession, session, sessions]);

  const rows = roster ?? [];
  const changed = rows.filter((row) => row.status !== row.saved);
  const count = (status: AttendanceStatus) => rows.filter((row) => row.saved === status).length;
  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();
    return query ? rows.filter((row) => row.studentName.toLowerCase().includes(query)) : rows;
  }, [rows, search]);

  function setStatus(recordId: string | "all", status: AttendanceStatus) {
    setRoster((current) =>
      (current ?? []).map((row) => (recordId === "all" || row.recordId === recordId ? { ...row, status } : row)),
    );
  }

  async function saveCorrections() {
    if (!accessToken || changed.length === 0) return;
    if (reason.trim().length < 5) {
      setError("Add a reason for the change (at least 5 characters). It’s kept in the attendance history.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const failed: string[] = [];
    let lastError = "";
    for (const row of changed) {
      try {
        await correctAttendance(accessToken, refreshSession, row.recordId, {
          status: row.status,
          reason: reason.trim(),
        });
        setRoster((current) =>
          (current ?? []).map((item) => (item.recordId === row.recordId ? { ...item, saved: row.status } : item)),
        );
      } catch (caught) {
        failed.push(row.studentName);
        lastError = caught instanceof Error ? caught.message : "";
      }
    }
    setBusy(false);
    const saved = changed.length - failed.length;
    if (failed.length) {
      setError(`Couldn’t save the change for ${failed.join(", ")}. ${lastError}`.trim());
    } else {
      setReason("");
    }
    if (saved) setNotice(`${saved} ${saved === 1 ? "correction" : "corrections"} saved.`);
  }

  return (
    <div className="w-full space-y-4">
      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-[#f1d8d2] bg-[#fff7f5] px-4 py-3 text-sm text-[#984d3f]">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-semibold hover:underline">Dismiss</button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-[#cce3dd] bg-[#eff8f5] px-4 py-3 text-sm text-[#1d6b31]">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold hover:underline">Dismiss</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-line bg-white p-4 shadow-sm">
        <label className="flex items-center gap-2 rounded-xl border border-line bg-[#f8fafb] px-3 py-1.5 text-xs font-semibold text-foreground">
          <span className="sr-only">Date</span>
          <span aria-hidden="true" className="text-muted">📅</span>
          <input
            type="date"
            className="bg-transparent text-xs font-semibold text-foreground outline-none"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </label>
        <select
          aria-label="Class"
          className="h-9 min-w-[240px] rounded-xl border border-line bg-[#f8fafb] px-3 text-xs font-semibold text-foreground outline-none focus:border-accent disabled:opacity-60"
          value={selectedSessionId}
          onChange={(e) => setSelectedSessionId(e.target.value)}
          disabled={!sessions?.length}
        >
          {sessions === null && <option value="">Loading classes…</option>}
          {sessions?.length === 0 && <option value="">No classes on this day</option>}
          {sessions?.map((item) => (
            <option key={item.id} value={item.id}>
              {item.batchName} · {time(item.startsAt)} – {time(item.endsAt)}
            </option>
          ))}
        </select>
      </div>

      {session && (
        <div className="grid grid-cols-1 items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm lg:grid-cols-[1.2fr_repeat(4,1fr)]">
          <div>
            <h3 className="text-base font-bold text-foreground">{session.batchName}</h3>
            <p className="mt-1 text-xs text-muted">
              {new Intl.DateTimeFormat("en-IN", { weekday: "short", month: "short", day: "numeric", timeZone }).format(
                new Date(session.startsAt),
              )}{" "}
              · {time(session.startsAt)} – {time(session.endsAt)}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {[
                session.branchName,
                session.coachPresence.map((coach) => coach.coachName).join(", ") || "No coach assigned",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {session.markedCount} of {session.expectedCount} students recorded
            </p>
          </div>
          {(
            [
              ["present", "Present", "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d]"],
              ["absent", "Absent", "border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]"],
              ["late", "Late", "border-[#fef08a] bg-[#fefce8] text-[#a16207]"],
              ["excused", "Excused", "border-[#e9d5ff] bg-[#faf5ff] text-[#7e22ce]"],
            ] as const
          ).map(([status, label, style]) => (
            <div key={status} className={`rounded-xl border p-3 text-center ${style}`}>
              <span className="block text-xl font-bold">{count(status)}</span>
              <span className="text-[11px] font-semibold">{label}</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex max-h-[calc(100vh-360px)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        {rows.length > 0 && (
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-white p-3">
            <div className="relative min-w-[240px]">
              <Input
                aria-label="Search students in this class"
                placeholder="Search students in this class…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
              <span aria-hidden="true" className="pointer-events-none absolute left-2.5 top-2 text-muted">🔍</span>
            </div>
            <span className="text-xs font-medium text-muted">{rows.length} recorded</span>
          </div>
        )}

        <div className="flex-1 overflow-auto">
          {roster === null ? (
            <PageLoader label="Loading attendance…" size={48} className="min-h-[160px]" />
          ) : rows.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted">
              {!session
                ? "Choose a day with classes."
                : "No attendance recorded for this class yet. The coach records it in the coach app."}
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-line bg-[#f8fafb] text-[11px] font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="w-10 px-4 py-3">#</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((row, index) => (
                  <tr key={row.recordId} className={row.status !== row.saved ? "bg-[#fffbeb]" : ""}>
                    <td className="px-4 py-3 font-medium tabular-nums text-muted">{index + 1}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-foreground">
                      {row.studentName}
                      {row.status !== row.saved && (
                        <span className="ml-2 text-[10px] font-medium text-[#92400e]">was {row.saved}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div role="radiogroup" aria-label={`${row.studentName}’s attendance`} className="flex items-center gap-1.5">
                        {STATUSES.map((status) => (
                          <button
                            key={status}
                            type="button"
                            role="radio"
                            aria-checked={row.status === status}
                            disabled={!canCorrect}
                            onClick={() => setStatus(row.recordId, status)}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold capitalize transition-all disabled:cursor-default ${
                              row.status === status ? STATUS_STYLE[status] : "bg-[#f1f5f9] text-[#64748b] enabled:hover:bg-[#e2e8f0]"
                            }`}
                          >
                            {status}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {canCorrect && rows.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#fcfdfd] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold text-muted">Mark everyone:</span>
              {(["present", "absent", "late"] as const).map((status) => (
                <Button key={status} size="sm" variant="outline" className="h-8 text-xs capitalize" onClick={() => setStatus("all", status)}>
                  {status}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                aria-label="Reason for the change"
                placeholder="Reason for the change"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                className="h-8 w-64 text-xs"
              />
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs font-semibold"
                disabled={busy || changed.length === 0}
                onClick={() => setRoster(rows.map((row) => ({ ...row, status: row.saved })))}
              >
                Undo changes
              </Button>
              <Button
                size="sm"
                className="h-8 rounded-lg bg-accent px-4 text-xs font-semibold text-white shadow-sm hover:bg-accent-strong"
                onClick={() => void saveCorrections()}
                disabled={busy || changed.length === 0}
              >
                {busy
                  ? "Saving…"
                  : changed.length === 0
                    ? "Save corrections"
                    : `Save ${changed.length} ${changed.length === 1 ? "correction" : "corrections"}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
