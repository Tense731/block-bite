/* BlockBite service worker — push notifications + offline caching. */
const CACHE_VERSION = 'blockbite-v2';
const CACHE_ASSETS = [
  '/',
  '/index.html',
  '/menu.html',
  '/orders.html',
  '/cart.html',
  '/login.html',
  '/css/style.css',
  '/js/app.js',
  '/js/data.js',
  '/js/firebase-config.js',
  '/js/web3.js',
  '/assets/og-blockbite.png',
  '/assets/notification-sound.mp3'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CACHE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const networkFetch = fetch(e.request).then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(e.request, clone));
        }
        return response;
      }).catch(() => null);
      return cached || networkFetch;
    })
  );
});

self.addEventListener('push', (e) => {
  if (!e.data) return;
  let payload;
  try {
    payload = e.data.json();
  } catch {
    payload = { title: 'BlockBite', body: e.data.text() };
  }

  const options = {
    body: payload.body || 'New update',
    icon: '/assets/og-blockbite.png',
    badge: '/assets/og-blockbite.png',
    tag: payload.tag || 'blockbite-general',
    data: {
      url: payload.url || '/orders.html',
      orderId: payload.orderId || null,
      status: payload.status || null,
      timestamp: payload.timestamp || Date.now()
    },
    actions: payload.actions || [
      { action: 'view', title: 'View Order' },
      { action: 'dismiss', title: 'Dismiss' }
    ],
    renotify: true,
    requireInteraction: payload.requireInteraction || false
  };

  if (payload.image) options.image = payload.image;

  e.waitUntil(self.registration.showNotification(payload.title || 'BlockBite', options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const action = e.action;
  const url = e.notification.data?.url || '/orders.html';

  if (action === 'dismiss') return;

  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if (client.url.includes(url) && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});

self.addEventListener('notificationclose', (e) => {
  // Optional: track dismissed notifications in analytics
});
