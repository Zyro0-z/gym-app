// Ejercicios de solo repeticiones: sin campo de peso en el entreno y guardados con tipo «reps».
// Uso: node e2e/solo-reps.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8794;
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

await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, tipoAncla) => ({ id, nombre, grupo, unilateral: false, tipoAncla, tipoMaterial: null, incremento: null, rangoReps: null, top: false, estandar: null });
  await s.guardarCatalogo([ej("pressbanca", "Press banca", "Pecho", "peso"), ej("flexiones", "Flexiones", "Pecho", "reps"), ej("fondosbanco", "Fondos en banco", "Tríceps", "reps")]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 1 }, { ejercicioId: "flexiones", series: 2 }] }]);
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

paso("con peso, dos campos; de solo repeticiones, uno");
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
assert.equal(await en.campo("Peso").count(), 1);
await en.irA("Flexiones"); await espera(500);
assert.equal(await en.campo("Peso").count(), 0);
assert.equal(await en.campo("Repeticiones").count(), 1);
assert.deepEqual(await en.filas(), ["10 reps", "10 reps"]);
assert.equal((await estado()).borrador.ejercicios[1].tipo, "reps");

paso("marcar series sin peso");
await en.serie(null, "15"); await espera(300);
assert.equal(await en.capa.locator(".en-serie.hecha").count(), 1, "se marca sin pedir peso");
assert.equal((await en.filas())[0], "15 reps");

paso("añadir un ejercicio de solo repeticiones a mitad de sesión: espera en la lista");
await en.capa.getByRole("button", { name: "Ejercicio", exact: true }).click(); await espera(600);
await p.locator(".hoja .celda", { hasText: "Fondos en banco" }).first().click(); await espera(700);
assert.equal((await estado()).borrador.ejercicios[2].tipo, "reps");
assert.equal(await en.titulo(), "Flexiones", "el que tenías a medias sigue a la vista");
await en.capa.locator(".en-luego button", { hasText: "Fondos en banco" }).click(); await espera(500);
assert.equal(await en.titulo(), "Fondos en banco");
assert.equal(await en.campo("Peso").count(), 0);

paso("guardar: tipo «reps» y sin kilos en ninguna parte");
await en.terminar(); await espera(900);
const s = (await estado()).sesiones[0];
assert.deepEqual([s.ejercicios.length, s.ejercicios[0].tipo, s.ejercicios[0].series[0].reps, s.ejercicios[0].series[0].peso], [1, "reps", 15, 0]);
const fin = await p.locator(".modal-completo.fin").innerText();
assert.match(fin, /1 serie/); assert.match(fin, /15 reps/); assert.doesNotMatch(fin, /kg/);

assert.deepEqual(errores, [], "errores de consola: " + errores.join(" | "));
console.log(motor, "errores: ninguno");
await b.close(); srv.close();
