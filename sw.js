/* 由 build.py 生成 —— 每次构建换版本号，手机才会更新缓存 */
const CACHE = 'growth-20261219183635';
const ASSETS = [".", "index.html", "style.css", "app.js", "data.js", "manifest.webmanifest", "robots.txt", "icons/favicon-32.png", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "img/anat1.png", "img/anat2.png", "img/anat3.png", "img/anat4.png", "img/anat5.png", "img/anat6.png", "img/badge1.png", "img/badge2.png", "img/badge3.png", "img/badge4.png", "img/badge5.png", "img/badge6.png", "img/badge7.png", "img/badge8.png", "img/bhero.jpg", "img/gbadge1.png", "img/gbadge2.png", "img/gbadge3.png", "img/gbadge4.png", "img/gbadge5.png", "img/gbadge6.png", "img/gbadge7.png", "img/gbadge8.png", "img/ghero.jpg", "img/glv1.jpg", "img/glv2.jpg", "img/glv3.jpg", "img/glv4.jpg", "img/glv5.jpg", "img/glv6.jpg", "img/glv7.jpg", "img/glv8.jpg", "img/hero.jpg", "img/icon.png", "img/lv1.jpg", "img/lv1b.jpg", "img/lv2.jpg", "img/lv2b.jpg", "img/lv3.jpg", "img/lv3b.jpg", "img/lv4.jpg", "img/lv4b.jpg", "img/lv4c.jpg", "img/lv5.jpg", "img/lv5b.jpg", "img/lv6.jpg", "img/lv6b.jpg", "img/lv7.jpg", "img/lv7b.jpg", "img/lv8.jpg", "img/lv8b.jpg"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(resp => {
      if (resp.ok && new URL(e.request.url).origin === location.origin) {
        const copy = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return resp;
    }).catch(() => caches.match('index.html')))
  );
});
