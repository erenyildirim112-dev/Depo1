// Nota Defteri taşındı. Eski adresteki hizmet çalışanı kendini kaldırır ve sayfaları yeni adrese yönlendirir.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  // yalnızca eski adrese ait önbellekler (aynı alan adındaki yeni Nota Defteri'ninkilere dokunulmaz)
  for (const k of await caches.keys()) if (k.includes(self.registration.scope)) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate('https://erenyildirim112-dev.github.io/nota-defteri/');
})()));
