/* Naval Warfare service worker: shows turn-reminder push notifications. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = { title: 'Naval Warfare', body: 'Your turn, Commander.' };
  try {
    if (event.data) message = { ...message, ...event.data.json() };
  } catch (error) {
    // Plain-text payloads fall back to the default message.
  }
  const iconBase = new URL('assets/app-icon/', self.registration.scope).href;
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    tag: message.tag || 'naval-warfare-turn',
    renotify: true,
    icon: `${iconBase}icon-192.png`,
    badge: `${iconBase}favicon-32.png`,
    data: { url: message.url || '' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // The worker lives at <base>/client/, the game page at <base>/.
  const target = new URL(`../${event.notification.data?.url || ''}`, self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const base = new URL('../', self.registration.scope).href;
    // Mud, Steel & Glory shares the account's reminders: open its page, not Naval Warfare's, and vice versa.
    const isMsg = (url) => url.includes('/games/mud-steel-glory/');
    const existing = windows.find((client) => client.url.startsWith(base) && isMsg(client.url) === isMsg(target));
    if (existing) {
      await existing.focus();
      existing.postMessage({ type: 'open-room', url: target });
      return;
    }
    await self.clients.openWindow(target);
  })());
});
