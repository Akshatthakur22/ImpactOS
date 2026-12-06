/* SportDesk service worker.
 *
 * Caching policy:
 * - Hashed Next.js build assets and app icons: cache-first (their URLs change on every build).
 * - Page navigations: network-first, falling back to the last cached copy of that page and then
 *   to the offline page. Pages are client-rendered shells and contain no academy data.
 * - API requests are never intercepted or cached; student and family data stays out of the
 *   service worker cache.
 */
const VERSION = "sportdesk-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline";
const PRECACHE_URLS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/badge-96.png",
  "/icons/icon-512.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGE_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !key.startsWith(`${VERSION}-`)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isCacheableStatic(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && response.type === "basic") await cache.put(request, response.clone());
  return response;
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic") await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const offline = await cache.match(OFFLINE_URL);
    return offline ?? Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (isCacheableStatic(url)) event.respondWith(cacheFirst(request));
});

/** Only open same-origin app paths from a notification. */
function safeTargetPath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function text(value, max) {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/* Unread count on the app icon (Badging API: iOS/iPadOS 16.4+ Home Screen apps, desktop
 * installs; Android shows its own notification dot). The open app reports the real count after
 * it loads notices; a push for a new notice adds one until then. The count is stored because the
 * browser stops this worker between events. It holds a number only, no academy data. */
const STATE_CACHE = `${VERSION}-state`;
const UNREAD_KEY = "/__sw-state/unread-count";

async function readUnreadCount() {
  const cached = await (await caches.open(STATE_CACHE)).match(UNREAD_KEY);
  const value = cached ? Number.parseInt(await cached.text(), 10) : 0;
  return Number.isInteger(value) && value > 0 ? value : 0;
}

async function setUnreadCount(count) {
  const value = Math.max(0, Math.min(count, 999));
  await (await caches.open(STATE_CACHE)).put(UNREAD_KEY, new Response(String(value)));
  const nav = self.navigator;
  if (!nav || typeof nav.setAppBadge !== "function") return;
  try {
    if (value > 0) await nav.setAppBadge(value);
    else await nav.clearAppBadge();
  } catch {
    // Not allowed here (for example, notification permission was revoked).
  }
}

self.addEventListener("message", (event) => {
  if (event.origin && event.origin !== self.location.origin) return;
  const data = event.data;
  if (data && data.type === "unread-count" && Number.isInteger(data.count) && data.count >= 0) {
    event.waitUntil(setUnreadCount(data.count));
  }
});

/*
 * Payload (see apps/backend/src/modules/push/web-push-sender.ts):
 * { kind, title, body, url, tag?, actions?: [{ action, title, url }], countsAsUnread?, timestamp? }
 * The operating system draws the notification; these options are what a web app can set.
 */
self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data ? event.data.text() : "" };
  }
  const title = text(payload.title, 120) || "SportDesk";
  const tag = text(payload.tag, 120) || undefined;
  const actions = (Array.isArray(payload.actions) ? payload.actions : [])
    .filter((item) => item && typeof item.action === "string" && typeof item.title === "string")
    .slice(0, 2)
    .map((item) => ({ action: text(item.action, 40), title: text(item.title, 30), url: safeTargetPath(item.url) }));
  const options = {
    body: text(payload.body, 400),
    // Large icon beside the text.
    icon: "/icons/icon-192.png",
    // Android status bar: a white silhouette on transparent.
    badge: "/icons/badge-96.png",
    tag,
    // Re-alert when an update replaces an earlier notification with the same tag.
    renotify: Boolean(tag),
    timestamp: Number.isFinite(payload.timestamp) ? payload.timestamp : Date.now(),
    actions: actions.map(({ action, title: label }) => ({ action, title: label })),
    data: {
      url: safeTargetPath(payload.url),
      actions: Object.fromEntries(actions.map((item) => [item.action, item.url])),
    },
  };
  // Safari has no notification buttons; tapping the notification opens `url` there.
  if (typeof Notification === "undefined" || !Notification.maxActions) delete options.actions;
  const work = [self.registration.showNotification(title, options)];
  if (payload.countsAsUnread === true) {
    work.push(readUnreadCount().then((count) => setUnreadCount(count + 1)));
  }
  event.waitUntil(Promise.all(work).catch(() => undefined));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = (event.action && data.actions && data.actions[event.action]) || data.url;
  const target = new URL(safeTargetPath(path), self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.navigate(target).then((navigated) => (navigated ?? client).focus());
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
