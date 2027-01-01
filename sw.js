const CACHE_NAME = "battle-royale-recovered-v7";
const CACHE_PREFIX = "battle-royale-recovered-";
const CORE_FILES = [
  "./",
  "./index.html",
  "./wave.html",
  "./registerSW.js",
  "./assets/index-ByybxvsF.js",
  "./assets/index-recovered-v5.css",
  "./assets/viewer-enhancements-v3.js",
  "./assets/wave/wave-survival.css",
  "./assets/wave/wave-app-v3.js",
  "./assets/wave/wave-config-v2.js",
  "./assets/wave/wave-storage-v2.js",
  "./assets/wave/wave-engine-v3.js",
  "./assets/vendor/three.module.js",
  "./assets/vendor/three.core.js",
  "./assets/wave/placeholders/idle.png",
  "./assets/wave/placeholders/gun-raised.png",
  "./assets/wave/placeholders/shot-nonfatal-1.png",
  "./assets/wave/placeholders/shot-nonfatal-2.png",
  "./assets/wave/placeholders/shot-fatal-1.png",
  "./assets/wave/placeholders/shot-fatal-2.png",
  "./assets/wave/placeholders/shot-fatal-3.png",
  "./assets/wave/placeholders/dead-upright.png",
  "./assets/wave/placeholders/dead-flat.png",
  "./assets/wave/placeholders/blood-spray-1.png",
  "./assets/wave/placeholders/blood-spray-2.png",
  "./assets/wave/placeholders/blood-spray-3.png",
  "./assets/wave/placeholders/blood-pool.png",
  "./icon.svg",
  "./manifest.webmanifest",
  "./placeholder-map.svg",
  "./portrait-1.svg",
  "./portrait-2.svg",
  "./portrait-3.svg",
  "./portrait-4.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === "navigate") {
    const fallback = url.pathname.endsWith("/wave.html")
      ? "./wave.html"
      : "./index.html";
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            try {
              const copy = response.clone();
              const cache = await caches.open(CACHE_NAME);
              await cache.put(request, copy);
            } catch {
              // A successful network response must not fail when storage is full.
            }
          }
          return response;
        })
        .catch(
          async () => (await caches.match(request)) || caches.match(fallback),
        ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then(async (response) => {
          if (response.ok) {
            try {
              const copy = response.clone();
              const cache = await caches.open(CACHE_NAME);
              await cache.put(request, copy);
            } catch {
              // A successful network response must not fail when storage is full.
            }
          }
          return response;
        }),
    ),
  );
});
