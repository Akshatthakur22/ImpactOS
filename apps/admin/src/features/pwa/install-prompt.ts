"use client";

import { useSyncExternalStore } from "react";

/** Chromium's install prompt event (not in the standard DOM typings). */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

let capturing = false;

/** Call once at app start: the browser fires `beforeinstallprompt` only early in the page's life. */
export function captureInstallPrompt() {
  if (capturing) return;
  capturing = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    notify();
  });
}

export function isStandalone() {
  return (
    installed ||
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isAppleMobile() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/** Built-in browsers of social apps (Facebook, Instagram, Android web views) can't install web apps. */
export function isInAppBrowser() {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|; wv\)/i.test(navigator.userAgent);
}

type InstallState =
  | { kind: "installed" }
  | { kind: "in-app" }
  | { kind: "prompt"; install: () => Promise<void> }
  | { kind: "ios" }
  | { kind: "manual" };

let cachedState: InstallState = { kind: "manual" };
let cachedKey = "";

function snapshot(): InstallState {
  const key = `${isStandalone()}|${Boolean(deferredPrompt)}|${isAppleMobile()}|${isInAppBrowser()}`;
  if (key === cachedKey) return cachedState;
  cachedKey = key;
  if (isStandalone()) cachedState = { kind: "installed" };
  else if (isInAppBrowser()) cachedState = { kind: "in-app" };
  else if (deferredPrompt) {
    const promptEvent = deferredPrompt;
    cachedState = {
      kind: "prompt",
      install: async () => {
        await promptEvent.prompt();
        await promptEvent.userChoice;
        deferredPrompt = null;
        notify();
      },
    };
  } else if (isAppleMobile()) cachedState = { kind: "ios" };
  else cachedState = { kind: "manual" };
  return cachedState;
}

const serverState: InstallState = { kind: "manual" };

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot,
    () => serverState,
  );
}
