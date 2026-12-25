// Service worker de Finalegre: la app abre y funciona sin internet.
// Los datos del usuario NO pasan por aquí (están en el almacenamiento del dispositivo).
// Al publicar una versión nueva, sube el número de VERSION para que los teléfonos la descarguen.
const VERSION = "finalegre-v4";
const ARCHIVOS = [
  "./", "index.html", "app.css", "app.js", "cuenta.js", "calculo.js", "config.js", "guia.json",
  "privacidad.html", "terminos.html", "manifest.webmanifest",
  "fuentes/fraunces.woff2", "fuentes/inter.woff2",
  "iconos/icono-192.png", "iconos/icono-512.png", "iconos/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Nunca guardar en caché la IA ni otros dominios
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/api/")) return;
  // Red primero (para recibir actualizaciones) y, sin conexión, la copia guardada
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

// Recordatorio diario: el servidor lo envía a la hora que eligió la persona
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sin contenido */ }
  e.waitUntil(self.registration.showNotification(d.titulo || "Finalegre", {
    body: d.texto || "Anota tus gastos de hoy.", icon: "iconos/icono-192.png", tag: "recordatorio", lang: "es",
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((v) => (v[0] ? v[0].focus() : self.clients.openWindow("./"))));
});
