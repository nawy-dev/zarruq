// زروق — عامل خدمة: يخزن التطبيق ومحتواه للعمل دون إنترنت
const CACHE = "zarruq-v22";
const BOOKS_CACHE = "zarruq-books-pdf"; // كتب حمّلها القارئ بنفسه؛ لا تُحذف بتحديث التطبيق
const SHELL = ["./", "index.html", "fonts.css", "styles.css", "prayer.js", "app.js",
               "manifest.webmanifest", "assets/icon.svg", "content/index.json"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    try {
      const idx = await (await fetch("content/index.json")).json();
      const files = [
        ...(idx.awrad || []).flatMap(a => [a.file, ...(a.forms || []).map(f => f.file)]),
        ...(idx.books || []).flatMap(b => (b.reading ? b.reading.chapters.map(c => c.file) : [])),
        ...(idx.sheikh && idx.sheikh.file ? [idx.sheikh.file] : []), "content/sanad.md",
      ].filter(Boolean);
      await Promise.all(files.map(f => cache.add(f).catch(() => {})));
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== BOOKS_CACHE).map(k => caches.delete(k))))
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
