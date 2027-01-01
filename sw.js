// Service worker: la app funciona sin conexión y nunca mezcla ficheros de dos versiones.
//  · install: descarga TODOS los ficheros de FICHEROS en una caché nueva con el nombre de la versión.
//  · fetch: sirve siempre de la caché activa (cache-first) y no escribe nada en ella; lo que no esté
//    cacheado va a la red y, si falla, responde con un error limpio (que no se cachea). Si la caché no se
//    deja leer, lo reintenta; si sigue igual, esa apertura va entera a la red.
//  · activate: borra las cachés de otras versiones.
//  · assets/mov/: las animaciones pesan demasiado para bajarlas todas con cada versión. Van en una caché propia, que se conserva,
//    y se guardan al verlas o poco después de abrir (src/ui/movimiento.js). Si cambia una ya publicada, hay que subir el número de MOV.
// V vale "dev" en el repo: CI la sustituye por el commit y una huella de FICHEROS y de su contenido
// (tools/estampar-version.mjs). Todo fichero que cargue la app va en FICHEROS (lo comprueba
// tests/core/sw.test.mjs).
const V = "dev";
const MOV = "mov-1";
const FICHEROS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "src/app.js",
  "src/core/estadistica.js",
  "src/core/tarjeta.js",
  "src/core/puente.js",
  "src/core/pasos.js",
  "src/ui/analisis.css",
  "src/ui/tarjeta.js",
  "src/store.js",
  "src/core/analisis.js",
  "src/core/calidad.js",
  "src/core/constantes.js",
  "src/core/contexto.js",
  "src/core/estancamiento.js",
  "src/core/fatiga.js",
  "src/core/fechas.js",
  "src/core/formato.js",
  "src/core/nombres.js",
  "src/core/peso.js",
  
  "src/core/rpe.js",
  "src/core/discos.js",
  "src/core/gimnasios.js",
  "src/core/musculos.js",
  "src/core/movimientos.js",
  "src/core/catalogo-base-datos.js", "src/core/borrado.js",
  
  "src/core/rutinas.js",
  "src/core/volumen.js",
  "src/core/prescripcion.js",
  
  
  "src/core/csv.js",
  "src/ui/instalar.js",
  "src/core/progresion.js",
  "src/core/objetivo.js",
  "src/core/tendencias.js",
  "src/core/rehidratar.js",
  "src/core/semanal.js",
  "src/core/sesiones.js",
  "src/data/db.js",
  "src/data/espejo.js",
  "src/data/esquema.js",
  "src/data/modelo.js",
  "src/data/puente.js",
  "src/data/repos.js",
  "src/ui/base.css",
  "src/ui/calor.js",
  "src/ui/capas.js",
  "src/ui/componentes.css",
  "src/ui/controles.js",
  "src/ui/cuerpo.js",
  "src/ui/dom.js",
  "src/ui/entreno.css",
  "src/ui/pantallas.css",
  "src/ui/graficas.js",
  "src/ui/haptica.js",
  "src/ui/iconos.js",
  "src/ui/movimiento.js",
  "src/ui/navegacion.js",
  "src/ui/panel.js",
  "src/ui/portada.js",
  "src/ui/deslizar.js",
  "src/ui/gestos.js",
  "src/ui/cristal.js",
  "src/ui/sonido.js",
  "src/ui/teclado.js",
  "src/ui/tema.js",
  "src/ui/textos.js",
  "src/ui/tokens.css",
  "src/ui/version.js",
  "src/views/ajustes.js",
  "src/views/comun.js",
  "src/views/datos.js",
  "src/views/puente.js",
  "src/views/editores.js",
  "src/views/editores/avanzado.js",
  "src/views/editores/bloques.js",
  "src/views/editores/calidad.js",
  "src/views/editores/comun.js",
  "src/views/editores/ejercicios.js",
  "src/views/editores/entrenamiento.js",
  "src/views/editores/grupos.js",
  "src/views/editores/horario.js",
  "src/views/editores/objetivos.js",
  "src/views/editores/peso.js",
  "src/views/editores/rutinas.js",
  "src/views/ejercicio.js",
  "src/views/entreno.js",
  "src/views/entreno/descanso.js",
  "src/views/entreno/ejercicios.js",
  "src/views/entreno/estado.js",
  "src/views/entreno/herramientas.js",
  "src/views/entreno/horas.js",
  "src/views/entreno/panel.js",
  "src/views/musculos.js",
  "src/views/entreno/pantalla.js",
  "src/views/entreno/resumen.js",
  "src/views/entreno/revision.js",
  "src/views/entreno/serie.js",
  "src/views/guia.js",
  "src/views/historial.js",
  "src/views/sesion.js",
  "src/views/hoy.js",
  "src/views/hoy-paneles.js",
  "src/views/indice.js",
  "src/views/pesaje.js",
  "src/views/progreso.js",
  "src/views/selector.js",
  "src/worker/analisis.js",
  "assets/cuerpo-muscular.svg",
  "assets/cuerpo-frente.webp",
  "assets/cuerpo-espalda.webp",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];
// La primera instalación se activa sola; una actualización espera a que el usuario pulse «Recargar»
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V)
    .then((c) => c.addAll(FICHEROS.map((f) => new Request(f, { cache: "reload" }))))
    .then(async () => { if (!self.registration.active) await self.skipWaiting(); }));
});
self.addEventListener("message", (e) => {
  const d = e.data || {};
  if (d.tipo === "activar") self.skipWaiting();
  else if (d.tipo === "version" && e.ports && e.ports[0]) e.ports[0].postMessage({ version: V });
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== MOV).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Safari a veces no puede leer la caché recién abierta la app («Internal error») y a los pocos ms ya responde: se reintenta con estas pausas
const PAUSAS = [0, 10, 100, 500];
let porRed = false;   // la caché no se deja leer: lo que queda de esta apertura va a la red, sin volver a esperarla ni mezclar versiones
/** Lo guardado para `r`, o undefined si no está o la caché no se deja leer. */
async function guardado(r) {
  for (const ms of PAUSAS) {
    if (ms) await new Promise((ok) => setTimeout(ok, ms));
    try {
      const c = await caches.open(V), hit = await c.match(r, { ignoreSearch: true });
      // La app es una sola página: una navegación sin caché (p. ej. «/?algo») usa index.html cacheado
      return hit || (r.mode === "navigate" ? (await c.match("index.html")) || (await c.match("./")) : undefined);
    } catch (err) { /* se reintenta */ }
  }
  porRed = true;
}
/** Una animación: de su caché o de la red, y entonces se guarda. */
async function movimiento(r) {
  const c = await caches.open(MOV).catch(() => null), hit = c && (await c.match(r).catch(() => null));
  if (hit) return hit;
  try {
    const res = await fetch(r);
    if (c && res.ok) await c.put(r, res.clone()).catch(() => {});
    return res;
  } catch (err) { return sinConexion(); }
}
const sinConexion = () => new Response("Sin conexión", { status: 503, statusText: "Sin conexion", headers: { "content-type": "text/plain; charset=utf-8" } });
// En la pantalla de inicio no hay botón de recargar: sin caché ni red, esta página lo hace sola hasta que la app abre
const abriendo = () => new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="color-scheme" content="light dark"><title>Gym</title><p style="font: 17px system-ui; margin-top: 45vh; text-align: center">Abriendo…</p>
<script>setTimeout(() => location.reload(), 2000)</script></html>`, { status: 503, statusText: "Sin conexion", headers: { "content-type": "text/html; charset=utf-8" } });
self.addEventListener("fetch", (e) => {
  const r = e.request, navega = r.mode === "navigate";
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  if (navega) porRed = false;
  if (r.url.includes("/assets/mov/")) { e.respondWith(movimiento(r)); return; }
  e.respondWith((async () => {
    const hit = porRed ? undefined : await guardado(r);
    if (hit) return hit;
    try { return await fetch(r); } catch (err) { return navega ? abriendo() : sinConexion(); }
  })());
});
