"use client";

import { useEffect } from "react";
import { captureInstallPrompt } from "./install-prompt";

/**
 * Registers the app service worker in production builds. Development builds skip it so stale
 * cached pages never hide code changes; set NEXT_PUBLIC_ENABLE_SERVICE_WORKER=true to test
 * install, offline, and push behaviour locally.
 */
export const serviceWorkerEnabled =
  process.env.NODE_ENV === "production" ||
  process.env.NEXT_PUBLIC_ENABLE_SERVICE_WORKER === "true";

/**
 * The service worker opens pages from this device for speed, so right after a release a window can
 * be running the previous version. When the worker reports a new release, reload, but only if the
 * person hasn't started using the window yet (no tap, click, or key press); otherwise the next
 * page change picks up the new version.
 */
function reloadOnUpdateUntilUsed() {
  let used = false;
  const markUsed = () => {
    used = true;
  };
  const options = { capture: true, once: true, passive: true } as const;
  window.addEventListener("pointerdown", markUsed, options);
  window.addEventListener("keydown", markUsed, options);
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === "app-updated" && !used) window.location.reload();
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("pointerdown", markUsed, options);
    window.removeEventListener("keydown", markUsed, options);
    navigator.serviceWorker.removeEventListener("message", onMessage);
  };
}

export function ServiceWorkerRegistration() {
  useEffect(() => {
    captureInstallPrompt();
    if (!serviceWorkerEnabled || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // The app works without a service worker; it just cannot be used offline.
      });
    return reloadOnUpdateUntilUsed();
  }, []);
  return null;
}
