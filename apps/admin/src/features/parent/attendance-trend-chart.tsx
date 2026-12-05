"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { AttendanceWeek } from "./parent-format";

/** Chart roles (light mode only; the app has no reviewed dark theme yet). Validated palette slot 1. */
const SERIES = "#257de0";
const GRID = "#e5e5ea";
const SURFACE = "#ffffff";

const HEIGHT = 168;
const PAD = { top: 16, right: 40, bottom: 26, left: 34 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/**
 * Four-week attendance rate as a single-series line. Weeks with no marked classes leave a gap
 * rather than plotting a misleading zero. Hover or arrow keys show each week's figures; the same
 * figures are always available in the table view below the chart.
 */
export function AttendanceTrendChart({
  weeks,
  labelFor,
}: {
  weeks: AttendanceWeek[];
  labelFor: (week: AttendanceWeek) => string;
}) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (weeks.length > 1 ? (plotWidth * index) / (weeks.length - 1) : plotWidth / 2);
  const y = (rate: number) => PAD.top + plotHeight - (rate / 100) * plotHeight;

  // Break the line where a week has no marked classes.
  const segments: string[] = [];
  let current: string[] = [];
  weeks.forEach((week, index) => {
    if (week.rate === null) {
      if (current.length > 1) segments.push(current.join(" "));
      current = [];
      return;
    }
    current.push(`${current.length ? "L" : "M"}${x(index).toFixed(1)},${y(week.rate).toFixed(1)}`);
  });
  if (current.length > 1) segments.push(current.join(" "));

  const lastIndex = weeks.map((week) => week.rate !== null).lastIndexOf(true);
  const lastWeek = lastIndex >= 0 ? weeks[lastIndex] : undefined;

  function nearestIndex(clientX: number, target: Element) {
    const box = target.getBoundingClientRect();
    const relative = clientX - box.left;
    let best = 0;
    weeks.forEach((_, index) => {
      if (Math.abs(x(index) - relative) < Math.abs(x(best) - relative)) best = index;
    });
    return best;
  }

  function handleKey(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : -1;
    setActive((index) => Math.min(weeks.length - 1, Math.max(0, (index ?? (step > 0 ? -1 : weeks.length)) + step)));
  }

  const activeWeek = active === null ? null : weeks[active];

  return (
    <div ref={ref} className="relative">
      {width > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Weekly attendance rate for the last four weeks. Use the left and right arrow keys to read each week, or open the table below."
          tabIndex={0}
          className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
          onPointerMove={(event: PointerEvent<SVGSVGElement>) => setActive(nearestIndex(event.clientX, event.currentTarget))}
          onPointerDown={(event: PointerEvent<SVGSVGElement>) => setActive(nearestIndex(event.clientX, event.currentTarget))}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setActive(null);
          }}
          onKeyDown={handleKey}
          onBlur={() => setActive(null)}
        >
          {[0, 50, 100].map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth={1} />
              <text
                x={PAD.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-[var(--text-secondary)] text-[11px] tabular-nums"
              >
                {tick}%
              </text>
            </g>
          ))}
          {weeks.map((week, index) => (
            <text
              key={week.startsAt}
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor={index === 0 ? "start" : index === weeks.length - 1 ? "end" : "middle"}
              className="fill-[var(--text-secondary)] text-[11px]"
            >
              {labelFor(week)}
            </text>
          ))}
          {activeWeek ? (
            <line
              x1={x(active!)}
              x2={x(active!)}
              y1={PAD.top}
              y2={PAD.top + plotHeight}
              stroke="#c7c7cc"
              strokeWidth={1}
            />
          ) : null}
          {segments.map((path) => (
            <path key={path} d={path} fill="none" stroke={SERIES} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {weeks.map((week, index) =>
            week.rate === null ? null : (
              <circle
                key={week.startsAt}
                cx={x(index)}
                cy={y(week.rate)}
                r={active === index ? 6 : 4}
                fill={SERIES}
                stroke={SURFACE}
                strokeWidth={2}
              />
            ),
          )}
          {lastWeek && lastWeek.rate !== null ? (
            <text
              x={x(lastIndex) + 9}
              y={y(lastWeek.rate)}
              dominantBaseline="middle"
              className="fill-[var(--foreground)] text-[12px] font-semibold"
            >
              {Math.round(lastWeek.rate)}%
            </text>
          ) : null}
        </svg>
      ) : (
        <div style={{ height: HEIGHT }} />
      )}

      {activeWeek && active !== null ? (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 w-40 rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-[var(--shadow-elevated)]"
          style={{ left: Math.min(Math.max(0, x(active) - 80), Math.max(0, width - 160)) }}
        >
          <p className="text-base font-semibold text-foreground">
            {activeWeek.rate === null ? "No classes marked" : `${Math.round(activeWeek.rate)}%`}
          </p>
          <p className="text-text-secondary">
            Week of {labelFor(activeWeek)}
            {activeWeek.eligible ? ` · ${activeWeek.attended} of ${activeWeek.eligible} classes` : ""}
          </p>
        </div>
      ) : null}

      <details className="mt-3 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-accent">
          Show as table
        </summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-text-secondary">
            <tr>
              <th scope="col" className="py-1.5 font-medium">Week of</th>
              <th scope="col" className="py-1.5 text-right font-medium">Attended</th>
              <th scope="col" className="py-1.5 text-right font-medium">Missed</th>
              <th scope="col" className="py-1.5 text-right font-medium">Excused</th>
              <th scope="col" className="py-1.5 text-right font-medium">Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {weeks.map((week) => (
              <tr key={week.startsAt}>
                <th scope="row" className="py-1.5 font-normal">{labelFor(week)}</th>
                <td className="py-1.5 text-right">{week.attended}</td>
                <td className="py-1.5 text-right">{week.missed}</td>
                <td className="py-1.5 text-right">{week.excused}</td>
                <td className="py-1.5 text-right">{week.rate === null ? "—" : `${Math.round(week.rate)}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
