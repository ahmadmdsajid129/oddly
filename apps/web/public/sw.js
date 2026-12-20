/**
 * @file sw.js
 * @package @oddly/web
 *
 * Oddly Service Worker (P10.01, P10.03, P10.04, R2.7).
 * Provides versioned offline caching, network fallbacks to /offline,
 * cache busting on activation, and Web Push notifications.
 * Explicitly bypasses caching for any personalized API responses.
 */

const BUILD_VERSION = "oddly-v1.0.4-20261220";
const CACHE_NAME = `oddly-static-${BUILD_VERSION}`;
const PRECACHE_ASSETS = ["/", "/offline", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn("[SW] Precache partial error (ignored in dev):", err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log("[SW] Deleting stale cache bucket:", key);
            return caches.delete(key);
          }
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") return;

  // 0. Never intercept or cache on localhost during development or HMR hot-updates
  if (
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.pathname.includes("webpack-hmr") ||
    url.pathname.includes(".hot-update.")
  ) {
    return;
  }

  // 1. Strictly bypass service worker caching for personalised/sensitive APIs (R2.7)
  if (
    url.pathname.startsWith("/v1/results") ||
    url.pathname.startsWith("/v1/me") ||
    url.pathname.startsWith("/v1/history") ||
    url.pathname.startsWith("/v1/submissions") ||
    url.pathname.startsWith("/v1/identity") ||
    url.pathname.startsWith("/v1/auth") ||
    url.pathname.startsWith("/v1/push") ||
    url.pathname.startsWith("/v1/qa")
  ) {
    return; // Pass through to network directly, never cache in SW
  }

  // 2. Navigation requests: Network-first with /offline fallback
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => {
        return caches.match("/offline").then((res) => res || fetch(event.request));
      })
    );
    return;
  }

  // 3. Static assets & question illustrations: Cache-first / Stale-While-Revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/illustrations/") ||
    url.pathname.match(/\.(png|jpg|jpeg|svg|webp|css|woff2)$/)
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200 && response.type === "basic") {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return response;
        });
      })
    );
  }
});

// ---------------------------------------------------------------------------
// Web Push Notifications Handler (P10.03, P10.04)
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let data = {
    title: "OmeTwin",
    body: "Today's five are waiting. Find your stranger twin.",
    url: "/",
    tag: "oddly-daily",
  };

  if (event.data) {
    try {
      data = Object.assign(data, event.data.json());
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: "/icon-192.png?v=2",
    badge: "/icon-192.png?v=2",
    tag: data.tag || "oddly-notification",
    data: {
      url: data.url || "/",
      channel: data.channel || "drop_live",
    },
    vibrate: data.channel === "chat" ? [80] : [20, 40, 20],
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options).then(async () => {
      if (!data.url?.startsWith("/qa/")) return;
      for (const client of await clients.matchAll({ type: "window", includeUncontrolled: true })) {
        if (new URL(client.url).pathname === data.url)
          client.postMessage({ room: data.url, notice: data.body });
      }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";
  const channel = event.notification.data?.channel || "drop_live";

  // Track notification open telemetry (P10.09)
  try {
    if (!targetUrl.startsWith("/qa/") && channel !== "chat")
      fetch("/v1/push/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, event: "opened" }),
      }).catch(() => {});
  } catch {
    // ignore
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientList) => {
      const target = new URL(targetUrl, self.location.origin);
      if (target.origin !== self.location.origin) return;
      clientList.sort((a,b) => Number(new URL(b.url).pathname === target.pathname) - Number(new URL(a.url).pathname === target.pathname));
      for (const client of clientList) {
        if (targetUrl.startsWith("/qa/") && new URL(client.url).pathname !== targetUrl) continue;
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          if (!targetUrl.startsWith("/qa/") && client.url !== target.href) {
            const opened = await client.navigate(target.href);
            if (opened) return opened.focus();
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
