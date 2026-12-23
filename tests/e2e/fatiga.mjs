// Serie top: señal del día tras el top set y aviso de fatiga acumulada con descarga reactiva.
// Uso: node e2e/fatiga.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8811;
const srv = await servir(PUERTO);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));

await p.clock.install({ time: new Date(2026, 11, 8, 18, 0) });
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  await s.guardarCatalogo([{ id: "pressbanca", nombre: "Press banca", grupo: "Pecho", unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 4, max: 4 }, top: true, estandar: null }]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 3, rpe: 9 }] }]);
  const pesos = [115, 115, 115, 115, 110, 107.5], dias = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"];
  for (let i = 0; i < dias.length; i++)
    await s.guardarSesion({ id: dias[i] + "-x", rutina: "Torso", fecha: dias[i], inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
      { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: pesos[i], reps: 4, rpe: 9, tipo: "normal", hecha: true }, { peso: pesos[i] - 5, reps: 4, rpe: 8, tipo: "normal", hecha: true }] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(900);

paso("Hoy avisa de fatiga acumulada y propone una descarga de 7 días");
const aviso = p.locator(".tira-aviso", { hasText: "Fatiga acumulada" });
assert.equal(await aviso.count(), 1);
await aviso.click(); await espera(400);
await p.getByRole("button", { name: "Descarga 7 días" }).click(); await espera(800);
const bl = (await estado()).ajustes.bloques;
assert.deepEqual(bl.map((x) => [x.tipo, x.inicio, x.fin]), [["deload", "2026-12-08", "2026-12-14"]]);
assert.equal(await aviso.count(), 0, "con la descarga en curso el aviso desaparece");

paso("en descarga el entreno propone el mismo peso y el mínimo del rango");
await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera(900);
assert.deepEqual((await estado()).borrador.ejercicios[0].series.map((s) => [s.peso, s.reps])[0], ["107,5", "4"]);
assert.match(await p.locator(".modal-completo .en-meta").innerText(), /Descarga/);

assert.deepEqual(errores, []);
await b.close(); srv.close();
console.log("OK fatiga");
