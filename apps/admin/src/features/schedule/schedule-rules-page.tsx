"use client";

import { useEffect, useMemo, useState } from "react";
import type { AcademyBranch, AcademyCatalog, Coach, Schedule } from "@sportdesk/contracts";
import { PageLoader } from "@/components/brand/page-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAcademyCatalog } from "@/lib/academy-api";
import {
  createSchedule,
  generateSessions,
  getBranches,
  getCoaches,
  getSchedules,
  updateSchedule,
} from "@/lib/operations-api";
import { useAuth } from "@/hooks/use-auth";
import { academyDate } from "@/lib/academy-time";

type DayRule = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  branchId: string;
  isActive: boolean;
  /** The saved weekly schedule this row edits, if there is one. */
  scheduleId?: string;
};

/** Monday first, as the academy plans its week. */
const DAYS = [
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
  [6, "Saturday"],
  [0, "Sunday"],
] as const;

/** Classes are created this many days ahead when a weekly schedule is saved. */
const GENERATE_DAYS = 60;

function rulesFor(batchId: string, schedules: Schedule[]): DayRule[] {
  return DAYS.map(([dayOfWeek]) => {
    const saved = schedules.find((s) => s.batchId === batchId && s.dayOfWeek === dayOfWeek);
    return saved
      ? {
          dayOfWeek,
          startTime: saved.startTime,
          endTime: saved.endTime,
          branchId: saved.branchId ?? "",
          isActive: saved.isActive,
          scheduleId: saved.id,
        }
      : { dayOfWeek, startTime: "", endTime: "", branchId: "", isActive: false };
  });
}

function addDays(date: string, days: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

/** One batch's weekly timetable: which days it trains, when, and where. */
export default function ScheduleRulesPage() {
  const { accessToken, refreshSession, user } = useAuth();
  const timeZone = user?.academyTimezone ?? "Asia/Kolkata";
  const canManage = user?.role === "owner" || user?.permissions?.includes("schedules:write") === true;

  const [catalog, setCatalog] = useState<AcademyCatalog | null>(null);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [branches, setBranches] = useState<AcademyBranch[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(() => academyDate(new Date(), timeZone));
  const [dayRules, setDayRules] = useState<DayRule[]>([]);

  async function load(token: string) {
    try {
      const [catalogRes, coachRes, branchRes, scheduleRes] = await Promise.all([
        getAcademyCatalog(token, refreshSession),
        getCoaches(token, refreshSession),
        getBranches(token, refreshSession),
        getSchedules(token, refreshSession),
      ]);
      setCatalog(catalogRes);
      setCoaches(coachRes.coaches);
      setBranches(branchRes.branches);
      setSchedules(scheduleRes.schedules);
      setSelectedBatchId((id) => id || catalogRes.batches.find((b) => b.isActive)?.id || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load schedule rules.");
    }
  }

  useEffect(() => {
    if (!accessToken) return;
    void load(accessToken);
  }, [accessToken]);

  // Show the chosen batch's saved timetable whenever the batch (or the saved data) changes.
  useEffect(() => {
    setDayRules(rulesFor(selectedBatchId, schedules));
  }, [selectedBatchId, schedules]);

  const batchCoaches = useMemo(
    () => coaches.filter((coach) => coach.batchIds?.includes(selectedBatchId)).map((coach) => coach.displayName),
    [coaches, selectedBatchId],
  );
  const extraSlots = DAYS.filter(
    ([day]) => schedules.filter((s) => s.batchId === selectedBatchId && s.dayOfWeek === day).length > 1,
  ).map(([, name]) => name);

  function updateRule(dayOfWeek: number, changes: Partial<DayRule>) {
    setDayRules((rules) => rules.map((rule) => (rule.dayOfWeek === dayOfWeek ? { ...rule, ...changes } : rule)));
  }

  async function handleSave() {
    if (!accessToken || !selectedBatchId) return;
    const invalid = dayRules.find((rule) => rule.isActive && (!rule.startTime || !rule.endTime || rule.startTime >= rule.endTime));
    if (invalid) {
      const name = DAYS.find(([day]) => day === invalid.dayOfWeek)?.[1];
      setError(`Set a start and end time for ${name}, with the end after the start.`);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      for (const rule of dayRules) {
        const times = { startTime: rule.startTime, endTime: rule.endTime, branchId: rule.branchId || null };
        if (rule.scheduleId) {
          // Unticking a saved day stops new classes for it; past classes are kept.
          await updateSchedule(accessToken, refreshSession, rule.scheduleId, rule.isActive ? { ...times, isActive: true } : { isActive: false });
        } else if (rule.isActive) {
          await createSchedule(accessToken, refreshSession, {
            batchId: selectedBatchId,
            dayOfWeek: rule.dayOfWeek,
            ...times,
          });
        }
      }
      const result = await generateSessions(accessToken, refreshSession, {
        from: effectiveFrom,
        to: addDays(effectiveFrom, GENERATE_DAYS - 1),
      });
      setNotice(
        `Weekly schedule saved. ${result.createdCount} new ${result.createdCount === 1 ? "class" : "classes"} added for the next ${GENERATE_DAYS} days.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the weekly schedule.");
    } finally {
      setBusy(false);
      await load(accessToken);
    }
  }

  const activeBatches = (catalog?.batches ?? []).filter((batch) => batch.isActive || batch.id === selectedBatchId);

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

      <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-line bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Batch</span>
          <select
            className="h-9 min-w-[220px] rounded-xl border border-line bg-[#f8fafb] px-3 text-xs font-semibold text-foreground outline-none focus:border-accent"
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
          >
            {activeBatches.length === 0 && <option value="">No batches yet</option>}
            {activeBatches.map((batch) => (
              <option key={batch.id} value={batch.id}>
                {batch.name} ({batch.programName})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Create classes from</span>
          <input
            type="date"
            className="h-9 rounded-xl border border-line bg-[#f8fafb] px-3 text-xs font-semibold text-foreground outline-none focus:border-accent"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
          />
        </label>
        <p className="pb-2 text-xs text-muted">
          Coaches: {batchCoaches.length ? batchCoaches.join(", ") : "none assigned yet (assign them in Coaches)"}
        </p>
      </div>

      {extraSlots.length > 0 && (
        <p role="status" className="rounded-xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-sm text-[#92400e]">
          This batch has more than one class on {extraSlots.join(", ")}. This table edits the first one; change the
          others in the Calendar.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
        {!catalog ? (
          <PageLoader label="Loading schedule…" size={40} className="min-h-[160px] py-6" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="border-b border-line bg-[#f8fafb] text-[11px] font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-5 py-3.5">Day</th>
                  <th className="px-4 py-3.5 text-center">Trains</th>
                  <th className="px-4 py-3.5">Start</th>
                  <th className="px-4 py-3.5">End</th>
                  <th className="px-4 py-3.5">Facility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {dayRules.map((rule) => {
                  const name = DAYS.find(([day]) => day === rule.dayOfWeek)?.[1] ?? "";
                  return (
                    <tr key={rule.dayOfWeek} className={rule.isActive ? "" : "bg-[#fafafa] text-muted"}>
                      <td className="px-5 py-3.5 text-sm font-bold">{name}</td>
                      <td className="px-4 py-3.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${name}: this batch trains`}
                          checked={rule.isActive}
                          disabled={!canManage}
                          onChange={(e) => updateRule(rule.dayOfWeek, { isActive: e.target.checked })}
                          className="size-4 cursor-pointer rounded accent-accent"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <Input
                          type="time"
                          aria-label={`${name} start time`}
                          value={rule.startTime}
                          disabled={!rule.isActive || !canManage}
                          onChange={(e) => updateRule(rule.dayOfWeek, { startTime: e.target.value })}
                          className="h-8 w-32 text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <Input
                          type="time"
                          aria-label={`${name} end time`}
                          value={rule.endTime}
                          disabled={!rule.isActive || !canManage}
                          onChange={(e) => updateRule(rule.dayOfWeek, { endTime: e.target.value })}
                          className="h-8 w-32 text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          aria-label={`${name} facility`}
                          className="h-8 rounded-lg border border-line bg-white px-2.5 text-xs font-medium text-foreground outline-none focus:border-accent"
                          value={rule.branchId}
                          disabled={!rule.isActive || !canManage}
                          onChange={(e) => updateRule(rule.dayOfWeek, { branchId: e.target.value })}
                        >
                          <option value="">No facility</option>
                          {branches
                            .filter((branch) => branch.isActive || branch.id === rule.branchId)
                            .map((branch) => (
                              <option key={branch.id} value={branch.id}>{branch.name}</option>
                            ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#fcfdfd] p-4 text-xs text-muted">
          <p className="flex-1 leading-relaxed">
            Saving creates this batch’s classes for the next {GENERATE_DAYS} days, skipping holidays. Change or cancel a
            single class in the Calendar. Unticking a day stops new classes; past classes are kept.
          </p>
          {canManage && (
            <Button
              className="h-9 rounded-xl bg-accent px-5 text-xs font-semibold text-white shadow-sm hover:bg-accent-strong"
              onClick={() => void handleSave()}
              disabled={busy || !selectedBatchId}
            >
              {busy ? "Saving…" : "Save weekly schedule"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
