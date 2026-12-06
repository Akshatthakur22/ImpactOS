"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { useAppBadge } from "@/features/pwa/app-badge";
import { BrandMark } from "./portal-splash";
import { useOnlineStatus } from "./use-online-status";

export type PortalNavItem = {
  href: string;
  label: string;
  icon: IconName;
  /** Match only this exact path (used for the portal's home tab). */
  exact?: boolean;
};

function isActive(pathname: string, item: PortalNavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/**
 * Mobile-first shell for the coach and parent portals: a compact header, one scrolling content
 * column, and bottom navigation for the top-level destinations. Safe-area insets keep controls
 * clear of the notch and home indicator when the app is installed to the home screen.
 */
export function PortalShell({
  academyName,
  navItems,
  noticesHref,
  unreadCount,
  unreadCountKnown = true,
  offlineMessage = "You’re offline. Information shown may be out of date.",
  children,
}: {
  academyName: string;
  navItems: readonly PortalNavItem[];
  noticesHref: string;
  unreadCount: number;
  /** False until notices have loaded, so the app icon's badge isn't cleared by a failed load. */
  unreadCountKnown?: boolean;
  offlineMessage?: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const online = useOnlineStatus();
  const noticesActive = pathname === noticesHref;
  useAppBadge(unreadCountKnown ? unreadCount : null);

  return (
    <div className="min-h-dvh bg-surface-secondary text-foreground">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className="mx-auto flex h-16 w-full max-w-2xl items-center gap-3 px-4">
          <BrandMark size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold leading-5 tracking-tight">SportDesk</p>
            <p className="truncate text-xs text-text-secondary">{academyName}</p>
          </div>
          <Link
            href={noticesHref}
            aria-label={`Academy notices${unreadCount ? `, ${unreadCount} unread` : ""}`}
            aria-current={noticesActive ? "page" : undefined}
            className={`relative grid h-11 w-11 place-items-center rounded-full transition ${
              noticesActive ? "bg-accent-soft text-accent" : "text-foreground hover:bg-surface-secondary"
            }`}
          >
            <Icon name="bell" size={21} />
            {unreadCount > 0 ? (
              <span className="absolute right-1.5 top-1.5 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold leading-none text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            ) : null}
          </Link>
        </div>
        {!online ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2 bg-[#fff6eb] px-4 py-2 text-xs font-medium text-[#8a4b00]"
          >
            <Icon name="wifi-off" size={14} />
            {offlineMessage}
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-5">
        {children}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto flex w-full max-w-2xl">
          {navItems.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] transition ${
                    active ? "font-semibold text-accent" : "font-medium text-muted hover:text-foreground"
                  }`}
                >
                  <span
                    className={`grid h-7 w-12 place-items-center rounded-full transition ${
                      active ? "bg-accent-soft" : ""
                    }`}
                  >
                    <Icon name={item.icon} size={20} strokeWidth={active ? 2.2 : 1.8} />
                  </span>
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
