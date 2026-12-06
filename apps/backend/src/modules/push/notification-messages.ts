import type { WebPushMessage } from "./web-push-sender.js";

/**
 * The wording of every push notification, in one place.
 *
 * Notifications can appear on a locked screen, so they name a child by first name only and never
 * include coach notes, assessment results, or fees; the app shows those after the tap. Titles lead
 * with what kind of message it is ("Notice", "Class in 30 min") so it can be read at a glance.
 */

type AttendanceStatus = "present" | "absent" | "late" | "excused";

export function clip(text: string, length: number) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > length ? `${flat.slice(0, length - 1)}…` : flat;
}

function batchLabel(batchName: string | null) {
  return batchName ? clip(batchName, 50) : "Class";
}

const statusPhrase: Record<AttendanceStatus, string> = {
  present: "was present",
  absent: "was marked absent",
  late: "arrived late",
  excused: "was excused",
};

export function noticeMessage(input: {
  announcementId: string;
  title: string;
  body: string;
  role: "owner" | "staff" | "coach" | "parent";
}): WebPushMessage {
  const url = input.role === "coach" ? "/coach/notices" : "/parent/notices";
  return {
    kind: "notice",
    title: clip(`Notice · ${input.title}`, 80),
    body: clip(input.body, 160),
    url,
    tag: `notice-${input.announcementId}`,
    actions: [{ action: "open-notice", title: "View notice", url }],
    countsAsUnread: true,
  };
}

/** One message per parent device, covering every child of theirs in the session. */
export function parentAttendanceMessage(input: {
  sessionId: string;
  batchName: string | null;
  children: { firstName: string; status: AttendanceStatus }[];
}): WebPushMessage {
  const children = input.children.map((child) => ({ ...child, firstName: clip(child.firstName, 30) }));
  const body =
    children.length === 1
      ? `${children[0]!.firstName} ${statusPhrase[children[0]!.status]}.`
      : `${children.map((child) => `${child.firstName}: ${child.status}`).join(" · ")}.`;
  return {
    kind: "attendance",
    title: `Attendance · ${batchLabel(input.batchName)}`,
    body: clip(`${body} Tap to see the full record.`, 160),
    url: "/parent/attendance",
    tag: `attendance-${input.sessionId}`,
    actions: [{ action: "open-attendance", title: "View attendance", url: "/parent/attendance" }],
  };
}

export function staffAttendanceMessage(input: {
  sessionId: string;
  batchName: string | null;
  counts: Partial<Record<AttendanceStatus, number>>;
}): WebPushMessage {
  const order: AttendanceStatus[] = ["present", "late", "absent", "excused"];
  const parts = order
    .filter((status) => (input.counts[status] ?? 0) > 0)
    .map((status) => `${input.counts[status]} ${status}`);
  return {
    kind: "attendance",
    title: `Attendance submitted · ${batchLabel(input.batchName)}`,
    body: parts.length ? `${parts.join(", ")}.` : "A coach completed the class.",
    url: "/attendance",
    tag: `attendance-${input.sessionId}`,
    actions: [{ action: "open-attendance", title: "View attendance", url: "/attendance" }],
  };
}

export function progressMessage(input: { studentId: string; firstName: string }): WebPushMessage {
  return {
    kind: "progress",
    title: `Progress update · ${clip(input.firstName, 30)}`,
    body: "A coach shared a new result or note. Tap to read it.",
    url: "/parent/progress",
    tag: `progress-${input.studentId}`,
    actions: [{ action: "open-progress", title: "View progress", url: "/parent/progress" }],
  };
}

export function classReminderMessage(input: {
  sessionId: string;
  batchName: string;
  startsAt: string;
  minutesAway: number;
  venue: string | null;
}): WebPushMessage {
  const url = `/coach/classes/${input.sessionId}`;
  return {
    kind: "reminder",
    title: `Class in ${input.minutesAway} min · ${clip(input.batchName, 50)}`,
    body: `Starts at ${input.startsAt}${input.venue ? ` at ${clip(input.venue, 60)}` : ""}. Check in when you arrive.`,
    url,
    tag: `reminder-${input.sessionId}`,
    actions: [
      { action: "check-in", title: "Check in", url },
      { action: "open-today", title: "Today’s classes", url: "/coach" },
    ],
  };
}

export function testMessage(): WebPushMessage {
  return {
    kind: "test",
    title: "Test notification",
    body: "Notifications are working on this device.",
    url: "/",
    tag: "test-notification",
  };
}
