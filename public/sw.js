/* FitPlan service worker: keeps the app's pages and files on the phone so it opens without signal.
 * Rules (see strategyFor): hashed build files and icons come from the cache first; pages and page data
 * come from the network first (4 s), falling back to the last copy; API, auth, sign-in pages, server
 * actions and other sites are never cached. Logging out clears everything (message "clear"). */
const VERSION = "v3";
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const PRECACHE = ["/offline.html", "/icons/icon-192.png", "/icons/icon-512.png", "/manifest.webmanifest"];
const NETWORK_TIMEOUT_MS = 4000;

/** @returns {"static" | "page" | "none"} */
function strategyFor(request, origin) {
  if (request.method !== "GET") return "none";
  const url = new URL(request.url);
  if (url.origin !== origin) return "none";
  if (request.headers.get("Next-Action")) return "none";
  const p = url.pathname;
  if (p.startsWith("/api/") || p.startsWith("/auth/") || p === "/sw.js") return "none";
  if (p === "/login" || p === "/signup" || p.startsWith("/login/") || p.startsWith("/signup/")) return "none";
  if (p.startsWith("/_next/static/") || p.startsWith("/icons/") || p.startsWith("/vendor/") || p === "/manifest.webmanifest" || p === "/offline.html" || p === "/apple-icon.png") {
    return "static";
  }
  if (p.startsWith("/_next/")) return "none";
  if (request.mode === "navigate" || request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return "page";
  return "none";
}

/** Pages worth keeping a full copy of, so they also open from a cold start without signal. */
const OFFLINE_PAGES = [/^\/dashboard$/, /^\/workout$/, /^\/workout\/log\/[0-9a-f-]{36}$/, /^\/food$/];
function keepsOfflineCopy(path) {
  return OFFLINE_PAGES.some((re) => re.test(path));
}

async function savePage(url, origin) {
  const u = new URL(url, origin);
  if (u.origin !== origin || !keepsOfflineCopy(u.pathname)) return;
  try {
    const res = await fetch(u.pathname, { credentials: "same-origin", headers: { Accept: "text/html" } });
    if (res.ok && !res.redirected && (res.headers.get("Content-Type") || "").includes("text/html")) {
      const cache = await caches.open(PAGES);
      await cache.put(u.pathname, res);
    }
  } catch {
    // Offline right now: the next visit will try again.
  }
}

/** Build files the page loaded before this worker took control (otherwise they'd never be cached). */
async function saveAssets(urls, origin) {
  const cache = await caches.open(STATIC);
  await Promise.all(
    urls.slice(0, 200).map(async (url) => {
      try {
        const u = new URL(url, origin);
        if (u.origin !== origin || !u.pathname.startsWith("/_next/static/")) return;
        if (await cache.match(u.href)) return;
        const res = await fetch(u.href);
        if (res.ok) await cache.put(u.href, res);
      } catch {
        // Skip it; it'll be cached the next time it's requested through the worker.
      }
    }),
  );
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NETWORK_TIMEOUT_MS)),
    ]);
    // Only keep complete, signed-in pages: no redirects (e.g. to /login) and no errors.
    if (res.ok && !res.redirected && res.type === "basic") cache.put(request, res.clone());
    return res;
  } catch {
    const hit = await cache.match(request, { ignoreVary: true });
    if (hit) return hit;
    if (request.mode === "navigate") {
      const offline = await caches.match("/offline.html");
      if (offline) return offline;
    }
    return Response.error();
  }
}

if (typeof self !== "undefined" && self.addEventListener) {
  self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
  });
  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()),
    );
  });
  self.addEventListener("fetch", (event) => {
    const s = strategyFor(event.request, self.location.origin);
    if (s === "static") event.respondWith(cacheFirst(event.request));
    else if (s === "page") event.respondWith(networkFirst(event.request));
  });
  // Reminders: the server sends { title, body, url, tag }; tapping opens (or focuses) that page.
  self.addEventListener("push", (event) => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch {
      data = {};
    }
    const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/dashboard";
    event.waitUntil(
      self.registration.showNotification(typeof data.title === "string" ? data.title : "FitPlan", {
        body: typeof data.body === "string" ? data.body : "",
        tag: typeof data.tag === "string" ? data.tag : undefined,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url },
      }),
    );
  });
  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = new URL((event.notification.data && event.notification.data.url) || "/dashboard", self.location.origin).href;
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
        const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
        if (open) return open.navigate(url).then((w) => (w || open).focus());
        return self.clients.openWindow(url);
      }),
    );
  });
  self.addEventListener("message", (event) => {
    if (event.data && event.data.type === "save-page" && typeof event.data.url === "string") {
      event.waitUntil(savePage(event.data.url, self.location.origin));
    }
    if (event.data && event.data.type === "save-assets" && Array.isArray(event.data.urls)) {
      event.waitUntil(saveAssets(event.data.urls, self.location.origin));
    }
    if (event.data && event.data.type === "clear") {
      event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
    }
  });
}

self.__fitplanSw = { strategyFor, keepsOfflineCopy, VERSION };
