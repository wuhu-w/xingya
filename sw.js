/* 星芽 Service Worker：预缓存应用外壳、全部模块、图标、宠物与背景素材；不缓存任何音频 */
const CACHE_VERSION = 'xingya-v1.0.0-10';
const PRECACHE = [
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/app.css',
  'js/app.js',
  'js/data/db.js',
  'js/data/files.js',
  'js/data/repo.js',
  'js/domain/backup.js',
  'js/domain/constants.js',
  'js/domain/economy.js',
  'js/domain/pet.js',
  'js/domain/schedule.js',
  'js/domain/validation.js',
  'js/services/clock.js',
  'js/services/sound.js',
  'js/services/speech.js',
  'js/services/sw-register.js',
  'js/ui/dom.js',
  'js/ui/render.js',
  'js/ui/state.js',
  'assets/icons/icon-1024.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-512-maskable.png',
  'assets/icons/icon-256.png',
  'assets/icons/icon-192.png',
  'assets/icons/apple-touch-icon-180.png',
  'assets/icons/apple-touch-icon-167.png',
  'assets/icons/apple-touch-icon-152.png',
  'assets/icons/favicon-32.png',
  'assets/pets/cut/pet-aqua-1.png',
  'assets/pets/cut/pet-aqua-2.png',
  'assets/pets/cut/pet-aqua-3.png',
  'assets/pets/cut/pet-aqua-4.png',
  'assets/pets/cut/pet-bolt-1.png',
  'assets/pets/cut/pet-bolt-2.png',
  'assets/pets/cut/pet-bolt-3.png',
  'assets/pets/cut/pet-bolt-4.png',
  'assets/pets/cut/pet-chick-1.png',
  'assets/pets/cut/pet-chick-2.png',
  'assets/pets/cut/pet-chick-3.png',
  'assets/pets/cut/pet-chick-4.png',
  'assets/pets/cut/pet-fire-1.png',
  'assets/pets/cut/pet-fire-2.png',
  'assets/pets/cut/pet-fire-3.png',
  'assets/pets/cut/pet-fire-4.png',
  'assets/pets/cut/pet-leaf-1.png',
  'assets/pets/cut/pet-leaf-2.png',
  'assets/pets/cut/pet-leaf-3.png',
  'assets/pets/cut/pet-leaf-4.png',
  'assets/pets/cut/pet-monkey-1.png',
  'assets/pets/cut/pet-monkey-2.png',
  'assets/pets/cut/pet-monkey-3.png',
  'assets/pets/cut/pet-monkey-4.png',
  'assets/pets/cut/pet-snake-1.png',
  'assets/pets/cut/pet-snake-2.png',
  'assets/pets/cut/pet-snake-3.png',
  'assets/pets/cut/pet-snake-4.png',
  'assets/pets/cut/pet-star-1.png',
  'assets/pets/cut/pet-star-2.png',
  'assets/pets/cut/pet-star-3.png',
  'assets/pets/cut/pet-star-4.png',
  'assets/pets/cut/pet-tiger-1.png',
  'assets/pets/cut/pet-tiger-2.png',
  'assets/pets/cut/pet-tiger-3.png',
  'assets/pets/cut/pet-tiger-4.png',
  'assets/pets/pet-aqua-1.jpg',
  'assets/pets/pet-aqua-2.jpg',
  'assets/pets/pet-aqua-3.jpg',
  'assets/pets/pet-aqua-4.jpg',
  'assets/pets/pet-bolt-1.jpg',
  'assets/pets/pet-bolt-2.jpg',
  'assets/pets/pet-bolt-3.jpg',
  'assets/pets/pet-bolt-4.jpg',
  'assets/pets/pet-chick-1.jpg',
  'assets/pets/pet-chick-2.jpg',
  'assets/pets/pet-chick-3.jpg',
  'assets/pets/pet-chick-4.jpg',
  'assets/pets/pet-fire-1.jpg',
  'assets/pets/pet-fire-2.jpg',
  'assets/pets/pet-fire-3.jpg',
  'assets/pets/pet-fire-4.jpg',
  'assets/pets/pet-leaf-1.jpg',
  'assets/pets/pet-leaf-2.jpg',
  'assets/pets/pet-leaf-3.jpg',
  'assets/pets/pet-leaf-4.jpg',
  'assets/pets/pet-monkey-1.jpg',
  'assets/pets/pet-monkey-2.jpg',
  'assets/pets/pet-monkey-3.jpg',
  'assets/pets/pet-monkey-4.jpg',
  'assets/pets/pet-snake-1.jpg',
  'assets/pets/pet-snake-2.jpg',
  'assets/pets/pet-snake-3.jpg',
  'assets/pets/pet-snake-4.jpg',
  'assets/pets/pet-star-1.jpg',
  'assets/pets/pet-star-2.jpg',
  'assets/pets/pet-star-3.jpg',
  'assets/pets/pet-star-4.jpg',
  'assets/pets/pet-tiger-1.jpg',
  'assets/pets/pet-tiger-2.jpg',
  'assets/pets/pet-tiger-3.jpg',
  'assets/pets/pet-tiger-4.jpg',
  'assets/bgs/bg-candy.jpg',
  'assets/bgs/bg-forest.jpg',
  'assets/bgs/bg-garden.jpg',
  'assets/bgs/bg-gold.jpg',
  'assets/bgs/bg-meadow.jpg',
  'assets/bgs/bg-night.jpg',
  'assets/bgs/bg-ocean.jpg',
  'assets/bgs/bg-party.jpg',
  'assets/bgs/bg-rainbow.jpg',
  'assets/bgs/bg-sunrise.jpg',
  'assets/icons/items/sunrise.png',
  'assets/icons/items/brush.png',
  'assets/icons/items/breakfast.png',
  'assets/icons/items/book.png',
  'assets/icons/items/pencil.png',
  'assets/icons/items/run.png',
  'assets/icons/items/bag.png',
  'assets/icons/items/broom.png',
  'assets/icons/items/heart.png',
  'assets/icons/items/flower.png',
  'assets/icons/items/music.png',
  'assets/icons/items/bike.png',
  'assets/icons/items/tv.png',
  'assets/icons/items/story.png',
  'assets/icons/items/cookie.png',
  'assets/icons/items/crayon.png',
  'assets/icons/items/gift.png',
  'assets/icons/items/sparkle.png',
  'assets/icons/items/star.png',
  'assets/icons/items/home.png',
  'assets/icons/items/user.png',
  'assets/icons/items/clock.png',
  'assets/icons/items/trophy.png',
  'assets/icons/items/shield.png',
  'assets/icons/items/water.png',
  'assets/icons/items/bath.png',
  'assets/icons/items/moon.png',
  'assets/icons/items/paint.png',
  'assets/icons/items/toys.png',
  'assets/icons/items/abacus.png',
  'assets/icons/items/abc.png',
  'assets/icons/items/scissors.png',
  'assets/icons/items/wave.png',
  'assets/icons/items/dog.png',
  'assets/icons/items/icecream.png',
  'assets/icons/items/tent.png',
  'assets/icons/items/movie.png',
  'assets/icons/items/family.png'
];

/* 离线就绪判定：应用外壳（页面 + 脚本 + 样式）必须全部缓存，图片等大资源逐项重试补齐 */
const CORE = [
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/app.css',
  'js/app.js',
  'js/data/db.js',
  'js/data/files.js',
  'js/data/repo.js',
  'js/domain/backup.js',
  'js/domain/constants.js',
  'js/domain/economy.js',
  'js/domain/pet.js',
  'js/domain/schedule.js',
  'js/domain/validation.js',
  'js/services/clock.js',
  'js/services/sound.js',
  'js/services/speech.js',
  'js/services/sw-register.js',
  'js/ui/dom.js',
  'js/ui/render.js',
  'js/ui/state.js'
];

function fetchWithTimeout(url, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout: ' + url)), ms);
    fetch(new Request(url, { cache: 'reload' })).then((resp) => {
      clearTimeout(timer);
      if (!resp || !resp.ok) reject(new Error('precache failed: ' + url));
      else resolve(resp);
    }, (err) => { clearTimeout(timer); reject(err); });
  });
}

/* 有限并发预缓存：单个文件失败不拖垮整次安装；strict=true 时核心项失败会让安装失败。
   并发上限避免慢网络下同时打开太多连接导致超时。 */
async function precacheAll(cache, list, strict, concurrency) {
  const queue = list.slice();
  const failed = [];
  async function one(url) {
    if (await cache.match(url)) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const resp = await fetchWithTimeout(url, 20000);
        await cache.put(url, resp);
        return;
      } catch (err) {
        if (attempt === 1) {
          failed.push(url);
          if (strict) throw new Error('precache failed: ' + url);
        } else {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    }
  }
  async function worker() {
    while (queue.length) {
      const url = queue.shift();
      await one(url);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, list.length || 1) }, worker));
  return failed;
}

self.addEventListener('install', (event) => {
  // 只阻塞安装核心外壳；大资源不在这里抢带宽，由 activate 后页面触发补齐
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const core = CORE.filter((u) => PRECACHE.includes(u));
    await precacheAll(cache, core, true, 2);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('xingya-') && k !== CACHE_VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (!event.data) return;
  if (event.data.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (event.data.type === 'FILL_CACHE') {
    // 页面请求后台补齐全部预缓存资源；waitUntil 让 SW 在补齐期间保持存活
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_VERSION);
      await precacheAll(cache, PRECACHE, false, 3);
    })().catch(() => {}));
    return;
  }
  if (event.data.type === 'OFFLINE_STATUS') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_VERSION);
      let have = 0;
      const total = PRECACHE.length;
      for (const url of PRECACHE) { if (await cache.match(url)) have++; }
      const coreOk = (await Promise.all(CORE.filter((u) => PRECACHE.includes(u)).map((u) => cache.match(u)))).every(Boolean);
      const port = event.ports && event.ports[0];
      if (port) port.postMessage({ type: 'OFFLINE_STATUS', ready: coreOk, cached: have, total, version: CACHE_VERSION });
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('index.html');
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
