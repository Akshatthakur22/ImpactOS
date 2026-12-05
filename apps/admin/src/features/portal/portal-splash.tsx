export function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-xl bg-[#133c3b] font-black text-white ${
        size === "sm" ? "h-9 w-9 text-xs" : "h-11 w-11 text-sm"
      }`}
    >
      SD
    </span>
  );
}

export function PortalSplash({ label }: { label: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface-secondary px-6">
      <div className="flex flex-col items-center gap-4 text-sm text-text-secondary" role="status">
        <BrandMark />
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
          {label}
        </span>
      </div>
    </main>
  );
}
