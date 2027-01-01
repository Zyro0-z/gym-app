// Mapa corporal: tocar una zona (o justo al lado) en Progreso y en «Por músculo», la figura de la ficha y el calendario con
// dos sesiones el mismo día.
// Uso: node e2e/mapa.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8803;
const srv = await servir(PUERTO);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 400) => p.waitForTimeout(ms);

await p.clock.install({ time: new Date(2026, 10, 25, 12, 0) });
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, musculos) => ({ id, nombre, grupo, unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null, musculos });
  await s.guardarCatalogo([ej("pressbanca", "Press banca", "Pecho", { p: ["pecho-esternal"], s: ["triceps-lateral-medial"] }), ej("remoconbarra", "Remo con barra", "Espalda", { p: ["dorsal"], s: ["biceps"] })]);
  await s.guardarSesion({ id: "2026-11-16-x", rutina: "Torso", fecha: "2026-11-16", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
    { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [0, 1, 2].map(() => ({ peso: 80, reps: 8, tipo: "normal", hecha: true })) },
    { ejercicioId: "remoconbarra", nombre: "Remo con barra", tipo: "peso", series: [0, 1, 2, 3].map(() => ({ peso: 60, reps: 8, tipo: "normal", hecha: true })) }] });
  await s.guardarAjustes((a) => { a.objetivos.seriesSemana = [{ grupo: "Pecho", min: 3, max: 6 }, { grupo: "Espalda", min: 8, max: 12 }]; });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

const pantalla = ".pestana.activa .pantalla:not([hidden])";
const teñidas = () => p.locator(pantalla + " .figura .tinte path").evaluateAll((l) => [...new Set(l.map((x) => x.style.fill))].sort());
/** Punto dentro de la región que se toca en la capa transparente; `fuera` px a un lado si se da. */
const punto = (d0) => p.evaluate(([sel, d0]) => {
  const zonas = [...document.querySelectorAll(sel + " .figura .toque path")], q = d0 ? zonas.find((z) => z.getAttribute("d") === d0) : zonas[0], r = q.getBoundingClientRect();
  for (let y = r.top + 3; y < r.bottom; y += 4) for (let x = r.left + 3; x < r.right; x += 4) if (document.elementFromPoint(x, y) === q) return { x, y };
  return null;
}, [pantalla, d0]);
const rutaDe = (id) => p.evaluate(async (id) => new DOMParser().parseFromString(await (await fetch("assets/cuerpo-muscular.svg")).text(), "image/svg+xml").getElementById("m-" + id).getAttribute("d"), id);

paso("Progreso: cada grupo se pinta según su objetivo y tocar su zona abre el grupo");
await p.locator(".tabbar [data-tab=progreso]").click(); await espera(900);
await p.getByRole("radio", { name: "Músculos" }).click(); await espera(600);
await p.locator(pantalla + " .figura").scrollIntoViewIfNeeded(); await espera(300);
assert.deepEqual(await teñidas(), ["var(--zona-bien)", "var(--zona-falta)"]);
assert.match(await p.locator(pantalla + " .figura").getAttribute("aria-label"), /De más a menos: Espalda, 4 series; Pecho, 3 series\./);
assert.equal(await p.evaluate(() => { const l = [...document.querySelectorAll("[id]")].map((x) => x.id); return l.length - new Set(l).size; }), 0, "ids únicos en el documento");
const dorsal = await rutaDe("dorsal-i-1"), pecho = await rutaDe("pecho-esternal-i-1");
let q = await punto(dorsal);
await p.mouse.click(q.x, q.y); await espera(700);
assert.equal(await p.evaluate(() => decodeURIComponent(location.hash)), "#/grupo/Espalda");
await p.evaluate(() => window.__gym.nav.atras()); await espera(600);

paso("un toque a pocos píxeles de la zona también vale; uno lejos de todo, no");
q = await p.evaluate(([sel, d0]) => {
  const zonas = [...document.querySelectorAll(sel + " .figura .toque path")], z = zonas.find((x) => x.getAttribute("d") === d0), r = z.getBoundingClientRect();
  const libre = (x, y) => !document.elementsFromPoint(x, y).some((e) => zonas.includes(e));
  for (let y = r.top; y < r.bottom; y += 2) for (let x = r.left - 1; x > r.left - 7; x--) if (libre(x, y) && document.elementsFromPoint(x + 6, y).includes(z)) return { x, y };
  for (let x = r.left; x < r.right; x += 2) for (let y = r.top - 1; y > r.top - 7; y--) if (libre(x, y) && document.elementsFromPoint(x, y + 6).includes(z)) return { x, y };
  return null;
}, [pantalla, pecho]);
assert.ok(q, "hay un punto junto a la zona, fuera de todas");
await p.mouse.click(q.x, q.y); await espera(700);
assert.equal(await p.evaluate(() => location.hash), "#/grupo/Pecho");
await p.evaluate(() => window.__gym.nav.atras()); await espera(600);
const fig = await p.locator(pantalla + " .figura").boundingBox();
await p.mouse.click(fig.x + 3, fig.y + 3); await espera(400);
assert.equal(await p.evaluate(() => location.hash), "#/progreso");

paso("Por músculo: tocar una zona marca su fila; tocar la fila abre el grupo");
await p.getByRole("button", { name: "Por músculo" }).click(); await espera(900);
assert.match(await p.locator(pantalla).innerText(), /Semana del 16[\s\S]*4 músculos/);
await p.locator(pantalla + " .figura").scrollIntoViewIfNeeded(); await espera(200);
q = await punto(dorsal);
await p.mouse.click(q.x, q.y); await espera(700);
const marcada = p.locator(pantalla + " .fila-series.marcada");
assert.equal(await marcada.count(), 1); assert.match(await marcada.innerText(), /Dorsal ancho\s*4/);
await p.locator(pantalla + " .fila-series", { hasText: "Bíceps" }).click(); await espera(600);
assert.equal(await p.evaluate(() => decodeURIComponent(location.hash)), "#/grupo/Bíceps");

paso("ficha del ejercicio: el músculo principal va más intenso que el secundario; las sesiones abren su detalle");
// Uno propio: los que tienen animación no llevan el mapa (tests/e2e/movimiento.mjs)
await p.evaluate(async () => {
  const s = window.__gym.store, base = s.estado.catalogo[0];
  await s.guardarCatalogo([...s.estado.catalogo, { ...base, id: "pressmio", nombre: "Press mío" }]);
  await s.guardarSesion({ id: "2026-11-15-x", rutina: "Torso", fecha: "2026-11-15", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
    { ejercicioId: "pressmio", nombre: "Press mío", tipo: "peso", series: [{ peso: 80, reps: 8, tipo: "normal", hecha: true }] }] });
  window.__gym.nav.ir("ejercicio/pressmio");
});
await espera(900);
assert.deepEqual(await teñidas(), ["var(--mapa-2)", "var(--mapa-4)"]);
await p.locator(pantalla + " .tabla-series button", { hasText: "15 nov" }).click(); await espera(600);
assert.match(await p.locator(pantalla).innerText(), /Torso[\s\S]*Press mío/);

paso("dos sesiones el mismo día: el calendario pregunta cuál abrir");
await p.evaluate(async () => {
  const s = window.__gym.store;
  await s.guardarSesion({ id: "2026-11-16-y", rutina: "Brazos", fecha: "2026-11-16", inicio: "20:00", fin: "20:30", duracion: 30, ejercicios: [
    { ejercicioId: "remoconbarra", nombre: "Remo con barra", tipo: "peso", series: [{ peso: 50, reps: 10, tipo: "normal", hecha: true }] }] });
});
await p.locator(".tabbar [data-tab=historial]").click(); await espera(900);
await p.locator(".calor button.casilla", { hasText: /^16$/ }).click(); await espera(500);
assert.equal(await p.locator(".acciones-capa .acciones-grupo button").count(), 3, "dos sesiones y Cancelar");
await p.locator(".acciones-capa button", { hasText: "Brazos" }).click(); await espera(600);
assert.match(await p.locator(pantalla).innerText(), /Brazos/);

assert.deepEqual(errores, []);
await b.close(); srv.close();
console.log("OK mapa");
