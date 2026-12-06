"use client";

import { useEffect, useState } from "react";
import { BrandSplash } from "@/components/brand/animations";
import { BrandSymbol } from "@/components/brand/logo";

/** The Sport Desk symbol for cards and small spaces (sign-in problems, offline page). */
export function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  return <BrandSymbol size={size === "sm" ? 36 : 44} />;
}

/**
 * Full-screen launch screen. It continues the phone's own launch screen (the red symbol on Ink,
 * see the manifest and the iOS launch images) and plays the launch animation while the app gets
 * ready. It is replaced as soon as the app is ready; the label appears only if the wait passes
 * two seconds, and a retry after ten.
 */
export function PortalSplash({ label }: { label: string }) {
  const [phase, setPhase] = useState<"quiet" | "label" | "slow">("quiet");

  useEffect(() => {
    const showLabel = window.setTimeout(() => setPhase("label"), 2_000);
    const slow = window.setTimeout(() => setPhase("slow"), 10_000);
    return () => {
      window.clearTimeout(showLabel);
      window.clearTimeout(slow);
    };
  }, []);

  return (
    <main className="grid min-h-dvh place-items-center bg-brand-ink px-6 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="flex flex-col items-center gap-6" role="status" aria-live="polite">
        <BrandSplash height={56} reversed />
        <p
          className={`min-h-6 text-sm text-white/70 transition-opacity duration-300 ${
            phase === "quiet" ? "opacity-0" : "opacity-100"
          }`}
        >
          {phase === "slow" ? "Still connecting… Check your internet connection." : label}
        </p>
        {phase === "slow" ? (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="sd-fade-in min-h-10 rounded-xl border border-white/25 px-4 text-sm font-semibold text-white hover:bg-white/10"
          >
            Try again
          </button>
        ) : null}
      </div>
    </main>
  );
}
