const CACHE_NAME = "quan-ly-ban-hang-v14";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./customers.js",
  "./manifest.webmanifest",
  "./assets/app-icon.svg",
  "./assets/sales-hero.jpg"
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
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

// Mạng trước, cache dự phòng. Chỉ lưu file cùng nguồn và tải thành công,
// và bỏ qua chuỗi ?v=... khi khớp cache để app.js?v=6 vẫn mở được lúc offline.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then((cached) =>
          cached || (request.mode === "navigate" ? caches.match("./index.html") : undefined)
        )
      )
  );
});
