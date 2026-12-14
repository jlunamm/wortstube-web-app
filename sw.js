// Service worker: makes the app work offline.
// Bump CACHE_VERSION after every change, so the iPhone loads the new files.
const CACHE_VERSION = 'wortstube-v1.1.1';
const FONT_CACHE = 'wortstube-fonts';
const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/api.js',
  './js/store.js',
  './js/util.js',
  './js/ui.js',
  './js/quiz.js',
  './js/article-rules.js',
  './js/actions.js',
  './js/base-vocab.js',
  './js/views/common.js',
  './js/views/home.js',
  './js/views/words.js',
  './js/views/word.js',
  './js/views/practice.js',
  './js/views/lookup.js',
  './js/views/edit.js',
  './js/views/settings.js',
  './data/base-vocabulary.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(c => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION && k !== FONT_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // never cache Google Apps Script (your data)
  if (url.hostname.endsWith('google.com') || url.hostname.endsWith('googleusercontent.com')) return;

  // fonts: load once, then serve from the cache
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async cache => {
        const hit = await cache.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
          return res;
        } catch {
          return new Response('', { status: 504 });
        }
      })
    );
    return;
  }

  // own files: cache first, refresh in the background
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async cache => {
        const hit = await cache.match(req, { ignoreSearch: true });
        const network = fetch(req).then(res => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => null);
        if (hit) { event.waitUntil(network); return hit; }
        const res = await network;
        return res || (req.mode === 'navigate' ? cache.match('./index.html') : new Response('', { status: 504 }));
      })
    );
  }
});
