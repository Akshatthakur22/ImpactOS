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

export function ServiceWorkerRegistration() {
  useEffect(() => {
    captureInstallPrompt();
    if (!serviceWorkerEnabled || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // The app works without a service worker; it just cannot be used offline.
      });
  }, []);
  return null;
}
