"use client";

import {
  WebPushConfigSchema,
  WebPushSubscriptionStateSchema,
  WebPushTestResultSchema,
  type WebPushSubscriptionRequest,
} from "@sportdesk/contracts";
import { ignoreResponse, type PortalRequest } from "@/lib/portal-api";
import { isAppleMobile, isStandalone } from "./install-prompt";
import { syncAppBadge } from "./app-badge";
import { serviceWorkerEnabled } from "./service-worker-registration";

/** Why notifications can't be turned on here, or "available" when they can. */
export type PushAvailability =
  | "available"
  | "unsupported" // browser has no Push API
  | "needs-install" // iPhone/iPad: Safari supports push only for home screen apps
  | "blocked" // the person denied notification permission for this site
  | "no-service-worker"; // development build without the service worker

export function pushAvailability(): PushAvailability {
  if (typeof window === "undefined") return "unsupported";
  if (isAppleMobile() && !isStandalone()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (!serviceWorkerEnabled) return "no-service-worker";
  if (Notification.permission === "denied") return "blocked";
  return "available";
}

async function registration() {
  if (!serviceWorkerEnabled || !("serviceWorker" in navigator)) return null;
  // `ready` waits for activation; getRegistration() first so a missing worker never hangs.
  if (!(await navigator.serviceWorker.getRegistration("/"))) return null;
  return navigator.serviceWorker.ready;
}

async function browserSubscription() {
  const worker = await registration();
  if (!worker || !("pushManager" in worker)) return null;
  return worker.pushManager.getSubscription();
}

function applicationServerKey(base64Url: string) {
  const padded = `${base64Url}${"=".repeat((4 - (base64Url.length % 4)) % 4)}`
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function sameKey(subscription: PushSubscription, expected: Uint8Array) {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return bytes.length === expected.length && bytes.every((value, index) => value === expected[index]);
}

function toRequest(subscription: PushSubscription): WebPushSubscriptionRequest {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
    throw new Error("This browser returned an incomplete notification subscription.");
  }
  return { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } };
}

/** Is this browser subscribed for the signed-in person (not someone who used it before)? */
export async function readPushEnabled(request: PortalRequest) {
  const subscription = await browserSubscription();
  if (!subscription || Notification.permission !== "granted") return false;
  const state = await request("/push/subscriptions/status", WebPushSubscriptionStateSchema, {
    method: "POST",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  return state.subscribed;
}

export class PushSetupError extends Error {}

export async function enablePush(request: PortalRequest) {
  const config = await request("/push/web/config", WebPushConfigSchema);
  if (!config.enabled || !config.publicKey) {
    throw new PushSetupError("Your academy hasn’t set up notifications yet.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new PushSetupError(
      permission === "denied"
        ? "Notifications are blocked for this site. Allow them in your browser or phone settings, then try again."
        : "Notifications weren’t turned on.",
    );
  }
  const worker = await registration();
  if (!worker) throw new PushSetupError("Notifications need the installed app. Reload and try again.");
  const key = applicationServerKey(config.publicKey);
  let subscription = await worker.pushManager.getSubscription();
  // A subscription made with an older server key can't receive messages; replace it.
  if (subscription && !sameKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await request("/push/subscriptions", ignoreResponse, {
    method: "PUT",
    body: JSON.stringify(toRequest(subscription)),
  });
}

/** Turn notifications off for this person on this device. */
export async function disablePush(request: PortalRequest) {
  const subscription = await browserSubscription();
  if (!subscription) return;
  await request("/push/subscriptions", ignoreResponse, {
    method: "DELETE",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  await subscription.unsubscribe();
}

/**
 * On sign-out, stop this device receiving the person's notifications. The browser subscription
 * is dropped even if the server can't be reached, so a later user of the device gets nothing.
 */
export async function releasePushOnSignOut(request: PortalRequest) {
  await syncAppBadge(0).catch(() => undefined);
  const subscription = await browserSubscription().catch(() => null);
  if (!subscription) return;
  await Promise.race([
    request("/push/subscriptions", ignoreResponse, {
      method: "DELETE",
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => undefined),
    new Promise((resolve) => window.setTimeout(resolve, 4_000)),
  ]);
  await subscription.unsubscribe().catch(() => false);
}

/** Seconds the server waits before sending a test, so the person can close the app or lock the phone. */
export const TEST_PUSH_DELAY_SECONDS = 10;

/** Ask the server to send a test notification to this person's devices. */
export async function sendTestPush(request: PortalRequest) {
  return request("/push/test", WebPushTestResultSchema, {
    method: "POST",
    body: JSON.stringify({ delaySeconds: TEST_PUSH_DELAY_SECONDS }),
  });
}
