/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly } from 'workbox-strategies';

declare let self: ServiceWorkerGlobalScope;

clientsClaim();

// Precache all Vite build assets (JS, CSS, HTML, icons)
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation fallback (excluding /api and /ws)
const navigationHandler = createHandlerBoundToURL('/index.html');
registerRoute(
  new NavigationRoute(navigationHandler, {
    denylist: [/^\/api\//, /^\/ws/],
  }),
);

// Never cache authentication or private user prediction endpoints
registerRoute(/\/api\/auth\/.*/i, new NetworkOnly());
registerRoute(/\/api\/matches\/.*\/predictions.*/i, new NetworkOnly());
registerRoute(/\/api\/notifications\/.*/i, new NetworkOnly());

// Match & ball history APIs: NetworkFirst (backed by IndexedDB in app state)
registerRoute(
  /\/api\/matches(\/[^/]+\/balls)?$/i,
  new NetworkFirst({
    cacheName: 'kb-match-api-network-first',
    networkTimeoutSeconds: 4,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 5,
      }),
    ],
  }),
);

// Allow prompt-controlled SW updates without breaking active sessions
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

interface WicketPushPayload {
  title?: string;
  body?: string;
  match_id?: string;
  url?: string;
  seq?: number;
  timestamp?: string;
}

self.addEventListener('push', (event: PushEvent) => {
  let data: WicketPushPayload = {};
  if (event.data) {
    try {
      data = event.data.json() as WicketPushPayload;
    } catch {
      data = { body: event.data.text() };
    }
  }

  const title = data.title || 'WICKET! – Krikbuzz Live';
  const body =
    data.body ||
    'A wicket has fallen! Open Krikbuzz Live to view the updated scoreboard.';
  const targetUrl =
    data.url || (data.match_id ? `/match/${data.match_id}` : '/match/demo');

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.match_id && data.seq ? `wicket-${data.match_id}-${data.seq}` : 'krikbuzz-wicket',
      data: {
        url: targetUrl,
        match_id: data.match_id ?? 'demo',
      },
    }),
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetPath =
    (event.notification.data as { url?: string } | undefined)?.url || '/match/demo';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            void client.focus();
            if ('navigate' in client && typeof client.navigate === 'function') {
              return client.navigate(targetPath);
            }
            return client;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetPath);
        }
        return undefined;
      }),
  );
});
