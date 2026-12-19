const CACHE_NAME = "metinanaliz-lab-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./turkish-nlp.js",
  "./gemini-service.js",
  "./charts.js",
  "./export-excel.js",
  "./app.js",
  "./manifest.json",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // Never cache Gemini API calls
  if (req.url.includes("generativelanguage.googleapis.com") || req.method !== "GET") {
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).catch(() => caches.match("./index.html")))
  );
});
