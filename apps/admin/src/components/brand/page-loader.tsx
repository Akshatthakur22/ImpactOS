"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { BrandLoader, BrandLoaderDraw } from "./animations";

/** Fast loads show nothing; the loader appears only after this delay. */
const SHOW_AFTER_MS = 300;
/** After this, say that it is taking longer and offer a retry. */
const SLOW_AFTER_MS = 8_000;

/**
 * Loading state for a page or section. It stays blank for the first 300 ms (so quick loads never
 * flash a loader), then shows the brand loader with `label`. If loading takes more than 8 seconds
 * it switches to the long-wait loader, says so plainly, and offers Try again. Screen readers hear
 * `label` straight away.
 */
export function PageLoader({
  label,
  onRetry,
  className,
  size = 56,
}: {
  label: string;
  /** Defaults to reloading the page. */
  onRetry?: (() => void) | undefined;
  className?: string | undefined;
  size?: number;
}) {
  const [phase, setPhase] = useState<"waiting" | "loading" | "slow">("waiting");
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const show = window.setTimeout(() => setPhase("loading"), SHOW_AFTER_MS);
    const slow = window.setTimeout(() => setPhase("slow"), SLOW_AFTER_MS);
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(slow);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const slow = phase === "slow" || offline;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex min-h-[180px] flex-col items-center justify-center gap-3 px-6 py-10 text-center",
        className,
      )}
    >
      {phase === "waiting" && !offline ? (
        <span className="sr-only">{label}</span>
      ) : slow ? (
        <div className="sd-fade-in flex flex-col items-center gap-3">
          <BrandLoaderDraw size={size + 16} />
          <p className="text-sm font-semibold text-foreground">
            {offline ? "You’re offline" : "Still connecting…"}
          </p>
          <p className="max-w-xs text-sm leading-6 text-text-secondary">
            {offline
              ? "Check your internet connection. This page loads as soon as you’re back online."
              : "This is taking longer than usual. Check your internet connection or try again."}
          </p>
          <button
            type="button"
            onClick={() => (onRetry ? onRetry() : window.location.reload())}
            className="mt-1 min-h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-foreground hover:bg-surface-secondary"
          >
            Try again
          </button>
        </div>
      ) : (
        <div className="sd-fade-in flex flex-col items-center gap-3">
          <BrandLoader size={size} />
          <p className="text-sm text-text-secondary">{label}</p>
        </div>
      )}
    </div>
  );
}
