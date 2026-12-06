import webpush, { WebPushError } from "web-push";

/**
 * Browser push services. Subscriptions are created by browsers, but the endpoint reaches the API
 * as user input, so the server only ever sends to these hosts (no arbitrary outbound requests).
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet, Opera
  "push.services.mozilla.com", // Firefox
  "push.apple.com", // Safari on macOS and installed web apps on iOS/iPadOS 16.4+
  "notify.windows.com", // Edge on Windows
] as const;

export function isAllowedPushEndpoint(endpoint: string) {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

export type WebPushMessage = {
  title: string;
  body: string;
  /** Same-origin app path opened when the notification is tapped. */
  url: string;
  /** Replaces an earlier notification with the same tag instead of stacking. */
  tag?: string;
};

export type WebPushTarget = { endpoint: string; p256dh: string; authSecret: string };

export type WebPushSendOptions = {
  /** Seconds the push service keeps an undelivered message. */
  ttlSeconds: number;
  /**
   * Defaults to "high": every message shows a notification, and at "normal" Android may hold it
   * until the phone leaves Doze (screen off and idle), which looks like push "not working".
   */
  urgency?: "very-low" | "low" | "normal" | "high";
};

export type WebPushDeliveryResult = "sent" | "expired" | "failed";

export type WebPushSender = {
  publicKey: string;
  send(
    target: WebPushTarget,
    message: WebPushMessage,
    options: WebPushSendOptions,
  ): Promise<WebPushDeliveryResult>;
};

export function createWebPushSender(config: {
  publicKey: string;
  privateKey: string;
  subject: string;
}): WebPushSender {
  const vapidDetails = {
    subject: config.subject,
    publicKey: config.publicKey,
    privateKey: config.privateKey,
  };
  return {
    publicKey: config.publicKey,
    async send(target, message, options) {
      if (!isAllowedPushEndpoint(target.endpoint)) return "expired";
      try {
        await webpush.sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.authSecret } },
          JSON.stringify(message),
          {
            vapidDetails,
            TTL: options.ttlSeconds,
            urgency: options.urgency ?? "high",
            timeout: 10_000,
            contentEncoding: "aes128gcm",
          },
        );
        return "sent";
      } catch (error) {
        // 404/410: the browser dropped the subscription (permission revoked, app removed).
        if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
          return "expired";
        }
        // 401/403 usually mean the VAPID keys or subject are wrong (Apple rejects a subject that
        // isn't a real mailto: or https: address); 413 means the payload is too large.
        console.warn(
          JSON.stringify({
            event: "web_push_failed",
            service: new URL(target.endpoint).hostname,
            status: error instanceof WebPushError ? error.statusCode : null,
            reason:
              error instanceof WebPushError
                ? String(error.body ?? "").slice(0, 200)
                : error instanceof Error
                  ? error.name
                  : "unknown error",
          }),
        );
        return "failed";
      }
    },
  };
}
