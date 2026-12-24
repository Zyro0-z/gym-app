// Sala: el panel propone la serie, RPE en una serie hecha, paso al ejercicio siguiente, deshacer al borrar, teclado propio,
// menú, orden y actualizar la rutina al terminar.
// Uso: node e2e/sala.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8791;
const srv = await servir(PUERTO);
const b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" });
const p = await ctx.newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));
const textoMalo = async () => { const t = await p.evaluate(() => document.body.innerText); for (const m of ["NaN", "undefined", "[object"]) assert.ok(!t.includes(m), "texto con «" + m + "»"); };

await p.clock.install({ time: new Date(2026, 10, 16, 18, 0) });   // cuatro días después de la última sesión
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, material) => ({ id, nombre, grupo, unilateral: false, tipoAncla: "peso", tipoMaterial: material, incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null });
  await s.guardarCatalogo([ej("pressbanca", "Press banca", "Pecho", "barra"), ej("remoconbarra", "Remo con barra", "Espalda", "barra")]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 2, rpe: 8 }, { ejercicioId: "remoconbarra", series: 2 }] }]);
  for (const f of ["2026-11-09", "2026-11-12"])
    await s.guardarSesion({ id: f + "-x", rutina: "Torso", fecha: f, inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
      { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: 80, reps: 10, tipo: "normal", hecha: true }, { peso: 80, reps: 8, tipo: "normal", hecha: true }] },
      { ejercicioId: "remoconbarra", nombre: "Remo con barra", tipo: "peso", series: [{ peso: 60, reps: 8, tipo: "normal", hecha: true }] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

paso("empezar Torso: cada serie sale con su objetivo y al lado, la vez anterior");
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
assert.equal(await en.titulo(), "Press banca");
assert.match(await en.capa.locator(".en-meta").innerText(), /6–10 reps · RPE 8/);
assert.deepEqual(await en.filas(), ["82,5 × 8", "80 × 9"], "en el tope del rango sube el peso; si no, una repetición más");
assert.deepEqual(await en.capa.locator(".en-serie .en-a").allInnerTexts(), ["80 × 10", "80 × 8"]);
assert.equal(await en.valor("Peso"), "82,5"); assert.equal(await en.valor("Repeticiones"), "8");
assert.equal(await en.boton(), "Hecha");

paso("la cabecera suma los kilos de cada serie hecha y los resta al desmarcarla");
const sub = en.capa.locator(".en-cab .sub");
await en.pulsar(); await espera(300);
assert.match(await sub.innerText(), /^\d+:\d\d · 660 kg$/);
await en.fila(1).click(); await espera(200);
assert.equal(await en.boton(), "Guardar", "una serie hecha se corrige");
await en.capa.getByRole("button", { name: "Desmarcar la serie" }).click(); await espera(300);
assert.match(await sub.innerText(), /^\d+:\d\d$/);
await en.pulsar(); await espera(300);

paso("RPE: la serie nace con el de la rutina y se cambia tocándola");
assert.equal((await estado()).borrador.ejercicios[0].series[0].rpe, 8);
assert.equal(await en.capa.getByRole("radiogroup", { name: "RPE" }).isVisible(), false, "no aparece en las que no están hechas");
await en.fila(1).click(); await espera(200);
await en.capa.getByRole("radio", { name: "9", exact: true }).click(); await espera(200);
await en.pulsar(); await espera(300);
assert.equal((await estado()).borrador.ejercicios[0].series[0].rpe, 9);
assert.match(await en.fila(1).innerText(), /@9/);

paso("al acabar un ejercicio pasa solo al siguiente");
await en.pulsar(); await espera(700);
assert.equal(await en.titulo(), "Remo con barra");
assert.match(await en.capa.locator(".en-tramos").getByRole("button", { name: /^Press banca/ }).getAttribute("aria-label"), /2 de 2 series/);
assert.deepEqual(await en.filas(), ["60 × 9", "60 × 9"]);

paso("borrar una serie permite deshacer");
await en.irA("Press banca"); await espera(500);
await p.evaluate(() => document.querySelector(".modal-completo .celda-desliza .borrar button").click()); await espera(300);
assert.equal((await estado()).borrador.ejercicios[0].series.length, 1);
await p.locator(".toast-accion", { hasText: "Deshacer" }).click(); await espera(300);
let e = await estado();
assert.equal(e.borrador.ejercicios[0].series.length, 2);
assert.equal(e.borrador.ejercicios[0].series[0].rpe, 9, "la serie vuelve con sus datos");

paso("teclado y teclas − y +");
await en.irA("Remo con barra"); await espera(500);
await en.capa.getByRole("button", { name: "Más peso" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "62,5");
await en.capa.getByRole("button", { name: "Menos repeticiones" }).click(); await espera(150);
assert.equal(await en.valor("Repeticiones"), "8");
await en.escribir("Peso", "65,5"); await espera(150);
assert.equal(await en.capa.locator(".teclado").isVisible(), true);
await en.capa.locator(".teclado").getByRole("button", { name: "Borrar" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "65,");
await en.capa.locator(".teclado").getByRole("button", { name: "Reps" }).click(); await espera(150);
assert.equal(await en.valor("Peso"), "65", "pasar al otro campo guarda lo escrito");
await en.capa.locator(".teclado").getByRole("button", { name: "7", exact: true }).click();
await en.pulsar(); await espera(400);
assert.equal(await en.capa.locator(".teclado").isVisible(), false);
e = await estado();
assert.deepEqual([e.borrador.ejercicios[1].series[0].peso, e.borrador.ejercicios[1].series[0].reps, e.borrador.ejercicios[1].series[0].hecha], ["65", "7", true]);

paso("menú: discos y ordenar con el teclado físico");
await en.menu("Discos"); await espera(600);
assert.match(await p.locator(".hoja").innerText(), /20 kg\s*× 1/);
await textoMalo();
await p.locator(".hoja .btn-barra", { hasText: "Cerrar" }).click(); await espera(500);
await en.menu("Ordenar"); await espera(400);
await p.getByRole("button", { name: /^Mover Press banca/ }).press("ArrowDown"); await espera(300);
assert.deepEqual((await estado()).borrador.ejercicios.map((x) => x.nombre), ["Remo con barra", "Press banca"]);
assert.equal(await en.titulo(), "Remo con barra", "sigue a la vista el que estabas haciendo");
await p.getByRole("button", { name: /^Mover Press banca/ }).press("ArrowUp"); await espera(300);
await p.keyboard.press("Escape"); await espera(500);
assert.equal(await p.locator(".panel").count(), 0);

paso("cambiar el rango: se guarda en el ejercicio y rehace los objetivos");
await en.capa.getByRole("button", { name: /^Cambiar el rango/ }).click(); await espera(400);
await p.locator(".panel").getByRole("button", { name: "Más mínimo" }).click();
await p.locator(".panel").getByRole("button", { name: "Más máximo" }).click();
await p.locator(".panel").getByRole("button", { name: "Guardar" }).click(); await espera(600);
assert.deepEqual((await estado()).catalogo.find((c) => c.id === "remoconbarra").rangoReps, { min: 7, max: 11 });
assert.match(await en.capa.locator(".en-meta").innerText(), /7–11 reps/);

paso("terminar: una serie sin hacer no cambia la rutina y deja seguir; quitarla, sí");
const fin = p.locator(".modal-completo.fin");
await en.terminar(); await espera(1000);
assert.equal(await fin.locator(".fila-rutina").count(), 0);
await fin.getByRole("button", { name: /^Seguir/ }).click(); await espera(800);
assert.equal((await estado()).sesiones.length, 2, "al seguir, la sesión recién guardada se quita");
assert.equal(await en.titulo(), "Remo con barra");
await p.evaluate(() => [...document.querySelectorAll(".modal-completo.entreno .celda-desliza .borrar button")].at(-1).click()); await espera(300);
await en.terminar(); await espera(1000);
assert.match(await fin.locator("h1").innerText(), /^2 récords$/);
assert.match(await fin.locator(".fila-rutina").innerText(), /Remo con barra: 2 → 1 series/);
await textoMalo();
await fin.getByRole("button", { name: "Actualizar rutina" }).click(); await espera(500);
assert.equal(await fin.locator(".fila-rutina").count(), 0);
await fin.getByRole("button", { name: "Listo" }).click(); await espera(500);
e = await estado();
const s = e.sesiones.find((x) => !x.id.endsWith("-x"));
assert.deepEqual(s.ejercicios.map((x) => x.series.map((y) => [y.peso, y.reps, y.rpe ?? null])), [[[82.5, 8, 9], [80, 9, 8]], [[65, 7, null]]]);
assert.ok(e.sesiones.every((x) => x.gimnasio === undefined), "las sesiones ya no llevan gimnasio");
assert.equal(e.rutinas[0].ejercicios.find((x) => x.ejercicioId === "remoconbarra").series, 1);
assert.equal(e.rutinas[0].ejercicios.find((x) => x.ejercicioId === "pressbanca").rpe, 8, "conserva el RPE objetivo");

assert.deepEqual(errores, [], "errores de consola: " + errores.join(" | "));
console.log(motor, "errores: ninguno");
await b.close(); srv.close();
