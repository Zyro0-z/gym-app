// Ayudas de sala: con qué se compara cada serie, el peso que siguen las que quedan, los pesos que usas y la descarga.
// Uso: node e2e/sala-ayudas.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8802;
const srv = await servir(PUERTO);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));

await p.clock.install({ time: new Date(2026, 10, 18, 18, 0) });
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo) => ({ id, nombre, grupo, unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null });
  await s.guardarCatalogo([ej("pressbanca", "Press banca", "Pecho"), ej("remoconbarra", "Remo con barra", "Espalda")]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 3, rpe: 8 }, { ejercicioId: "remoconbarra", series: 2 }] },
    { id: "ligero", nombre: "Ligero", ejercicios: [{ ejercicioId: "pressbanca", series: 2 }] }]);
  const ses = (id, rutina, fecha, ejercicios) => s.guardarSesion({ id, rutina, fecha, inicio: "18:00", fin: "19:00", duracion: 60, ejercicios });
  await ses("a-x", "Torso", "2026-11-12", [
    { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [0, 1, 2].map(() => ({ peso: 90, reps: 8, rpe: 8, tipo: "normal", hecha: true })) },
    { ejercicioId: "remoconbarra", nombre: "Remo con barra", tipo: "peso", series: [{ peso: 40, reps: 10, tipo: "calentamiento", hecha: true }, { peso: 60, reps: 8, tipo: "normal", hecha: true }, { peso: 64, reps: 7, tipo: "normal", hecha: true }] }]);
  await ses("b-x", "Ligero", "2026-11-14", [{ ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: 50, reps: 15, tipo: "normal", hecha: true }] }]);
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

paso("la portada propone la rutina que sigue a la última, y se compara con la misma rutina");
assert.match(await p.locator(".hoy-portada .nombre").innerText(), /Torso/);
assert.match(await p.locator(".hoy-portada .meta").innerText(), /Hace 6 días · 1 h/);
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
assert.deepEqual(await en.filas(), ["90 × 9", "90 × 9", "90 × 9"], "no con los 50 × 15 del día ligero, que es más reciente");

paso("si haces otro peso, las series que quedaban con el mismo lo siguen, con repeticiones equivalentes");
await en.serie("80", "8"); await espera(300);
assert.deepEqual(await en.filas(), ["80 × 8", "80 × 12", "80 × 12"]);
let e = await estado();
assert.equal(e.borrador.ejercicios[0].series[0].rpe, 8, "marcarla da por bueno el RPE de la rutina");
await en.serie(null, "9"); await en.serie(null, "8"); await espera(700);

paso("«Antes» compara series de trabajo con series de trabajo, sin los calentamientos");
assert.equal(await en.titulo(), "Remo con barra");
assert.deepEqual(await en.capa.locator(".en-serie .en-a").allInnerTexts(), ["60 × 8", "64 × 7"]);

paso("− y + van a los pesos que usas");
await en.capa.getByRole("button", { name: "Más peso" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "64", "60 → 64, que es el que has usado");
await en.capa.getByRole("button", { name: "Más peso" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "68");
await en.capa.getByRole("button", { name: "Menos peso" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "64");

paso("semana de descarga: mismo peso, el mínimo de repeticiones y nada de subir");
await p.evaluate(async () => { await window.__gym.store.guardarBorrador(null); await window.__gym.store.guardarAjustes((a) => { a.bloques = [{ inicio: "2026-11-16", fin: "2026-11-22", tipo: "Deload", grupos: [] }]; }); });
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);
assert.match(await p.locator(".barra-nav .chip").first().innerText(), /Descarga · 22 nov/);
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
assert.deepEqual(await en.filas(), ["90 × 6", "90 × 6", "90 × 6"]);
assert.match(await en.capa.locator(".en-meta").innerText(), /Descarga/);

paso("un ejercicio nuevo, sin historial, sale con el mínimo de su rango y pide el peso al marcarlo");
await p.evaluate(async () => { const s = window.__gym.store; await s.guardarCatalogo([...s.estado.catalogo, { id: "curl", nombre: "Curl", grupo: "Bíceps", unilateral: false, tipoAncla: "peso", tipoMaterial: "mancuerna", incremento: null, rangoReps: { min: 8, max: 12 }, top: false, estandar: null }]); });
await en.capa.getByRole("button", { name: "Ejercicio", exact: true }).click(); await espera(600);
await p.locator(".hoja .celda", { hasText: "Curl" }).first().click(); await espera(700);
assert.equal(await en.titulo(), "Curl");
assert.deepEqual(await en.filas(), ["– × 8", "– × 8", "– × 8"]);
await en.pulsar(); await espera(300);
assert.equal(await en.capa.locator(".teclado").isVisible(), true, "sin peso abre el teclado en vez de marcarla");
await en.capa.locator(".teclado").getByRole("button", { name: "1", exact: true }).click(); await en.capa.locator(".teclado").getByRole("button", { name: "2", exact: true }).click();
await en.pulsar(); await espera(300);
assert.deepEqual(await en.filas(), ["12 × 8", "12 × 8", "12 × 8"], "las demás toman ese peso");

assert.deepEqual(errores, []);
await b.close(); srv.close();
console.log("OK sala-ayudas");
