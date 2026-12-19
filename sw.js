// زروق — عامل خدمة: يخزن التطبيق ومحتواه للعمل دون إنترنت
const CACHE = "zarruq-v3";
const SHELL = ["./", "index.html", "styles.css", "app.js",
               "manifest.webmanifest", "assets/icon.svg", "content/index.json",
               "assets/fonts/scheherazade-new-400-arabic.woff2",
               "assets/fonts/scheherazade-new-400-latin.woff2",
               "assets/fonts/scheherazade-new-600-arabic.woff2",
               "assets/fonts/scheherazade-new-600-latin.woff2",
               "assets/fonts/scheherazade-new-700-arabic.woff2",
               "assets/fonts/scheherazade-new-700-latin.woff2",
               "assets/fonts/ibm-plex-sans-arabic-400-arabic.woff2",
               "assets/fonts/ibm-plex-sans-arabic-400-latin.woff2",
               "assets/fonts/ibm-plex-sans-arabic-600-arabic.woff2",
               "assets/fonts/ibm-plex-sans-arabic-600-latin.woff2",
               "assets/fonts/ibm-plex-sans-arabic-700-arabic.woff2",
               "assets/fonts/ibm-plex-sans-arabic-700-latin.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    try {
      const idx = await (await fetch("content/index.json")).json();
      const files = [
        ...(idx.awrad || []).map(a => a.file),
        ...(idx.adhkar || []).map(d => d.file),
        ...(idx.sheikh && idx.sheikh.file ? [idx.sheikh.file] : []),
      ].filter(Boolean);
      await Promise.all(files.map(f => cache.add(f).catch(() => {})));
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(async (res) => {
      if (res.ok) {
        const cache = await caches.open(CACHE);
        cache.put(e.request, res.clone());
      }
      return res;
    }).catch(() => null);
    return hit || (await net) || new Response("غير متاح دون إنترنت", { status: 503 });
  })());
});
