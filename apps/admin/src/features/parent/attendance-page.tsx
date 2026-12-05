"use client";

import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState, Notice, PageHeading, Panel, SectionHeading, Spinner } from "@/features/portal/portal-ui";
import { AttendanceTrendChart } from "./attendance-trend-chart";
import { ChildPage, ConsentRequired } from "./parent-layout";
import { useParent } from "./parent-provider";
import {
  academyDate,
  attendanceInsight,
  attendanceSummary,
  attendanceWeeks,
} from "./parent-format";

/** Validated categorical slots 1–3 (light). Swatches always sit beside a text label and count. */
const PART_COLORS = { attended: "#257de0", missed: "#f47230", excused: "#00b894" } as const;

const statusLabel = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" } as const;

export default function ParentAttendancePage() {
  const { attendance, sections, timeZone, selectedChild, consentRequired } = useParent();
  const summary = attendanceSummary(attendance);
  const weeks = attendanceWeeks(attendance);
  const parts = (
    [
      ["attended", "Attended", summary.attended],
      ["missed", "Missed", summary.missed],
      ["excused", "Excused", summary.excused],
    ] as const
  ).filter(([, , count]) => count > 0);

  return (
    <>
      <PageHeading
        title="Attendance"
        description={`Classes ${selectedChild?.firstName ?? "your child"} has attended, as recorded by coaches.`}
      />
      <ChildPage>
        {consentRequired ? (
          <ConsentRequired what="attendance" />
        ) : sections.attendance.loading ? (
          <Spinner label="Loading attendance…" />
        ) : sections.attendance.error ? (
          <Notice tone="error">{sections.attendance.error}</Notice>
        ) : attendance.length === 0 ? (
          <EmptyState
            icon="check-circle"
            title="No attendance recorded yet"
            detail="Attendance appears here after a coach records a class."
          />
        ) : (
          <>
            <Panel>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
                <div>
                  <dt className="text-sm text-text-secondary">Attendance rate</dt>
                  <dd className="text-3xl font-bold tracking-tight">
                    {summary.rate === null ? "—" : `${summary.rate}%`}
                  </dd>
                </div>
                {(
                  [
                    ["attended", "Attended", summary.attended],
                    ["missed", "Missed", summary.missed],
                    ["excused", "Excused", summary.excused],
                  ] as const
                ).map(([key, label, count]) => (
                  <div key={key}>
                    <dt className="flex items-center gap-1.5 text-sm text-text-secondary">
                      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: PART_COLORS[key] }} />
                      {label}
                    </dt>
                    <dd className="text-3xl font-bold tracking-tight">{count}</dd>
                  </div>
                ))}
              </dl>
              <div
                role="img"
                aria-label={`${summary.attended} attended, ${summary.missed} missed, ${summary.excused} excused, out of ${summary.total} recorded classes.`}
                className="mt-4 flex h-2 gap-[2px] overflow-hidden rounded-full bg-white"
              >
                {parts.map(([key, , count]) => (
                  <span key={key} style={{ flexGrow: count, background: PART_COLORS[key] }} />
                ))}
              </div>
              <p className="mt-3 text-xs leading-5 text-text-secondary">
                Rate = present or late ÷ classes marked present, late, or absent. Excused classes
                don’t count against the rate.
              </p>
            </Panel>

            <SectionHeading title="Last 4 weeks" />
            <Panel>
              <p className="text-sm leading-6">{attendanceInsight(weeks, attendance.length)}</p>
              {weeks.some((week) => week.rate !== null) ? (
                <div className="mt-4">
                  <AttendanceTrendChart
                    weeks={weeks}
                    labelFor={(week) => academyDate(week.startsAt, timeZone, { day: "numeric", month: "short" })}
                  />
                </div>
              ) : null}
            </Panel>

            <SectionHeading title="Class history" action={{ label: `${attendance.length} recorded` }} />
            <Panel className="p-0">
              <ul className="divide-y divide-line">
                {attendance.map((record) => (
                  <li key={record.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{record.batchName}</span>
                      <span className="text-text-secondary">
                        {academyDate(record.scheduledStart, timeZone, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </span>
                    <StatusBadge status={record.status} label={statusLabel[record.status]} />
                  </li>
                ))}
              </ul>
            </Panel>
          </>
        )}
      </ChildPage>
    </>
  );
}
