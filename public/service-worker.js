const CACHE_OFFLINE = "studio-pro-offline-v7";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_OFFLINE)
      .then((cache) => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((chaves) =>
        Promise.all(
          chaves
            .filter((chave) => chave.startsWith("studio-pro-offline-") && chave !== CACHE_OFFLINE)
            .map((chave) => caches.delete(chave))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || event.request.mode !== "navigate") return;

  event.respondWith(
    fetch(event.request).catch(async () => {
      const offline = await caches.match(OFFLINE_URL);
      return offline || Response.error();
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rota = event.notification.data?.rota;
  if (!["/revisoes", "/central-estudos"].includes(rota)) return;
  const url = new URL(rota, self.location.origin).href;
  event.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existente = janelas.find(janela => janela.url === url);
    if (existente) return existente.focus();
    return self.clients.openWindow(url);
  })());
});

self.addEventListener("push", (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (!payload || !["/revisoes","/central-estudos"].includes(payload.rota) ||
      !["Study Pro · Revisões","Study Pro · Lembrete de estudo","Study Pro · 1 hora de estudo"].includes(payload.title) ||
      typeof payload.body !== "string" || typeof payload.tag !== "string") return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body.slice(0,180), tag: payload.tag.slice(0,200),
    icon: "/assets/study-pro-favicon-v8.svg", data: { rota: payload.rota },
  }));
});
