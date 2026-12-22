/* FitPlan service worker: keeps the app's pages and files on the phone so it opens without signal.
 * Rules (see strategyFor): hashed build files and icons come from the cache first; pages and page data
 * come from the network first (4 s), falling back to the last copy; API, auth, sign-in pages, server
 * actions and other sites are never cached. Logging out clears everything (message "clear").
 * Pushes: reminders always show; the rest-over alert ("onlyWhenAway") is skipped while the app is open and focused,
 * because the app beeps itself then (see pushNotification / appInFront). */
const VERSION = "v4";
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

/** Title and options for a push payload (anything unexpected falls back to safe defaults). */
function pushNotification(data) {
  const d = data && typeof data === "object" ? data : {};
  const url = typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//") ? d.url : "/dashboard";
  const tag = typeof d.tag === "string" && d.tag ? d.tag : undefined;
  return {
    title: typeof d.title === "string" ? d.title : "FitPlan",
    onlyWhenAway: d.onlyWhenAway === true,
    options: {
      body: typeof d.body === "string" ? d.body : "",
      tag,
      // A new rest alert replaces the old one and still buzzes (renotify needs a tag, or browsers throw).
      renotify: Boolean(tag) && d.renotify === true,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      // The rest alert brings back the open app as it is (the live workout), instead of moving it to `url`.
      data: { url, focusOnly: d.onlyWhenAway === true },
    },
  };
}

/**
 * What tapping a notification does: reminders move an open app window to their page; the rest alert only focuses it
 * (so the live workout stays put). With no window open, either opens its page.
 * @returns {{ action: "focus" | "navigate", index: number, url: string } | { action: "open", url: string }}
 */
function clickTarget(data, windows, origin) {
  const d = data && typeof data === "object" ? data : {};
  const url = new URL(typeof d.url === "string" && d.url.startsWith("/") && !d.url.startsWith("//") ? d.url : "/dashboard", origin).href;
  const index = (windows || []).findIndex((w) => {
    try {
      return new URL(w.url).origin === origin;
    } catch {
      return false;
    }
  });
  if (index < 0) return { action: "open", url };
  return { action: d.focusOnly === true ? "focus" : "navigate", index, url };
}

/** True when one of the app's windows is on screen and focused (so the app's own beep already covered it). */
function appInFront(windows) {
  return (windows || []).some((w) => w && w.focused === true && w.visibilityState === "visible");
}

/** Safari (every iPhone browser, and Safari on Mac) stops pushes to a site whose pushes don't show a notification. */
function mustShowEveryPush(userAgent) {
  const ua = typeof userAgent === "string" ? userAgent : "";
  return /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua);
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
  // Reminders and the rest-over alert: the server sends { title, body, url, tag, renotify?, onlyWhenAway? }; tapping
  // opens (or focuses) that page.
  self.addEventListener("push", (event) => {
    let data = {};
    try {
      data = event.data ? event.data.json() : {};
    } catch {
      data = {};
    }
    const n = pushNotification(data);
    event.waitUntil(
      (async () => {
        const wins = n.onlyWhenAway ? await self.clients.matchAll({ type: "window", includeUncontrolled: true }) : [];
        if (!appInFront(wins)) return self.registration.showNotification(n.title, n.options);
        // The app is open and focused, and has already beeped. Chrome allows a push with no notification then;
        // Safari doesn't (it would stop delivering pushes), so there show a silent one and close it at once.
        if (!mustShowEveryPush(self.navigator && self.navigator.userAgent)) return;
        await self.registration.showNotification(n.title, { ...n.options, silent: true, renotify: false });
        const shown = await self.registration.getNotifications(n.options.tag ? { tag: n.options.tag } : undefined);
        shown.forEach((x) => x.close());
      })(),
    );
  });
  self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil(
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
        const t = clickTarget(event.notification.data, wins, self.location.origin);
        if (t.action === "open") return self.clients.openWindow(t.url);
        const open = wins[t.index];
        if (t.action === "focus") return open.focus();
        return open.navigate(t.url).then((w) => (w || open).focus());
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

self.__fitplanSw = { strategyFor, keepsOfflineCopy, pushNotification, appInFront, mustShowEveryPush, clickTarget, VERSION };
