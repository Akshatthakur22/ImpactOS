const dayKeyFormatters = new Map<string, Intl.DateTimeFormat>();

function dayKey(value: string | Date, timeZone: string) {
  let format = dayKeyFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayKeyFormatters.set(timeZone, format);
  }
  return format.format(new Date(value));
}

export function formatDate(value: string, timeZone: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatTime(value: string, timeZone: string) {
  return new Date(value).toLocaleTimeString("en-IN", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatLongToday(timeZone: string) {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone,
  });
}

export function sameAcademyDay(value: string | Date, timeZone: string, now = new Date()) {
  return dayKey(value, timeZone) === dayKey(now, timeZone);
}

/** Monday of the current week in the academy timezone, as YYYY-MM-DD. */
export function currentWeekStart(timeZone: string) {
  const date = new Date(`${dayKey(new Date(), timeZone)}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function venueLabel(session: { branchName: string | null; venue: string | null }) {
  return [session.branchName, session.venue].filter(Boolean).join(" · ") || "Venue to be confirmed";
}
