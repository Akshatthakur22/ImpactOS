"use client";

import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/cn";
import {
  D_OUTLINE,
  INK,
  LANE_FULL_WIDTH,
  LANE_SMALL,
  LANE_SMALL_WIDTH,
  LANES_FULL,
  SMALL_CUT_BELOW_PX,
  TRACK_RED,
  WORDMARK,
  WORDMARK_IN_LOCKUP,
} from "./brand-paths";

/**
 * Sport Desk logo, drawn inline so it paints with the page (no image request) and can be
 * animated. Each instance gets its own mask id, so any number can share a page.
 */

export function useMaskId(prefix: string) {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** The D with its track cut out. `laneClass` lets animations target the cuts. */
export function SymbolMask({
  id,
  small,
  laneClass,
  laneStyle,
}: {
  id: string;
  small: boolean;
  laneClass?: ((index: number) => string | undefined) | undefined;
  laneStyle?: ((index: number) => CSSProperties | undefined) | undefined;
}) {
  const lanes = small ? [LANE_SMALL] : LANES_FULL;
  return (
    <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
      <path d={D_OUTLINE} fill="#fff" />
      {lanes.map((lane, index) => (
        <path
          key={lane}
          className={laneClass?.(index)}
          style={laneStyle?.(index)}
          pathLength={100}
          d={lane}
          fill="none"
          stroke="#000"
          strokeWidth={small ? LANE_SMALL_WIDTH : LANE_FULL_WIDTH}
        />
      ))}
    </mask>
  );
}

/** Runners: short red dashes that travel along the lanes (loader, header hover). */
export function Runners({
  small,
  className,
  color = TRACK_RED,
}: {
  small: boolean;
  className: string;
  color?: string | undefined;
}) {
  const lanes = small ? [LANE_SMALL] : LANES_FULL;
  return (
    <>
      {lanes.map((lane, index) => (
        <path
          key={lane}
          className={cn(className, small && "sd-small", index === 1 && "sd-second")}
          pathLength={100}
          d={lane}
          fill="none"
          stroke={color}
          strokeWidth={small ? 20 : 9}
          strokeLinecap="round"
        />
      ))}
    </>
  );
}

/**
 * The symbol on its own (app icon, avatars, small spaces). `size` is the rendered height in
 * pixels; below 48 px it uses the one-lane small-size cut, as the usage guide requires.
 */
export function BrandSymbol({
  size = 40,
  color = TRACK_RED,
  className,
  title,
}: {
  size?: number;
  color?: string | undefined;
  className?: string | undefined;
  /** Accessible name. Leave out when the symbol sits next to visible text. */
  title?: string | undefined;
}) {
  const maskId = useMaskId("sd-symbol");
  const small = size < SMALL_CUT_BELOW_PX;
  return (
    <svg
      viewBox="25 24 208 208"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <SymbolMask id={maskId} small={small} />
      <rect width="256" height="256" fill={color} mask={`url(#${maskId})`} />
    </svg>
  );
}

const LOCKUP_RATIO = 864 / 208;

/**
 * Horizontal logo: symbol and wordmark, always together with the kit's spacing. `height` is in
 * pixels; keep it at 29 px or more so the logo is at least 120 px wide (usage guide).
 * `reversed` is for dark backgrounds. `interactive` adds the header hover: the runners do one lap
 * when the surrounding link is hovered or focused (give that link the `sd-logo-host` class).
 */
export function Logo({
  height = 32,
  reversed = false,
  interactive = false,
  className,
  title = "Sport Desk",
}: {
  height?: number;
  reversed?: boolean;
  interactive?: boolean;
  className?: string | undefined;
  title?: string | null;
}) {
  const maskId = useMaskId("sd-logo");
  const small = height < SMALL_CUT_BELOW_PX;
  return (
    <svg
      viewBox="30 24 864 208"
      height={height}
      width={Math.round(height * LOCKUP_RATIO)}
      className={cn("sd-anim shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title ?? undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <SymbolMask id={maskId} small={small} />
      <rect width="256" height="256" fill={TRACK_RED} mask={`url(#${maskId})`} />
      {interactive ? <Runners small={small} className="sd-hover-run" /> : null}
      <path transform={WORDMARK_IN_LOCKUP} fill={reversed ? "#FFFFFF" : INK} d={WORDMARK} />
    </svg>
  );
}
