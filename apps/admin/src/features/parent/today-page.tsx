"use client";

import { Icon } from "@/components/ui/icon";
import { InstallNudge } from "@/features/pwa/install-card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  LinkPanel,
  PageHeading,
  Panel,
  SectionHeading,
  Spinner,
} from "@/features/portal/portal-ui";
import { ChildPage } from "./parent-layout";
import { useParent } from "./parent-provider";
import { attendanceSummary, balanceDue, money, schedulesFromNow } from "./parent-format";
import { ScheduleRow } from "./schedule-row";

export default function ParentTodayPage() {
  const {
    user,
    selectedChild,
    attendance,
    schedules,
    finance,
    announcements,
    sections,
    timeZone,
    announcementsLoading,
    consentRequired,
  } = useParent();
  const firstName = user.displayName.split(" ")[0];
  const summary = attendanceSummary(attendance);
  const upcoming = schedulesFromNow(schedules, timeZone).slice(0, 2);
  const latest = announcements[0];
  const unread = announcements.filter((item) => !item.readAt).length;
  const due = balanceDue(finance);

  return (
    <>
      <InstallNudge />
      <PageHeading
        title={`Hi, ${firstName}`}
        description={
          selectedChild
            ? `Here’s ${selectedChild.firstName}’s week at ${user.academyName}.`
            : user.academyName
        }
      />
      <ChildPage>
        <LinkPanel
          href={consentRequired ? "/parent/profile/privacy" : "/parent/attendance"}
          className="flex items-center gap-4 p-5"
        >
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-4 border-[#d9f2df] text-lg font-bold text-[#1d6b31]">
            {consentRequired || sections.attendance.loading
              ? "—"
              : summary.rate === null
                ? "—"
                : `${summary.rate}%`}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Attendance</p>
            <p className="text-sm leading-6 text-text-secondary">
              {consentRequired
                ? "Give consent to see attendance and progress."
                : sections.attendance.loading
                  ? "Loading…"
                  : summary.rate === null
                    ? "No classes recorded yet."
                    : `${summary.attended} attended · ${summary.missed} missed${summary.excused ? ` · ${summary.excused} excused` : ""}`}
            </p>
          </div>
          <Icon name="chevron-right" size={18} className="text-muted" />
        </LinkPanel>

        <SectionHeading
          title="Next classes"
          action={{ label: "Full schedule", href: "/parent/schedule" }}
        />
        {sections.schedule.loading ? (
          <Spinner label="Loading schedule…" />
        ) : upcoming.length ? (
          <ul className="space-y-2">
            {upcoming.map((schedule) => (
              <li key={schedule.id}>
                <ScheduleRow schedule={schedule} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        ) : (
          <Panel className="text-sm text-text-secondary">
            No weekly classes are scheduled yet.
          </Panel>
        )}

        <SectionHeading
          title="From the academy"
          action={{ label: unread ? `${unread} new` : "All notices", href: "/parent/notices" }}
        />
        {announcementsLoading ? (
          <Spinner label="Loading notices…" />
        ) : latest ? (
          <LinkPanel href="/parent/notices">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 truncate font-semibold">{latest.title}</p>
              {!latest.readAt ? <StatusBadge status="scheduled" label="New" /> : null}
            </div>
            <p className="mt-1 line-clamp-2 text-sm leading-6 text-text-secondary">{latest.body}</p>
          </LinkPanel>
        ) : (
          <Panel className="text-sm text-text-secondary">No notices right now.</Panel>
        )}

        <SectionHeading title="Payments" />
        <LinkPanel href="/parent/payments" className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-secondary text-text-secondary">
            <Icon name="receipt" size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {sections.payments.loading
                ? "Loading…"
                : finance && due > 0
                  ? `${money(due, finance.currency)} due`
                  : "Nothing due"}
            </p>
            <p className="text-sm text-text-secondary">Statements and receipts</p>
          </div>
          <Icon name="chevron-right" size={18} className="text-muted" />
        </LinkPanel>
      </ChildPage>
    </>
  );
}
