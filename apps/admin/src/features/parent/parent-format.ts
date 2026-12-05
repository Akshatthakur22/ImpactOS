import type { ParentAttendance, ParentSchedule, ParentStudentFinance } from "@sportdesk/contracts";

export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function money(amountPaise: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: amountPaise % 100 === 0 ? 0 : 2,
  }).format(amountPaise / 100);
}

export function academyDate(value: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString("en-IN", { timeZone, ...options });
}

/** "17:30" → "5:30 pm" */
export function clockTime(time: string) {
  const [hourText = "0", minuteText = "00"] = time.split(":");
  const hour = Number(hourText);
  return `${hour % 12 || 12}:${minuteText} ${hour >= 12 ? "pm" : "am"}`;
}

/** Weekday index (0 = Sunday) and minutes since midnight, in the academy timezone. */
export function academyNow(timeZone: string, now = new Date()) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(now);
  const [hour = "0", minute = "0"] = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .split(":");
  return { dayIndex: weekdays.indexOf(weekday), minutes: Number(hour) * 60 + Number(minute) };
}

/** Weekly class times ordered from the next upcoming one. */
export function schedulesFromNow(schedules: ParentSchedule[], timeZone: string, now = new Date()) {
  const { dayIndex, minutes } = academyNow(timeZone, now);
  const offset = (schedule: ParentSchedule) => {
    const days = (schedule.dayOfWeek - dayIndex + 7) % 7;
    const [hour = "0", minute = "0"] = schedule.endTime.split(":");
    // A class that already ended today comes round again next week.
    return days === 0 && Number(hour) * 60 + Number(minute) <= minutes ? 7 : days;
  };
  return [...schedules].sort(
    (a, b) => offset(a) - offset(b) || a.startTime.localeCompare(b.startTime),
  );
}

export function attendanceSummary(records: ParentAttendance[]) {
  const attended = records.filter((item) => item.status === "present" || item.status === "late").length;
  const missed = records.filter((item) => item.status === "absent").length;
  const excused = records.filter((item) => item.status === "excused").length;
  const eligible = attended + missed;
  return {
    attended,
    missed,
    excused,
    total: records.length,
    rate: eligible ? Math.round((attended / eligible) * 100) : null,
  };
}

export type AttendanceWeek = {
  /** Start of the 7-day window, as an ISO timestamp. */
  startsAt: string;
  attended: number;
  missed: number;
  excused: number;
  eligible: number;
  /** Attended ÷ (attended + missed), 0–100, or null when nothing was marked. */
  rate: number | null;
};

/** The last four rolling 7-day windows, oldest first. */
export function attendanceWeeks(records: ParentAttendance[], now = Date.now()): AttendanceWeek[] {
  const weeks = Array.from({ length: 4 }, (_, index) => ({
    startsAt: new Date(now - (4 - index) * 7 * 86_400_000).toISOString(),
    attended: 0,
    missed: 0,
    excused: 0,
  }));
  for (const record of records) {
    const ageDays = (now - Date.parse(record.scheduledStart)) / 86_400_000;
    if (ageDays < 0 || ageDays >= 28) continue;
    const week = weeks[3 - Math.floor(ageDays / 7)];
    if (!week) continue;
    if (record.status === "present" || record.status === "late") week.attended += 1;
    else if (record.status === "absent") week.missed += 1;
    else week.excused += 1;
  }
  return weeks.map((week) => {
    const eligible = week.attended + week.missed;
    return { ...week, eligible, rate: eligible ? (week.attended / eligible) * 100 : null };
  });
}

/** A plain-language reading of the four-week trend. */
export function attendanceInsight(weeks: AttendanceWeek[], totalRecords: number) {
  const marked = weeks.reduce((sum, week) => sum + week.eligible, 0);
  if (!marked) {
    return totalRecords
      ? `No attendance was marked in the last 4 weeks. ${totalRecords} earlier ${totalRecords === 1 ? "session is" : "sessions are"} listed below.`
      : "No attendance has been recorded yet. Once classes are marked, you’ll see how regularly classes are attended.";
  }
  const sum = (list: AttendanceWeek[]) =>
    list.reduce(
      (total, week) => ({ attended: total.attended + week.attended, eligible: total.eligible + week.eligible }),
      { attended: 0, eligible: 0 },
    );
  const earlier = sum(weeks.slice(0, 2));
  const recent = sum(weeks.slice(2));
  if (earlier.eligible && recent.eligible) {
    const change = Math.round(
      (recent.attended / recent.eligible) * 100 - (earlier.attended / earlier.eligible) * 100,
    );
    const direction =
      change > 0 ? `up ${change} points` : change < 0 ? `down ${Math.abs(change)} points` : "steady";
    return `Attendance is ${direction} over the last 2 weeks (${recent.attended} of ${recent.eligible} classes) compared with the 2 weeks before.`;
  }
  const all = sum(weeks);
  return `${Math.round((all.attended / all.eligible) * 100)}% attendance across ${all.eligible} marked ${all.eligible === 1 ? "class" : "classes"} in the last 4 weeks.`;
}

/** Outstanding balance across invoices that are still valid. */
export function balanceDue(finance: ParentStudentFinance | null) {
  if (!finance) return 0;
  return finance.charges
    .filter((charge) => charge.status !== "voided")
    .reduce((total, charge) => total + charge.balancePaise, 0);
}
