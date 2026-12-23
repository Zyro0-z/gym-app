// Ningún guardado falla en silencio. Si iOS corta IndexedDB a media escritura, se repite solo; si de verdad no se puede guardar,
// la app avisa y lo que estabas haciendo sigue ahí para repetirlo. Uso: node e2e/guardar.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const srv = await servir(8790);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
const paso = (t) => console.log("·", t);
const espera = (ms = 500) => p.waitForTimeout(ms);

// Las próximas `veces` escrituras en `almacen` acaban como en Safari cuando iOS para el proceso que atiende IndexedDB: la
// transacción se deshace con UnknownError y la conexión se cierra
await p.addInitScript(() => {
  const abrir = IDBDatabase.prototype.transaction;
  window.corte = { almacen: null, veces: 0 };
  IDBDatabase.prototype.transaction = function (almacenes, modo) {
    const t = abrir.call(this, almacenes, modo);
    if (modo !== "readwrite" || ![].concat(almacenes).includes(window.corte.almacen) || window.corte.veces <= 0) return t;
    window.corte.veces--;
    Object.defineProperty(t, "error", { value: new DOMException("An internal error was encountered in the Indexed Database server", "UnknownError") });
    t.addEventListener("abort", () => setTimeout(() => { this.close(); this.dispatchEvent(new Event("close")); }));
    queueMicrotask(() => t.abort());
    return t;
  };
});
const cortar = (almacen, veces = 1e9) => p.evaluate((c) => { window.corte = c; }, { almacen, veces });
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));
/** Lo que hay de verdad en la base, leído con otra conexión. */
const enBase = (almacen, clave) => p.evaluate(([a, k]) => new Promise((ok, ko) => {
  const q = indexedDB.open("gymapp"); q.onerror = () => ko(q.error);
  q.onsuccess = () => { const s = q.result.transaction(a).objectStore(a), g = k ? s.get(k) : s.getAll(); g.onsuccess = () => { q.result.close(); ok(g.result); }; };
}), [almacen, clave]);
const alerta = p.locator(".alerta"), fin = p.locator(".modal-completo.fin"), panel = p.locator(".panel");
/** Sale el aviso; se acepta y todo vuelve a funcionar. */
const avisa = async (texto) => {
  await alerta.waitFor({ timeout: 5000 });
  assert.equal(await alerta.count(), 1, "un solo aviso");
  assert.match(await alerta.innerText(), texto);
  await cortar(null, 0);
  await alerta.getByRole("button", { name: "Aceptar" }).click(); await espera();
};
const abrir = async () => { await p.waitForFunction(() => window.__gym); await espera(); };

await p.goto("http://127.0.0.1:8790/"); await abrir();
await p.evaluate(async () => {
  const s = window.__gym.store;
  await s.guardarCatalogo([{ id: "press", nombre: "Press", grupo: "Pecho", rangoReps: { min: 6, max: 10 } }, { id: "remo", nombre: "Remo", grupo: "Espalda" }]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "press", series: 1 }, { ejercicioId: "remo", series: 1 }] }]);
  await s.guardarAjustes((a) => { a.entreno.descanso = 0; a.avisoCopia = { pospuestoHasta: "2030-01-01" }; });
});

paso("si iOS corta la base al pulsar «Terminar», se guarda al primer toque");
await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera(700);
await en.serie("60", "8"); await en.serie("50", "10"); await espera();
await cortar("sesiones", 1);
await en.terminar(); await fin.waitFor({ timeout: 5000 });
assert.equal(await alerta.count(), 0);
assert.equal((await enBase("sesiones")).length, 1);
assert.equal(await enBase("kv", "borrador"), null);
await fin.getByRole("button", { name: "Listo" }).click(); await espera();

paso("si no hay forma de guardar, «Terminar» avisa y el entreno sigue ahí");
await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera(700);
await en.serie("62,5", "8"); await espera();
await cortar("sesiones");
await en.terminar(); await avisa(/No se ha guardado/);
assert.equal((await enBase("sesiones")).length, 1);
assert.equal((await estado()).borrador.ejercicios[0].series[0].hecha, true);
await en.terminar(); await fin.waitFor({ timeout: 5000 });
assert.equal((await enBase("sesiones")).length, 2, "al repetir se guarda, y una sola vez");

paso("en el resumen: las horas y «Seguir entrenando» avisan y se pueden repetir");
await fin.locator(".pildora-horas").click(); await espera();
await p.getByLabel("Hora de inicio").fill("18:00"); await p.getByLabel("Hora de fin").fill("19:15");
await cortar("sesiones");
await panel.getByRole("button", { name: "Guardar" }).click(); await avisa(/No se ha guardado/);
assert.equal(await panel.count(), 1, "el panel sigue abierto con lo que habías puesto");
assert.equal(await p.getByLabel("Hora de inicio").inputValue(), "18:00");
await panel.getByRole("button", { name: "Guardar" }).click(); await espera();
assert.match(await fin.locator(".pildora-horas").innerText(), /18:00 – 19:15/);
await cortar("sesiones");
await fin.getByRole("button", { name: "Seguir entrenando" }).click(); await avisa(/No se ha guardado/);
assert.equal(await fin.count(), 1, "el resumen no se cierra");
await fin.getByRole("button", { name: "Seguir entrenando" }).click(); await espera(700);
assert.deepEqual([(await enBase("sesiones")).length, await en.titulo()], [1, "Remo"], "vuelve al entreno y la sesión se quita");
await en.serie("50", "10"); await en.terminar(); await fin.waitFor({ timeout: 5000 });
assert.equal((await enBase("sesiones")).length, 2, "y al terminar de nuevo no se duplica");
await fin.getByRole("button", { name: "Listo" }).click(); await espera();

paso("al editar una sesión, «Guardar» avisa y no pierde los cambios");
await p.evaluate(() => window.__gym.nav.ir("sesion/" + encodeURIComponent(window.__gym.store.estado.sesiones[0].id))); await espera(700);
await p.locator(".pestana.activa .barra-nav").getByRole("button", { name: "Opciones" }).click(); await p.getByRole("menuitem", { name: "Editar" }).click(); await espera(700);
await en.fila(1).click(); await en.serie(null, "9"); await espera();
await cortar("sesiones");
await en.terminar(); await avisa(/No se ha guardado/);
assert.equal((await en.filas())[0], "60 × 9");
await en.terminar(); await espera(700);
assert.equal((await enBase("sesiones")).find((s) => s.ejercicios[0].series[0].peso === 60).ejercicios[0].series[0].reps, 9);

paso("un ajuste que no se guarda avisa y el interruptor vuelve a su sitio");
await p.evaluate(() => window.__gym.nav.ir("apariencia")); await espera(700);
const haptica = p.getByRole("switch", { name: "Háptica" });
await cortar("kv");
await haptica.click(); await avisa(/No se ha guardado/);
assert.equal(await haptica.isChecked(), true);
await haptica.click(); await espera();
assert.equal((await enBase("kv", "ajustes")).apariencia.haptica, false);

paso("el entreno en curso no se pierde aunque la base no responda, y descartarlo tampoco");
await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera(700);
await cortar("kv");
await en.serie("65", "6"); await espera();
assert.equal(await alerta.count(), 0, "nada que avisar: queda en la réplica");
await p.getByLabel("Minimizar").click(); await espera(700);
await p.evaluate(() => document.querySelector(".barra-entreno").click()); await espera(700);
assert.equal(await en.capa.locator(".en-serie.hecha").count() + (await en.titulo() === "Remo" ? 1 : 0), 1, "minimizar y volver");
await recargar(p); await abrir();
assert.equal((await estado()).borrador.ejercicios[0].series[0].hecha, true, "y cerrar la app");
await cortar("kv");
await en.capa.getByRole("button", { name: "Descartar" }).click(); await p.locator(".alerta").getByRole("button", { name: "Descartar" }).click(); await espera(700);
await recargar(p); await abrir();
assert.equal((await estado()).borrador, null, "lo descartado no revive");

assert.deepEqual(errores, []);
await b.close(); srv.close();
console.log("OK guardar", motor);
