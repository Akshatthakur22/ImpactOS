import Link from "next/link";
import type { ReactNode, TextareaHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-[-0.03em]">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-text-secondary">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function Panel({
  children,
  className,
  as: Component = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article" | "li";
}) {
  return (
    <Component className={cn("rounded-2xl border border-line bg-white p-4", className)}>
      {children}
    </Component>
  );
}

/** A full-width card that navigates somewhere. */
export function LinkPanel({
  href,
  children,
  className,
  label,
  onClick,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  label?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      aria-label={label}
      {...(onClick ? { onClick } : {})}
      className={cn(
        "block rounded-2xl border border-line bg-white p-4 transition hover:border-line-strong hover:bg-[#fbfbfc] active:scale-[0.995]",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SectionHeading({
  title,
  action,
}: {
  title: string;
  action?: { label: string; href: string } | { label: string } | undefined;
}) {
  return (
    <div className="mb-3 mt-7 flex items-baseline justify-between gap-3">
      <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h2>
      {action ? (
        "href" in action ? (
          <Link href={action.href} className="text-sm font-semibold text-accent hover:underline">
            {action.label}
          </Link>
        ) : (
          <span className="text-sm text-text-secondary">{action.label}</span>
        )
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  detail,
}: {
  icon: IconName;
  title: string;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-white px-6 py-9 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-surface-secondary text-muted">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-3 font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-text-secondary">{detail}</p>
    </div>
  );
}

export function Notice({
  tone,
  children,
  action,
}: {
  tone: "error" | "success" | "info" | "warning";
  children: ReactNode;
  action?: ReactNode;
}) {
  const styles = {
    error: "border-[#f6d4d1] bg-[#fff5f4] text-[#a3271d]",
    success: "border-[#cdebd5] bg-[#f1fbf3] text-[#1d6b31]",
    info: "border-[#cfe3ff] bg-accent-soft text-[#0b4fa3]",
    warning: "border-[#ffe1b8] bg-[#fff8ee] text-[#8a4b00]",
  }[tone];
  const icon: IconName = tone === "error" ? "alert" : tone === "success" ? "check" : "alert";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("mb-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm", styles)}
    >
      <Icon name={icon} size={17} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 leading-6">{children}</div>
      {action}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-10 text-sm text-text-secondary">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label}
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 mb-3 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent-soft"
    >
      <Icon name="chevron-left" size={18} />
      {label}
    </Link>
  );
}

export function Initial({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent",
        size === "lg" ? "h-16 w-16 text-2xl" : "h-10 w-10 text-sm",
      )}
    >
      {name.trim().slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

export function TextArea(
  props: TextareaHTMLAttributes<HTMLTextAreaElement> & { id: string },
) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-[15px] leading-6 text-foreground shadow-sm outline-none transition placeholder:text-muted focus:border-accent focus:ring-4 focus:ring-[#007aff1f]",
        props.className,
      )}
    />
  );
}
