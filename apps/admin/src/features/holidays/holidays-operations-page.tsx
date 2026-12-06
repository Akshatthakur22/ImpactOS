"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Holiday } from "@sportdesk/contracts";
import { PageLoader } from "@/components/brand/page-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/hooks/use-auth";
import { academyDate } from "@/lib/academy-time";
import { createHoliday, deleteHoliday, getHolidays } from "@/lib/operations-api";

/** "2026-10-02" → "Oct 2, 2026". The date is already the academy's own calendar date. */
function formatDay(date: string) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export default function HolidaysOperationsPage() {
  const { accessToken, refreshSession, user } = useAuth();
  const canManage = user?.role === "owner" || user?.permissions?.includes("schedules:write") === true;
  const today = academyDate(new Date(), user?.academyTimezone ?? "Asia/Kolkata");

  const [holidays, setHolidays] = useState<Holiday[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [formDate, setFormDate] = useState(today);
  const [formName, setFormName] = useState("");

  useEffect(() => {
    if (!accessToken) return;
    getHolidays(accessToken, refreshSession)
      .then(setHolidays)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load holidays."),
      );
  }, [accessToken, refreshSession]);

  const byDate = useMemo(
    () => new Map((holidays ?? []).map((holiday) => [holiday.date, holiday])),
    [holidays],
  );

  const monthDays = useMemo(() => {
    const [year, monthNumber] = month.split("-").map(Number);
    const firstWeekday = new Date(Date.UTC(year!, monthNumber! - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
    return [
      ...Array.from({ length: firstWeekday }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`),
    ];
  }, [month]);

  function shiftMonth(by: number) {
    const [year, monthNumber] = month.split("-").map(Number);
    const next = new Date(Date.UTC(year!, monthNumber! - 1 + by, 1));
    setMonth(next.toISOString().slice(0, 7));
  }

  function openAdd(date: string) {
    setFormDate(date);
    setFormName("");
    setIsAddOpen(true);
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createHoliday(accessToken, refreshSession, {
        date: formDate,
        name: formName.trim(),
      });
      setHolidays((current) =>
        [...(current ?? []), created].sort((a, b) => a.date.localeCompare(b.date)),
      );
      setNotice(
        created.cancelledSessions === 0
          ? `${created.name} added. No classes were scheduled that day.`
          : `${created.name} added. ${created.cancelledSessions} ${created.cancelledSessions === 1 ? "class was" : "classes were"} cancelled.`,
      );
      setIsAddOpen(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add the holiday.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(holiday: Holiday) {
    if (!accessToken) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await deleteHoliday(accessToken, refreshSession, holiday.id);
      setHolidays((current) => (current ?? []).filter((item) => item.id !== holiday.id));
      setNotice(`${holiday.name} removed. Classes it cancelled stay cancelled.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the holiday.");
    } finally {
      setBusy(false);
    }
  }

  const upcoming = (holidays ?? []).filter((holiday) => holiday.date >= today);
  const past = (holidays ?? []).filter((holiday) => holiday.date < today).reverse();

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

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[380px_1fr]">
        {/* Month calendar: holidays in red; choose a day to add one. */}
        <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h4 className="text-sm font-bold text-foreground">
              {new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
                new Date(`${month}-01T00:00:00Z`),
              )}
            </h4>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="flex size-7 items-center justify-center rounded text-muted hover:bg-[#f1f5f9]"
              >
                <Icon name="chevron-left" size={14} />
              </button>
              <button
                type="button"
                onClick={() => setMonth(today.slice(0, 7))}
                className="px-2 py-0.5 text-xs font-semibold text-muted hover:text-foreground"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="flex size-7 items-center justify-center rounded text-muted hover:bg-[#f1f5f9]"
              >
                <Icon name="chevron-right" size={14} />
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
            {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
              <span key={index} aria-hidden="true" className="py-1 text-[11px] font-semibold text-muted">{day}</span>
            ))}
            {monthDays.map((date, index) => {
              if (!date) return <div key={`blank-${index}`} className="h-8" />;
              const holiday = byDate.get(date);
              const label = `${formatDay(date)}${holiday ? `, ${holiday.name}` : ""}`;
              const classes = `relative flex h-8 items-center justify-center rounded-lg text-xs font-semibold ${
                holiday ? "bg-[#fee2e2] text-[#b91c1c]" : "text-foreground"
              } ${date === today ? "ring-1 ring-accent" : ""}`;
              return canManage && !holiday ? (
                <button
                  key={date}
                  type="button"
                  aria-label={`Add a holiday on ${label}`}
                  onClick={() => openAdd(date)}
                  className={`${classes} hover:bg-[#f8fafb]`}
                >
                  {Number(date.slice(8))}
                </button>
              ) : (
                <span key={date} title={holiday?.name} aria-label={label} className={classes}>
                  {Number(date.slice(8))}
                </span>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-3 text-[11px] font-medium text-muted">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#ef4444]" /> Holiday</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full border border-accent" /> Today</span>
          </div>
        </div>

        <div className="flex max-h-[calc(100vh-240px)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm">
          <div className="flex shrink-0 items-center justify-between border-b border-line p-4">
            <div>
              <h3 className="text-base font-bold text-foreground">Academy holidays</h3>
              <p className="mt-0.5 text-xs text-muted">
                Adding a holiday cancels that day’s scheduled classes, and new classes aren’t created on it.
              </p>
            </div>
            {canManage && (
              <Button
                className="h-9 rounded-xl bg-accent text-xs font-semibold text-white shadow-sm hover:bg-accent-strong"
                onClick={() => openAdd(today)}
              >
                <Icon name="plus" size={15} />
                Add holiday
              </Button>
            )}
          </div>

          <div className="flex-1 overflow-auto">
            {holidays === null && !error ? (
              <PageLoader label="Loading holidays…" size={40} className="min-h-[160px] py-6" />
            ) : holidays !== null && holidays.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">
                No holidays yet. {canManage ? "Add one to close the academy for a day." : ""}
              </p>
            ) : (
              <table className="w-full min-w-[480px] text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-line bg-[#f8fafb] text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Holiday</th>
                    {canManage && <th className="px-5 py-3.5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...upcoming, ...past].map((holiday) => (
                    <tr key={holiday.id} className={holiday.date < today ? "text-muted" : "text-foreground"}>
                      <td className="px-5 py-3.5 font-semibold">
                        {formatDay(holiday.date)}
                        {holiday.date < today && <span className="ml-2 text-[10px] font-medium">Past</span>}
                      </td>
                      <td className="px-4 py-3.5 font-medium">{holiday.name}</td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            className="h-7 px-2 text-xs text-[#b91c1c] hover:bg-[#fef2f2]"
                            onClick={() => void handleRemove(holiday)}
                          >
                            Remove
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-holiday-title"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 id="add-holiday-title" className="text-base font-bold text-foreground">Add holiday</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setIsAddOpen(false)}
                className="text-muted hover:text-foreground"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdd} className="mt-4 space-y-3.5 text-xs">
              <label className="block font-medium">
                Name
                <Input
                  placeholder="e.g. Diwali, Annual sports day"
                  value={formName}
                  onChange={(event) => setFormName(event.target.value)}
                  maxLength={120}
                  required
                  autoFocus
                  className="mt-1 h-9 text-xs"
                />
              </label>
              <label className="block font-medium">
                Date
                <Input
                  type="date"
                  value={formDate}
                  onChange={(event) => setFormDate(event.target.value)}
                  required
                  className="mt-1 h-9 text-xs"
                />
              </label>

              <p className="rounded-xl border border-line bg-[#f8fafb] p-3 text-muted">
                Every scheduled class on this day will be cancelled. Classes that already have
                attendance are kept. Parents and coaches aren’t notified automatically: post a notice
                if they need to know.
              </p>

              <div className="flex justify-end gap-2 border-t border-line pt-3">
                <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-accent text-white hover:bg-accent-strong"
                  disabled={busy || !formName.trim() || !formDate}
                >
                  {busy ? "Adding holiday…" : "Add holiday and cancel classes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
