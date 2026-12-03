const CACHE_NAME = "procrastination-detector-precache-__BUILD_ID__";

const PRECACHE_ASSETS = [
  "/offline",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icon.png",
  "/apple-touch-icon.png",
  "/android-chrome-192x192.png",
  "/android-chrome-512x512.png",
  "/maskable-icon-192.png",
  "/maskable-icon-512.png",
  /* GENERATED_PRECACHE_ASSETS */
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        console.log("Service Worker: Pre-caching core assets");
        return cache.addAll(PRECACHE_ASSETS.map(asset => new Request(asset, { credentials: "omit", cache: "reload" })));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cache) => {
            if (cache.startsWith("procrastination-detector-") && cache !== CACHE_NAME) {
              console.log("Service Worker: Clearing old cache:", cache);
              return caches.delete(cache);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.pathname.startsWith("/__clerk") ||
      request.headers.has("RSC") || request.headers.has("Authorization")) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () =>
      (await (await caches.open(CACHE_NAME)).match("/offline")) ?? Response.error()
    ));
    return;
  }

  // Serve only public build assets explicitly included at install time.
  if (PRECACHE_ASSETS.includes(url.pathname) && !url.search && url.pathname !== "/offline") {
    event.respondWith(caches.open(CACHE_NAME).then(async cache =>
      (await cache.match(request)) ?? fetch(request)
    ));
  }
});
