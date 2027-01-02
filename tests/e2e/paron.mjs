// Volver de un parón: Hoy y el entreno piden menos, el resumen no compara, la siguiente vez se iguala y luego se sube.
// Uso: node e2e/paron.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8805;
const srv = await servir(PUERTO);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));
const textoMalo = async () => { const t = await p.evaluate(() => document.body.innerText); for (const m of ["NaN", "undefined", "[object", "null"]) assert.ok(!t.includes(m), "texto con «" + m + "»"); };
const aqui = p.locator(".pestana.activa .pantalla:not([hidden])");
/** Pone el reloj en ese día de enero y abre la app de nuevo. */
async function dia(n) {
  await p.clock.setFixedTime(new Date(2027, 0, n, 18, 0));
  await recargar(p); await p.waitForFunction(() => window.__gym); await espera(900);
}

await p.clock.setFixedTime(new Date(2026, 11, 20, 18, 0));
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, min, max) => ({ id, nombre, grupo, unilateral: false, tipoAncla: "peso", tipoMaterial: "maquina", incremento: 5, rangoReps: { min, max }, top: false, estandar: null });
  await s.guardarCatalogo([ej("press", "Press inclinado", "Pecho", 8, 10), ej("aperturas", "Aperturas", "Pecho", 10, 12), ej("remo", "Remo", "Espalda", 8, 10)]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "press", series: 3, rpe: 8 }, { ejercicioId: "remo", series: 2 }] }]);
  const ser = (n, peso, reps) => Array.from({ length: n }, () => ({ peso, reps, tipo: "normal", hecha: true }));
  await s.guardarSesion({ id: "2026-12-19-x", rutina: "Torso", fecha: "2026-12-19", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
    { ejercicioId: "press", nombre: "Press inclinado", tipo: "peso", series: ser(3, 80, 9) }, { ejercicioId: "remo", nombre: "Remo", tipo: "peso", series: ser(2, 60, 9) },
    { ejercicioId: "aperturas", nombre: "Aperturas", tipo: "peso", series: ser(3, 40, 11) }] });
  await s.guardarSesion({ id: "2027-01-05-x", rutina: "Libre", fecha: "2027-01-05", inicio: "18:00", fin: "18:20", duracion: 20, ejercicios: [{ ejercicioId: "remo", nombre: "Remo", tipo: "peso", series: ser(2, 60, 9) }] });
});
const empezar = async () => { await aqui.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700); };
const verEjercicios = async () => {
  await aqui.locator(".hoy-portada").click(); await espera(600);
  const t = await p.locator(".panel-ejercicios li").allInnerTexts(); await p.keyboard.press("Escape"); await espera(500);
  return t.map((x) => x.replace(/\s+/g, " "));
};
const antes = () => en.capa.locator(".en-meta").innerText();
const resumen = p.locator(".modal-completo.fin");
const hechas = async () => { for (let i = 0; i < 12 && (await en.boton()) !== "Terminar"; i++) { await en.pulsar(); await espera(250); } };
const ultima = async () => (await estado()).sesiones.reduce((a, s) => (!a || s.fecha > a.fecha ? s : a), null);

paso("a los 21 días todavía no es un parón: toca subir una repetición");
await dia(9);
assert.deepEqual(await verEjercicios(), ["Press inclinado 80 × 10", "Remo 60 × 10"]);

paso("a los 22, el pecho vuelve con menos peso y la mitad de series; la espalda, que siguió en otra rutina, sube desde ahí");
await dia(10);
assert.deepEqual(await verEjercicios(), ["Press inclinado 70 × 9", "Remo 60 × 10"]);
await empezar();
assert.deepEqual(await en.filas(), ["70 × 9", "70 × 9"]);
assert.match(await antes(), /Hace 22 días/);
await textoMalo();

paso("si pones otro peso, las series que quedan lo siguen con las repeticiones que tocan");
await en.serie("75", null); await espera(300);
assert.deepEqual(await en.filas(), ["75 × 9", "75 × 7"]);
await hechas(); await en.terminar(); await espera(1000);

paso("el resumen no compara lo que se hizo más ligero ni ofrece cambiar las series de la rutina");
const filas = async () => (await resumen.locator(".fila-fin").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
let f = await filas();
assert.match(f[0], /^Press inclinado 75 × 9( \d:\d\d)?$/);
assert.match(f[1], /^Remo 60 × 10( \d:\d\d)? \+3 %$/);
assert.ok(!/3 → 2 series/.test(await resumen.innerText()));
await textoMalo();
await resumen.getByRole("button", { name: "Listo" }).click(); await espera(600);
assert.deepEqual((await ultima()).ejercicios.map((e) => [e.ejercicioId, e.series.length, e.vuelta ?? false]), [["press", 2, true], ["remo", 2, false]]);

paso("la siguiente vez se iguala lo de antes del parón, con todas las series");
await dia(13);
await empezar();
assert.deepEqual(await en.filas(), ["80 × 9", "80 × 9", "80 × 9"]);
assert.match(await antes(), /Hace 25 días/);

paso("un ejercicio del mismo músculo que aún no se había retomado también vuelve");
await en.capa.getByRole("button", { name: "Ejercicio", exact: true }).click(); await espera(600);
await p.getByRole("button", { name: /^Aperturas/ }).first().click(); await espera(700);
assert.deepEqual((await estado()).borrador.ejercicios.map((e) => [e.ejercicioId, e.series.length, e.vuelta ?? false]), [["press", 3, false], ["remo", 2, false], ["aperturas", 2, true]]);
await hechas(); await en.terminar(); await espera(1000);
f = await filas();
assert.match(f[0], /^Press inclinado 80 × 9( \d:\d\d)? =$/);
assert.match(f[2], /^Aperturas 35 × 11( \d:\d\d)?$/);
await resumen.getByRole("button", { name: "Listo" }).click(); await espera(600);
assert.deepEqual((await ultima()).ejercicios.map((e) => e.vuelta ?? false), [false, false, true]);

paso("y después se sigue subiendo");
await dia(16);
await empezar();
assert.deepEqual(await en.filas(), ["80 × 10", "80 × 10", "80 × 10"]);
assert.match(await antes(), /Antes/);
await p.evaluate(() => window.__gym.store.guardarBorrador(null));

paso("si el día que vuelves llegas a lo de antes, cuenta como una sesión más");
await p.evaluate(async () => { const s = window.__gym.store; for (const x of s.estado.sesiones.filter((y) => y.fecha > "2027-01-05")) await s.borrarSesion(x.id); });
await dia(11);
await empezar();
await en.serie("80", "9"); await espera(300);
await hechas(); await en.terminar(); await espera(1000);
assert.match((await filas())[0], /^Press inclinado 80 × 9( \d:\d\d)? =$/);
await resumen.getByRole("button", { name: "Listo" }).click(); await espera(600);
assert.ok(!("vuelta" in (await ultima()).ejercicios[0]));

assert.deepEqual(errores, [], "errores de consola: " + errores.join(" | "));
console.log(motor, "errores: ninguno");
await b.close(); srv.close();
