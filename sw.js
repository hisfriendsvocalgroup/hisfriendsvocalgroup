/* His Friends app: keeps a copy of the site for when there is no internet.
   The newest version always comes from the internet first, so uploads show up normally. */
const CACHE = "hisfriends-v1";
const CORE = [
  "index.html", "news.html", "music.html", "gallery.html", "support.html", "contact.html",
  "assets/css/style.css", "assets/js/i18n.js", "assets/js/data.js", "assets/js/main.js", "assets/js/app.js",
  "assets/vendor/scrollcraft.css", "assets/vendor/scrollcraft.js"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("hisfriends-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (req.headers.has("range") || url.pathname.endsWith(".mp3") || url.pathname.includes("/push/")) return;
  const key = url.origin + url.pathname; // one saved copy per file, whatever its ?v= stamp
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.status === 200 && !res.redirected) e.waitUntil(cache.put(key, res.clone()));
      return res;
    } catch (err) {
      const saved = await cache.match(key) || (req.mode === "navigate" && await cache.match(new URL("index.html", self.registration.scope).href));
      if (saved) return saved;
      throw err;
    }
  })());
});
