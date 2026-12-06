/* ゴルフスコア分析：オフライン起動用 Service Worker
   - アプリ本体と外部ライブラリ（Firebase / Tesseract など）を端末に保存し、電波がなくても開けるようにする
   - 保存済みを先に出して、裏で最新版に更新する（次回起動から反映）
   - Firebase のデータ通信（Firestore / ログイン）は触らない */
const CACHE = "golf-score-v1";
const CACHEABLE_HOSTS = [
  "www.gstatic.com", "cdn.jsdelivr.net", "unpkg.com",
  "fonts.googleapis.com", "fonts.gstatic.com", "tessdata.projectnaptha.com"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      c.addAll(["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]).catch(() => {})
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CACHEABLE_HOSTS.includes(url.hostname)) return;   // Firestore・認証などは素通し

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    const refresh = fetch(req).then((res) => {
      if (res && (res.status === 200 || res.type === "opaque")) cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(refresh); return cached; }       // 保存済みを先に返す
    const res = await refresh;
    if (res) return res;
    if (req.mode === "navigate") { const any = await cache.match("./"); if (any) return any; }
    return new Response("オフラインです", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  })());
});
