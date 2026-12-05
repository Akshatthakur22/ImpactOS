import type { ParentSchedule } from "@sportdesk/contracts";
import { Panel } from "@/features/portal/portal-ui";
import { academyNow, clockTime, weekdays } from "./parent-format";

export function ScheduleRow({ schedule, timeZone }: { schedule: ParentSchedule; timeZone: string }) {
  const isToday = schedule.dayOfWeek === academyNow(timeZone).dayIndex;
  const day = weekdays[schedule.dayOfWeek] ?? "";
  const place = [schedule.branchName, schedule.venue].filter(Boolean).join(" · ");
  return (
    <Panel as="div" className={`flex items-center gap-4 ${isToday ? "border-accent" : ""}`}>
      <span
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-sm font-bold ${
          isToday ? "bg-accent text-white" : "bg-surface-secondary text-foreground"
        }`}
      >
        {day.slice(0, 3)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{schedule.batchName}</p>
        <p className="text-sm text-text-secondary">
          {isToday ? "Today · " : ""}
          {clockTime(schedule.startTime)} – {clockTime(schedule.endTime)}
        </p>
        {place ? <p className="truncate text-sm text-text-secondary">{place}</p> : null}
      </div>
    </Panel>
  );
}
