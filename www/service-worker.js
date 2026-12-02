// FlowList service worker: push reminders, tap-to-open, and basic offline use.
// Not used inside the Android app (its WebView unregisters it; the APK has its own offline page).

// Bump this when the list below changes, so old caches are cleared.
const CACHE = "flowlist-v1";

// The app's own files. Anything else of ours that loads is cached too, as it is used.
const APP_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/tailwind.css",
  "./css/styles.css",
  "./icons/icon-192.png",
  "./icons/badge-96.png",
  "./js/config.js",
  "./js/utils.js",
  "./js/state.js",
  "./js/data/seed.js",
  "./js/data/recurrence.js",
  "./js/data/auth-temp.js",
  "./js/data/outbox.js",
  "./js/data/sync.js",
  "./js/reminders/native.js",
  "./js/reminders/web.js",
  "./js/reminders/push.js",
  "./js/ui/core.js",
  "./js/ui/views/board.js",
  "./js/ui/views/focus.js",
  "./js/ui/views/week.js",
  "./js/ui/views/month.js",
  "./js/ui/views/gantt.js",
  "./js/ui/views/list.js",
  "./js/ui/task-modal.js",
  "./js/ui/alerts-modal.js",
  "./js/ui/apk-updater.js",
  "./js/ui/events.js",
  "./js/main.js"
];

// Pinned, integrity-checked libraries from index.html. Versioned URLs never change,
// so these are served from the cache first. Keep in sync with index.html.
const PINNED_LIBS = [
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js",
  "https://cdn.jsdelivr.net/npm/dompurify@3.5.0/dist/purify.min.js"
];

const ICON = "./icons/icon-192.png";
const BADGE = "./icons/badge-96.png";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One by one, so a single missing file can't stop the worker (and push) from installing.
    await Promise.all([
      ...APP_FILES.map(url => cache.add(url).catch(() => {})),
      ...PINNED_LIBS.map(url => cache.add(new Request(url, { mode: "cors" })).catch(() => {}))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("flowlist-") && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (PINNED_LIBS.includes(url.href)) {
    event.respondWith(cacheFirst(req));
    return;
  }
  // Only our own files. Supabase, GitHub and everything else go straight to the network.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/.netlify/")) return;
  event.respondWith(networkFirst(req));
});

// Always try the network so a new deploy shows up at once; the cache is only the offline fallback.
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === "basic") cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const isPage = req.mode === "navigate";
    const cached = await cache.match(req, { ignoreSearch: isPage });
    if (cached) return cached;
    if (isPage) {
      const shell = await cache.match("./index.html") || await cache.match("./");
      if (shell) return shell;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

self.addEventListener("push", event => {
  let payload = { title: "Task Reminder", body: "You have an upcoming task.", taskId: "" };
  try { if (event.data) payload = Object.assign(payload, event.data.json()); } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: ICON,
      badge: BADGE,
      vibrate: [200, 100, 200],
      tag: payload.taskId || "flowlist-reminder",
      renotify: true,
      data: { taskId: payload.taskId || "" }
    })
  );
});

// Tapping a reminder opens its task: in an open FlowList tab if there is one, otherwise in a new one.
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const taskId = String((event.notification.data && event.notification.data.taskId) || "");
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const client = windows.find(c => c.url.startsWith(self.registration.scope)) || windows[0];
    if (client) {
      await client.focus();
      if (taskId) client.postMessage({ type: "flowlist-open-task", taskId });
      return;
    }
    const target = new URL(taskId ? "./?task=" + encodeURIComponent(taskId) : "./", self.registration.scope);
    await self.clients.openWindow(target.href);
  })());
});
