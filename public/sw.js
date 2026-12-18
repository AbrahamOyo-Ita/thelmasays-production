/* ThelmaSays Business service worker. Scope: /admin (D-013).
 * ADM-007: cache the shell, fonts and icons only. Private API, payments, CVs, coaching and exports are network only.
 * ADM-008: offline navigations get a branded page, never stale money figures.
 */
const VERSION = "ts-admin-2026-12-18-1";
const SHELL = ["/admin/offline", "/admin/icons/icon-192.png", "/admin/icons/badge-96.png", "/admin/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // network only

  // Immutable build assets and fonts: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/admin/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Admin pages: always network, branded offline page on failure. Never cache page HTML (it holds money figures).
  if (req.mode === "navigate" && url.pathname.startsWith("/admin")) {
    event.respondWith(fetch(req).catch(() => caches.match("/admin/offline")));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "ThelmaSays", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "ThelmaSays";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag, // NTF-004: repeats collapse
      renotify: Boolean(data.tag),
      icon: "/admin/icons/icon-192.png",
      badge: "/admin/icons/badge-96.png",
      data: { url: typeof data.url === "string" && data.url.startsWith("/admin") ? data.url : "/admin" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/admin", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of all) {
        if (new URL(c.url).pathname.startsWith("/admin") && "focus" in c) {
          await c.focus();
          if ("navigate" in c) return c.navigate(target);
          return;
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
