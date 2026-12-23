/* Sininho do app do celular (22/12, migration 426). Só recebe a notificação e abre
 * o Financeiro. De propósito SEM cache e SEM "fetch": nunca segura versão velha. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { /* sem corpo */ }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Fábrica', {
    body: d.texto || '', tag: d.tag || 'aviso', icon: '../assets/icon-192.png', vibrate: [200, 100, 200], data: { tela: d.tipo === 'lote' ? 'programacao' : d.tipo === 'lead' ? 'leads' : 'financeiro' },
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  const tela = (e.notification.data && e.notification.data.tela) || 'financeiro';   // lote novo abre a Programação (434)
  const url = new URL('celular.html#' + tela, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
    const c = l.find(function (x) { return x.url.indexOf('/erp/celular.html') >= 0; });
    if (c) { c.postMessage(tela); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
