"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/hooks/use-auth";
import { getAnnouncements } from "@/lib/announcements-api";
import type { AdminAnnouncement } from "@sportdesk/contracts";
import { PageLoader } from "@/components/brand/page-loader";

type NotificationItem = {
  id: string;
  title: string;
  detail: string;
  time: string;
  badge: string;
  badgeColor: string;
};

function formatRelativeTime(dateString: string): string {
  const diffInMinutes = Math.floor((Date.now() - new Date(dateString).getTime()) / 60000);
  if (diffInMinutes < 1) return "Just now";
  if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return `${diffInHours}h ago`;
  return `${Math.floor(diffInHours / 24)}d ago`;
}

function toItem(item: AdminAnnouncement): NotificationItem {
  const published = item.status === "published";
  return {
    id: `notice-${item.id}`,
    title: item.title,
    detail: item.body,
    time: formatRelativeTime(item.publishedAt || item.createdAt),
    badge: published ? `Published to ${item.audience}` : "Draft notice",
    badgeColor: published ? "bg-[#34C759]/10 text-[#34C759]" : "bg-[#FF9500]/10 text-[#FF9500]",
  };
}

/** Notices in the admin header. What you have read is remembered per person on this browser. */
export function NotificationPopover() {
  const { accessToken, refreshSession, user } = useAuth();
  const storageKey = `sportdesk-read-notifications:${user?.id ?? "anonymous"}`;
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey);
      setReadIds(new Set(stored ? (JSON.parse(stored) as string[]) : []));
    } catch {
      // Storage unavailable (private browsing): everything shows as unread.
    }
  }, [storageKey]);

  useEffect(() => {
    if (!accessToken) return;
    setLoading(true);
    getAnnouncements(accessToken, refreshSession)
      .then((announcements) => {
        setNotifications(
          [...announcements]
            .sort(
              (a, b) =>
                new Date(b.publishedAt || b.createdAt).getTime() -
                new Date(a.publishedAt || a.createdAt).getTime(),
            )
            .map(toItem),
        );
        setLoadFailed(false);
      })
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }, [accessToken, refreshSession]);

  // Handle outside click & ESC key to close popover
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function markAsRead(ids: string[]) {
    const next = new Set([...readIds, ...ids]);
    setReadIds(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
    } catch {
      // Ignore storage errors
    }
  }

  const unreadCount = notifications.filter((item) => !readIds.has(item.id)).length;

  return (
    <div className="relative" ref={containerRef}>
      {/* Trigger Button with Dynamic Unread Badge */}
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`relative grid h-8 w-8 place-items-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          open
            ? "bg-accent/10 text-accent"
            : "text-[#6E6E73] hover:bg-surface-secondary hover:text-foreground"
        }`}
      >
        <Icon name="megaphone" size={16} />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF3B30] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF3B30]" />
          </span>
        )}
      </button>

      {/* Popover Card */}
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2.5 w-[min(92vw,380px)] rounded-2xl border border-[#E5E5EA] bg-white shadow-[0_16px_40px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E5E5EA] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-bold text-foreground">Notifications & Notices</h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[#FF3B30]/10 px-2 py-0.5 text-[10px] font-bold text-[#FF3B30]">
                  {unreadCount} new
                </span>
              ) : (
                <span className="rounded-full bg-surface-secondary px-2 py-0.5 text-[10px] font-semibold text-[#8E8E93]">
                  0 unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAsRead(notifications.map((item) => item.id))}
                className="text-[11px] font-semibold text-accent hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* List Content */}
          <div className="max-h-[340px] overflow-y-auto divide-y divide-[#E5E5EA]">
            {loading && notifications.length === 0 ? (
              <PageLoader label="Loading updates…" size={40} className="min-h-[120px] py-6" />
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-surface-secondary text-[#8E8E93]">
                  <Icon name="check-circle" size={18} />
                </span>
                <p className="mt-2.5 text-xs font-semibold text-foreground">
                  {loadFailed ? "Couldn’t load notices" : "No notices yet"}
                </p>
                <p className="mt-1 text-[11px] text-[#8E8E93]">
                  {loadFailed
                    ? "Check your connection, then open this again."
                    : "Notices you write or publish appear here."}
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const unread = !readIds.has(item.id);
                return (
                <Link
                  key={item.id}
                  href="/notices"
                  onClick={() => {
                    markAsRead([item.id]);
                    setOpen(false);
                  }}
                  className={`group flex items-start gap-3 p-3.5 transition-colors hover:bg-surface-secondary/70 ${
                    unread ? "bg-accent/[0.03]" : ""
                  }`}
                >
                  <span
                    className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"
                  >
                    <Icon name="megaphone" size={15} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-foreground group-hover:text-accent">
                        {item.title}
                      </p>
                      <span className="shrink-0 text-[10px] text-[#8E8E93] tabular-nums">
                        {item.time}
                      </span>
                    </div>

                    <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#6E6E73]">
                      {item.detail}
                    </p>

                    <div className="mt-2 flex items-center gap-2">
                      <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${item.badgeColor}`}>
                        {item.badge}
                      </span>
                      {unread && (
                        <span className="h-1.5 w-1.5 rounded-full bg-accent">
                          <span className="sr-only">Unread</span>
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
                );
              })
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between border-t border-[#E5E5EA] bg-[#F9F9FB] px-4 py-2.5">
            <Link
              href="/notices"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              <Icon name="plus" size={13} />
              <span>Broadcast Notice</span>
            </Link>

            <Link
              href="/notices"
              onClick={() => setOpen(false)}
              className="text-[11px] font-medium text-[#8E8E93] hover:text-foreground"
            >
              All notices →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
