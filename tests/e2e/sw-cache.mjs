// La app abre aunque el service worker no pueda leer su caché. En Safari falla de vez en cuando recién abierta la app
// («Internal error»), y sin esto se quedaba en una página de error. Uso: node e2e/sw-cache.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
// El service worker de la prueba deja de abrir la caché tantas veces como se le pida
const AVERIA = `let averias = 0; const abrirCache = caches.open.bind(caches);
caches.open = (n) => (averias > 0 ? (averias--, Promise.reject(new TypeError("Internal error"))) : abrirCache(n));
self.addEventListener("message", (e) => { if (e.data.tipo === "averias") { averias = e.data.n; e.ports[0].postMessage("ok"); } });
`;
const srv = await servir(8788, { transformar: (p, b) => (p === "/sw.js" ? Buffer.from(AVERIA + b) : b) });
const b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
const paso = (t) => console.log("·", t);
const averiar = (n) => p.evaluate((n) => new Promise((ok) => {
  const c = new MessageChannel(); c.port1.onmessage = () => ok();
  navigator.serviceWorker.controller.postMessage({ tipo: "averias", n }, [c.port2]);
}), n);
const abierta = () => p.waitForFunction(() => window.__gym && window.__gym.store.analisisAlDia(), null, { timeout: 20000 });

await p.goto("http://127.0.0.1:8788/"); await abierta();
await p.evaluate(() => navigator.serviceWorker.ready);
await recargar(p); await abierta();
await p.waitForFunction(() => navigator.serviceWorker.controller);

paso("sin red y con la caché fallando un momento: abre igual");
await ctx.setOffline(true);
await averiar(3);
await recargar(p); await abierta();

paso("sin red y sin caché: espera y abre sola en cuanto la caché responde");
await averiar(1e9);
await recargar(p);
assert.match(await p.locator("body").innerText(), /Abriendo/);
await averiar(0);
await abierta();

paso("con red y sin caché: abre desde la red");
await ctx.setOffline(false);
await averiar(1e9);
await recargar(p); await abierta();
await averiar(0);

console.log(motor, "errores:", errores.length ? errores : "ninguno");
await b.close(); srv.close();
process.exit(errores.length ? 1 : 0);
