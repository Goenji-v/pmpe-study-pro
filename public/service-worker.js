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

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let aviso;
  try { aviso = event.data.json(); } catch { return; }
  if (typeof aviso?.tag !== "string" || !aviso.tag.includes(":lembretes:")) return;
  const rotas = ["/", "/revisoes", "/central-estudos", "/questoes", "/configuracoes#config-notificacoes"];
  const rota = rotas.includes(aviso.rota) ? aviso.rota : "/";
  event.waitUntil(self.registration.showNotification(aviso.title || "Study Pro", {
    body: aviso.body, icon: "/assets/study-pro-192-v7.png", tag: aviso.tag, data: { rota }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window" });
    const app = janelas.find((cliente) => new URL(cliente.url).origin === self.location.origin);
    const rota = event.notification.data?.rota;
    if (rota && rota !== "/") {
      const destino = new URL(rota, self.location.origin);
      if (destino.origin !== self.location.origin) return;
      const aberta = janelas.find(cliente => cliente.url === destino.href);
      return aberta ? aberta.focus() : self.clients.openWindow(destino.href);
    }
    if (!app) return self.clients.openWindow("/");
    await app.focus();
    app.postMessage("study-pro:abrir-central");
  })());
});
