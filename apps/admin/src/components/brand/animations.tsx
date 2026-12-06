"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { INK, SMALL_CUT_BELOW_PX, TRACK_RED, WORDMARK, WORDMARK_IN_LOCKUP } from "./brand-paths";
import { Runners, SymbolMask, useMaskId } from "./logo";

/**
 * Sport Desk logo animations (brand animation kit), drawn inline so they appear with the page and
 * work offline. Motion is defined in globals.css (`sd-*` classes); everything stops for people who
 * turn on "reduce motion", leaving the still logo. Animations never stand in for text: pair each
 * with a visible label or message.
 */

type MarkProps = {
  size?: number;
  className?: string | undefined;
  /** Track Red by default; white on red or dark backgrounds (usage guide). */
  color?: string | undefined;
};

function Mark({
  viewBox = "0 0 256 256",
  size,
  className,
  small,
  laneClass,
  laneStyle,
  fillClass,
  color = TRACK_RED,
  children,
}: {
  viewBox?: string | undefined;
  color?: string | undefined;
  size: number;
  className?: string | undefined;
  small: boolean;
  laneClass?: ((index: number) => string | undefined) | undefined;
  laneStyle?: ((index: number) => CSSProperties | undefined) | undefined;
  fillClass?: string | undefined;
  children?: React.ReactNode;
}) {
  const maskId = useMaskId("sd-anim");
  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={size}
      className={cn("sd-anim shrink-0", className)}
      aria-hidden="true"
      focusable="false"
    >
      <SymbolMask id={maskId} small={small} laneClass={laneClass} laneStyle={laneStyle} />
      <rect className={fillClass} width="256" height="256" fill={color} mask={`url(#${maskId})`} />
      {children}
    </svg>
  );
}

/** Page and section loading: two runners race through the lanes. 64–96 px. */
export function BrandLoader({ size = 64, className, color }: MarkProps) {
  const small = size < SMALL_CUT_BELOW_PX;
  return (
    <Mark size={size} className={className} small={small} color={color}>
      <Runners small={small} className="sd-run" color={color} />
    </Mark>
  );
}

/** Inside buttons and other small spaces: one runner in the one-lane cut. 16–32 px. */
export function BrandSpinner({ size = 18, className, color }: MarkProps) {
  return (
    <Mark size={size} className={className} small color={color}>
      <Runners small className="sd-run" color={color} />
    </Mark>
  );
}

/** Long waits (reports, bulk jobs, a slow connection): the track draws itself, then clears. */
export function BrandLoaderDraw({ size = 96, className, color }: MarkProps) {
  return (
    <Mark
      size={size}
      className={className}
      color={color}
      small={size < SMALL_CUT_BELOW_PX}
      laneClass={(index) => cn("sd-cut sd-draw-loop", index === 1 && "sd-second")}
    />
  );
}

/** Saved, paid, marked present: the lanes draw in, the mark pops and a ring pulses out. Plays once. */
export function BrandSuccess({ size = 64, className }: MarkProps) {
  return (
    <Mark
      viewBox="-40 -40 336 336"
      size={size}
      className={className}
      small={size < SMALL_CUT_BELOW_PX}
      fillClass="sd-pulse"
      laneClass={(index) => cn("sd-cut sd-draw", index === 1 && "sd-second")}
      laneStyle={() => ({ "--sd-dur": ".45s" }) as CSSProperties}
    >
      <circle className="sd-ring" cx="129" cy="128" r="112" fill="none" stroke={TRACK_RED} strokeWidth="8" />
    </Mark>
  );
}

/** Failed payment, sync problem, wrong entry: a short, firm shake. Plays once. */
export function BrandError({ size = 56, className }: MarkProps) {
  return (
    <Mark
      viewBox="-24 0 304 256"
      size={size}
      className={className}
      small={size < SMALL_CUT_BELOW_PX}
      fillClass="sd-shake"
    />
  );
}

/**
 * Determinate progress (imports, uploads): the D fills from the bottom. `value` is 0–1.
 * Announced as a progress bar with `label`.
 */
export function BrandProgress({
  value,
  label,
  size = 56,
  className,
}: MarkProps & { value: number; label: string }) {
  const maskId = useMaskId("sd-progress");
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <svg
      viewBox="25 24 208 208"
      width={size}
      height={size}
      className={cn("sd-anim shrink-0", className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      style={{ "--p": clamped } as CSSProperties}
      focusable="false"
    >
      <SymbolMask id={maskId} small={size < SMALL_CUT_BELOW_PX} />
      <rect width="256" height="256" fill={TRACK_RED} mask={`url(#${maskId})`} opacity=".22" />
      <rect className="sd-fill" width="256" height="256" fill={TRACK_RED} mask={`url(#${maskId})`} />
    </svg>
  );
}

/**
 * App launch and sign-in: the D pops, the track draws, then the name slides in (about 1.5 s,
 * once). Decorative only: it never holds the app back once the app is ready.
 */
export function BrandSplash({
  height = 64,
  reversed = false,
  className,
}: {
  height?: number;
  reversed?: boolean;
  className?: string | undefined;
}) {
  const maskId = useMaskId("sd-splash");
  return (
    <svg
      viewBox="30 24 864 208"
      height={height}
      width={Math.round((height * 864) / 208)}
      className={cn("sd-anim shrink-0", className)}
      role="img"
      aria-label="Sport Desk"
      focusable="false"
    >
      <SymbolMask
        id={maskId}
        small={height < SMALL_CUT_BELOW_PX}
        laneClass={(index) => cn("sd-cut sd-draw", index === 1 && "sd-second")}
        laneStyle={(index) =>
          ({ "--sd-dur": ".8s", "--sd-delay": index === 1 ? ".45s" : ".35s" }) as CSSProperties
        }
      />
      <rect className="sd-pop-in" width="256" height="256" fill={TRACK_RED} mask={`url(#${maskId})`} />
      <g className="sd-word">
        <path transform={WORDMARK_IN_LOCKUP} fill={reversed ? "#FFFFFF" : INK} d={WORDMARK} />
      </g>
    </svg>
  );
}
