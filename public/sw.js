const CACHE_NAME = "procrastination-detector-precache-RKRgxBK84fMrvR41ju-3j";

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
    "/_next/static/chunks/0alvq4i5bxmxy.js",
  "/_next/static/chunks/0cz1d0mv5g_q7.js",
  "/_next/static/chunks/0emb3ra0p53v6.js",
  "/_next/static/chunks/0gw9ttu7dpo1s.js",
  "/_next/static/chunks/0i4s44872rszk.js",
  "/_next/static/chunks/0jl3hfhut2gqj.js",
  "/_next/static/chunks/0v21sq8cgfdvh.js",
  "/_next/static/chunks/1b41ev1oz4klz.js",
  "/_next/static/chunks/1rf_ozv8wttd2.js",
  "/_next/static/chunks/1v8rm0ezd5rb6.js",
  "/_next/static/chunks/1xrua5x8_0f0d.js",
  "/_next/static/chunks/2-6b5n-7ool5v.js",
  "/_next/static/chunks/209szwpzg3slv.js",
  "/_next/static/chunks/26sl-ew9gkpvj.js",
  "/_next/static/chunks/2mknaet9heisi.js",
  "/_next/static/chunks/2rjlzj3a3t9nu.js",
  "/_next/static/chunks/2ut-wzehql0u9.js",
  "/_next/static/chunks/33-mflewivvgk.js",
  "/_next/static/chunks/3aizn8-y62t00.css",
  "/_next/static/chunks/3j8e4qwcq6_02.js",
  "/_next/static/chunks/3m7s1fyzfqzu7.js",
  "/_next/static/chunks/3t80gxg9uylti.js",
  "/_next/static/chunks/turbopack-2lihmh2pdnr2x.js",
  "/_next/static/media/07c7676b89ed2778-s.p.2bn3s6zvc0dyp.woff2",
  "/_next/static/media/258bd0ab5fdd762a-s.2f7nqdagzwx2-.woff2",
  "/_next/static/media/27bca6ae9f464cd9-s.p.3oprs0vbfre0x.woff2",
  "/_next/static/media/2fb76073e23fd9e4-s.3lvt2whj97whp.woff2",
  "/_next/static/media/44e0cb21b0d052b7-s.0bp8oijd_gu96.woff2",
  "/_next/static/media/45462fd7b7c12654-s.0k62hbripvv8p.woff2",
  "/_next/static/media/46a9e2f250689b4a-s.0-dom-5bn10r2.woff2",
  "/_next/static/media/53897e768d329f66-s.p.3t6q91iet4nsy.woff2",
  "/_next/static/media/6131cbbf5549afa2-s.2uwcyprjm3xu3.woff2",
  "/_next/static/media/76b70a1dbe058eb5-s.1y4-pdgsjb-pw.woff2",
  "/_next/static/media/954d21e04331b2ae-s.0vfdmo25voy_0.woff2",
  "/_next/static/media/99a2019bdfa8519b-s.176arc174-8zp.woff2",
  "/_next/static/media/apple-icon.2rdkfr93byvxg.png",
  "/_next/static/media/ba63f6a0e436df8e-s.3-6t-g6q0vh0a.woff2",
  "/_next/static/media/f9cd5a77d065db98-s.1fby2rem9ngyr.woff2",
  "/_next/static/media/favicon.09229frf53dle.ico",
  "/_next/static/media/icon.2_k_10r7vy2jn.png",
  "/_next/static/RKRgxBK84fMrvR41ju-3j/_buildManifest.js",
  "/_next/static/RKRgxBK84fMrvR41ju-3j/_clientMiddlewareManifest.js",
  "/_next/static/RKRgxBK84fMrvR41ju-3j/_ssgManifest.js",
  "/battle.jpg",
  "/ego.jpg",
  "/enemy.jpg",
  "/favicon-16x16.png",
  "/favicon-32x32.png",
  "/fear.jpg",
  "/file.svg",
  "/flow.jpg",
  "/globe.svg",
  "/next.svg",
  "/potential.jpg",
  "/reflection-new.jpg",
  "/reflection.jpg",
  "/sanctuary.jpg",
  "/sisyphus.jpg",
  "/sword-horizontal.png",
  "/sword.jpg",
  "/the-enemy-demon.jpg",
  "/the-enemy-suit.jpg",
  "/vercel.svg",
  "/window.svg",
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
