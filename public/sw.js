/**
 * The shell and the hashed bundles live in separate caches, and the cache name carries the build so an update
 * replaces it whole. Before this the worker used one fixed name, precached nothing, and never deleted anything:
 * after an update the first offline open could serve an old index.html that asked for a bundle no longer in the
 * cache — the app would not start with no network, which is exactly when he opens it to take measurements.
 */
const V = 'kcad-v2';
const SHELL = `${V}-shell`;
const ASSETS = `${V}-assets`;
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // A page load goes to the network first so a new build is picked up the moment it is published, and falls
  // back to the shell that was cached with it, never to a shell whose bundles are gone.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copy = r.clone();
          caches.open(SHELL).then((c) => c.put('./index.html', copy));
          return r;
        })
        .catch(() => caches.match('./index.html').then((m) => m || caches.match('./'))),
    );
    return;
  }
  // Everything else is a hashed file: immutable, so the cache answers first and the network only fills it.
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      const copy = r.clone();
      caches.open(ASSETS).then((c) => c.put(req, copy));
      return r;
    })),
  );
});
