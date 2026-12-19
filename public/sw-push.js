// ISIPA E-SCHOOL — notifications sur le téléphone (chargé par le service worker de l'application)
self.addEventListener('push', (evenement) => {
  let d = {}
  try { d = evenement.data ? evenement.data.json() : {} } catch { d = { corps: evenement.data ? evenement.data.text() : '' } }
  const titre = d.titre || 'ISIPA E-SCHOOL'
  evenement.waitUntil(self.registration.showNotification(titre, {
    body: d.corps || 'Nouveau message',
    icon: 'icones/icone-192.png',
    tag: d.tag || 'isipa',
    renotify: true,
    vibrate: [120, 60, 120],
    data: { url: d.url || '' },
  }))
})

self.addEventListener('notificationclick', (evenement) => {
  evenement.notification.close()
  const cible = self.registration.scope + (evenement.notification.data?.url || '')
  evenement.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const f of fenetres) {
      if (f.url.startsWith(self.registration.scope)) {
        await f.focus()
        try { await f.navigate(cible) } catch { /* ignoré */ }
        return
      }
    }
    await self.clients.openWindow(cible)
  })())
})
