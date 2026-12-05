"use client";

import { EmptyState, Notice, PageHeading, Spinner } from "@/features/portal/portal-ui";
import { ChildPage } from "./parent-layout";
import { useParent } from "./parent-provider";
import { schedulesFromNow } from "./parent-format";
import { ScheduleRow } from "./schedule-row";

export default function ParentSchedulePage() {
  const { schedules, sections, timeZone, selectedChild } = useParent();
  const ordered = schedulesFromNow(schedules, timeZone);

  return (
    <>
      <PageHeading
        title="Schedule"
        description={`Weekly class times, shown in the academy’s time zone (${timeZone}).`}
      />
      <ChildPage>
        {sections.schedule.loading ? (
          <Spinner label="Loading schedule…" />
        ) : sections.schedule.error ? (
          <Notice tone="error">{sections.schedule.error}</Notice>
        ) : ordered.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No weekly schedule yet"
            detail={`When the academy adds class times for ${selectedChild?.firstName ?? "your child"}, they’ll appear here.`}
          />
        ) : (
          <ul className="space-y-2">
            {ordered.map((schedule) => (
              <li key={schedule.id}>
                <ScheduleRow schedule={schedule} timeZone={timeZone} />
              </li>
            ))}
          </ul>
        )}
      </ChildPage>
    </>
  );
}
