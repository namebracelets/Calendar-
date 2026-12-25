// The offline copy (Adam, 2026-11-06: "I would like to have offline use always available, but online use to be the
// default, so that any fresh data is available whenever possible"; built 2026-12-24 with the home-screen app).
// Network first for the calendar's own files: online, every file comes fresh from the site and is saved; offline (or
// when the network takes more than 6 seconds and a saved copy exists), the last saved copy is used. Other sites
// (weather services, Google) aren't touched, and neither is the admin page.
const CACHE = "fm-offline-v1";
const WAIT_MS = 6000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith("fm-offline-") && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

// A file saved with a new ?v= label replaces the copy saved under the old one, so old versions don't pile up
async function save(cache, request, response) {
  const url = new URL(request.url);
  await cache.put(request, response);
  if (!url.searchParams.has("v")) return;
  for (const old of await cache.keys()) {
    const u = new URL(old.url);
    if (u.pathname === url.pathname && u.search !== url.search) await cache.delete(old);
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const base = new URL(self.registration.scope).pathname; // /Calendar-/
  if (url.origin !== self.location.origin || !url.pathname.startsWith(base) || url.pathname.startsWith(base + "admin")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const home = url.pathname === base || url.pathname === base + "index.html"; // only the calendar's own address gets its page
    const saved = (await cache.match(req)) || (req.mode === "navigate" ? (await cache.match(req, { ignoreSearch: true })) || (home ? await cache.match(base) : null) : null);
    const fresh = fetch(req).then(async (res) => {
      if (res.ok && res.type === "basic") await save(cache, req, res.clone());
      return res;
    });
    if (!saved) return fresh;
    fresh.catch(() => {}); // keeps updating the saved copy in the background when it loses the race
    const usable = fresh.then((res) => (res.ok ? res : saved)); // the site answering with an error: the saved copy
    return Promise.race([usable, new Promise((ok) => setTimeout(() => ok(saved), WAIT_MS))]).catch(() => saved);
  })());
});
