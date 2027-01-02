// «Marcar las N»: apuntar de una vez las series que faltan de un ejercicio, y deshacerlo.
// Uso: node e2e/de-un-toque.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8806;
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
/** Pone el reloj a esa hora (los temporizadores siguen corriendo) y marca la serie que toca. */
const alas = (dia, h, m, s = 0) => p.clock.setFixedTime(new Date(2026, 10, dia, h, m, s));

await alas(18, 19, 0);
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, unilateral) => ({ id, nombre, grupo, unilateral, tipoAncla: "peso", tipoMaterial: "mancuerna", incremento: null, rangoReps: { min: 8, max: 12 }, top: false, estandar: null });
  await s.guardarCatalogo([ej("press", "Press inclinado", "Pecho", false), ej("curl", "Curl a un brazo", "Bíceps", true), ej("nuevo", "Pullover", "Espalda", false)]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "press", series: 3 }, { ejercicioId: "curl", series: 2 }, { ejercicioId: "nuevo", series: 3 }] }]);
  const ser = (peso, reps) => ({ peso, reps, tipo: "normal", hecha: true });
  await s.guardarSesion({ id: "2026-11-11-x", rutina: "Torso", fecha: "2026-11-11", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
    { ejercicioId: "press", nombre: "Press inclinado", tipo: "peso", series: [ser(30, 9), ser(30, 9), ser(30, 9)] },
    { ejercicioId: "curl", nombre: "Curl a un brazo", tipo: "peso", series: [ser(12, 9), ser(12, 9)] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
const todas = en.capa.locator(".marcar-todas"), serie = () => estado().then((e) => e.borrador.ejercicios.map((x) => x.series.map((s) => [s.peso, s.reps, !!s.hecha, s.hora ?? null])));
const deshacer = () => p.locator(".toast").getByRole("button", { name: "Deshacer" }).click();

paso("con los números corregidos antes, marca las tres y pasa al siguiente ejercicio");
assert.equal(await todas.innerText(), "Marcar las 3");
const antes = await serie();
await en.fila(3).click(); await en.escribir("Repeticiones", "7"); await espera(200);
await alas(18, 19, 10, 5); await todas.click(); await espera(600);
assert.equal(await en.titulo(), "Curl a un brazo");
assert.deepEqual((await serie())[0], [["30", "10", true, "19:10:05"], ["30", "10", true, "19:10:05"], ["30", "7", true, "19:10:05"]]);
assert.equal((await serie())[1].some((s) => s[2]), false, "el siguiente ejercicio no se toca");

paso("deshacer vuelve al ejercicio con sus números y sin marcar nada");
await deshacer(); await espera(600);
assert.equal(await en.titulo(), "Press inclinado");
assert.deepEqual((await serie())[0], [antes[0][0], antes[0][1], ["30", "7", false, null]]);
assert.equal((await estado()).borrador.ultima ?? null, null, "tampoco queda la hora de la última serie");

paso("solo marca las que faltan; con una sola no se ofrece");
await en.pulsar(); await espera(300);
assert.equal(await todas.innerText(), "Marcar las 2");
await en.pulsar(); await espera(300);
assert.equal(await todas.isVisible(), false);
await en.pulsar(); await espera(600);

paso("sin peso todavía, lo pide antes de marcar; las demás siguen con el que pongas");
await todas.click(); await espera(600);
assert.equal(await en.titulo(), "Pullover");
await todas.click(); await espera(400);
assert.deepEqual((await serie())[2].map((s) => s[2]), [false, false, false]);
assert.equal(await en.capa.locator(".teclado").isVisible(), true);
for (const c of "20") await en.capa.locator(".teclado").getByRole("button", { name: c, exact: true }).click();
await todas.click(); await espera(600);
assert.deepEqual((await serie())[2].map((s) => s.slice(0, 3)), [["20", "8", true], ["20", "8", true], ["20", "8", true]]);
assert.equal(await en.boton(), "Terminar");
await textoMalo();

paso("al editar una sesión guardada no aparece");
await en.terminar(); await espera(1000);
await p.locator(".modal-completo.fin").getByRole("button", { name: "Listo" }).click(); await espera(600);
await p.evaluate(() => window.__gym.nav.ir("sesion/2026-11-11-x", { pestana: "historial" })); await espera(900);
await p.locator(".pestana.activa .barra-nav").getByRole("button", { name: "Opciones" }).click(); await p.getByRole("menuitem", { name: "Editar" }).click(); await espera(700);
for (let i = 0; i < 2; i++) { await en.capa.getByRole("button", { name: "Serie", exact: true }).click(); await espera(200); }
assert.equal(await todas.isVisible(), false);

assert.deepEqual(errores, [], "errores de consola: " + errores.join(" | "));
console.log(motor, "errores: ninguno");
await b.close(); srv.close();
