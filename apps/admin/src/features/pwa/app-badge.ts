"use client";

import { useEffect } from "react";
import { serviceWorkerEnabled } from "./service-worker-registration";

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * Show the unread notice count on the installed app's icon (iOS/iPadOS 16.4+ Home Screen apps and
 * desktop installs; Android shows its own dot for unread notifications). The service worker keeps
 * the same count, so pushes that arrive while the app is closed add to the right number.
 */
export async function syncAppBadge(count: number) {
  const value = Math.max(0, Math.min(Math.trunc(count), 999));
  const nav = navigator as BadgeNavigator;
  try {
    if (value > 0) await nav.setAppBadge?.(value);
    else await nav.clearAppBadge?.();
  } catch {
    // Not allowed (for example, notification permission isn't granted on iOS).
  }
  if (!serviceWorkerEnabled || !("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
  (navigator.serviceWorker.controller ?? registration?.active)?.postMessage({
    type: "unread-count",
    count: value,
  });
}

/** Keep the app icon's badge in step with the unread count once it is known. */
export function useAppBadge(unreadCount: number | null) {
  useEffect(() => {
    if (unreadCount === null) return;
    void syncAppBadge(unreadCount);
  }, [unreadCount]);
}
