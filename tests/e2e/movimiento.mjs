// Animaciones: en la ficha y en el entreno, sin conexión, y qué queda si no hay o no carga. Uso: node e2e/movimiento.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor], PUERTO = 8817;
const srv = await servir(PUERTO), b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" }), p = await ctx.newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
const paso = (t) => console.log("·", t), espera = (ms = 500) => p.waitForTimeout(ms);
const lista = async () => { await p.waitForFunction(() => window.__gym && window.__gym.store.analisisAlDia()); };
const pantalla = ".pestana.activa .pantalla:not([hidden])";
const cargada = (sel) => p.waitForFunction((s) => { const i = document.querySelector(s); return i && i.complete && i.naturalWidth > 0; }, sel);

await p.goto(`http://127.0.0.1:${PUERTO}/`); await lista();
await p.evaluate(async () => {
  const s = window.__gym.store, ej = (id, nombre) => ({ id, nombre, grupo: "Pecho", unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null, musculos: { p: ["pecho-esternal"], s: ["triceps-lateral-medial"] } });
  const hecho = (id, nombre) => ({ ejercicioId: id, nombre, tipo: "peso", series: [{ peso: 80, reps: 8, tipo: "normal", hecha: true }] });
  await s.guardarCatalogo([ej("pressbanca", "Press banca"), ej("pecdeck", "Pec deck"), ej("mio", "Ejercicio mío"), ej("plancha", "Plancha")]);
  await s.guardarRutinas([{ nombre: "Pecho", ejercicios: ["pressbanca", "mio"].map((ejercicioId) => ({ ejercicioId, series: 2 })) }]);
  await s.guardarSesion({ id: "2026-11-16-x", rutina: "Pecho", fecha: "2026-11-16", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [hecho("pressbanca", "Press banca"), hecho("pecdeck", "Pec deck"), hecho("mio", "Ejercicio mío"), hecho("plancha", "Plancha")] });
});
await p.evaluate(() => navigator.serviceWorker.ready);
await recargar(p); await lista(); await p.waitForFunction(() => navigator.serviceWorker.controller);

paso("ficha: la animación va con los músculos y sustituye al mapa; sin animación, el mapa sigue");
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pressbanca")); await cargada(pantalla + " .gesto .mov");
assert.match(await p.locator(pantalla + " .gesto").innerText(), /Pecho[\s\S]*Tríceps/);
assert.equal(await p.locator(pantalla + " .trabaja").count(), 0);
assert.match(await p.locator("#mov-color feColorMatrix").getAttribute("values"), /^(-?[\d.]+ ){19}0$/);
await p.evaluate(() => window.__gym.nav.ir("ejercicio/mio")); await espera();
assert.equal(await p.locator(pantalla + " .gesto").count(), 0);
assert.equal(await p.locator(pantalla + " .trabaja").count(), 1);

paso("se guardan solas las de las rutinas, y solo esas");
const enCache = () => p.evaluate(async () => (await (await caches.open("mov-1")).keys()).map((r) => r.url.split("/").pop()).sort());
let guardadas = [];
for (let i = 0; i < 60 && guardadas.length < 2; i++) { await espera(250); guardadas = await enCache(); }
assert.deepEqual(guardadas, ["barbell-bench-press-medium-grip-0.webp", "barbell-bench-press-medium-grip.webp"]);

paso("sin conexión: la guardada se ve; la que no, deja el mapa");
await ctx.setOffline(true); srv.close(); srv.closeAllConnections();
await recargar(p); await lista();
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pressbanca")); await cargada(pantalla + " .gesto .mov");
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pecdeck")); await p.locator(pantalla + " .trabaja").waitFor();
assert.equal(await p.locator(pantalla + " .gesto").count(), 0);

paso("entreno: la miniatura abre la animación y tocar fuera la cierra; sin animación no hay miniatura");
await p.evaluate(() => window.__gym.entreno.empezar("Pecho")); await cargada(".en-mov .mov");
await p.locator(".en-mov").click(); await cargada(".panel-mov .mov");
assert.match(await p.locator(".panel-mov").innerText(), /Press banca[\s\S]*Pecho[\s\S]*Tríceps/);
assert.ok(!(await p.locator(".panel-mov .mov").getAttribute("src")).endsWith("-0.webp"));
await espera(); await p.mouse.click(195, 40); await p.locator(".panel-mov").waitFor({ state: "detached" });
await p.locator(".en-tramos button").nth(1).click(); await espera();
assert.equal(await p.locator(".en-mov").count(), 0);

console.log(motor, "errores:", errores.length ? errores : "ninguno");
await b.close();
process.exit(errores.length ? 1 : 0);
