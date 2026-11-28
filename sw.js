// Shōkan : met l'app et les images en cache pour un usage hors ligne
const APP = 'shokan-app-v3', IMG = 'shokan-img-v2', FONT = 'shokan-font-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => ![APP, IMG, FONT].includes(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  // Fichiers de l'app : réseau d'abord (mises à jour), cache si hors ligne
  if (u.origin === location.origin) {
    e.respondWith(
      fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
        if (res.ok) { const cp = res.clone(); caches.open(APP).then(c => c.put(r, cp)); }
        return res;
      }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./index.html')))
    );
    return;
  }

  // Polices Google : cache d'abord
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open(FONT).then(async c => {
      const m = await c.match(r);
      const net = fetch(r).then(res => { c.put(r, res.clone()); return res; }).catch(() => m);
      return m || net;
    }));
    return;
  }

  // Images des persos (AniList et MyAnimeList) : cache d'abord
  if ((/(^|\.)anilist\.co$/.test(u.hostname) && u.pathname.includes('/file/')) || /(^|\.)myanimelist\.net$/.test(u.hostname)) {
    e.respondWith(imgFetch(r));
  }
});

async function imgFetch(r) {
  const c = await caches.open(IMG);
  const m = await c.match(r.url);
  if (m) return m;
  try {
    const res = await fetch(r.url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (res.ok) { c.put(r.url, res.clone()); trim(c); return res; }
  } catch (e) { /* CORS refusé ou hors ligne */ }
  try {
    const res = await fetch(r);
    if (res.type === 'opaque') { c.put(r.url, res.clone()); trim(c); }
    return res;
  } catch (e) { return new Response('', { status: 504 }); }
}

let n = 0;
async function trim(c) {
  if (++n % 25) return;
  const ks = await c.keys();
  if (ks.length > 1500) for (const k of ks.slice(0, ks.length - 1500)) await c.delete(k);
}
