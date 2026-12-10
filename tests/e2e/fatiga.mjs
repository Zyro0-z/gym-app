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

paso("señal del día: serie top un 5 % por encima de lo esperado propone los back-offs de hoy");
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.bloques = []; a.avisoFatiga = { pospuestoHasta: "2026-12-20" }; }));
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);
await p.getByRole("button", { name: /Empezar/ }).first().click(); await espera(600);
if (await p.locator(".hoja").count()) { await p.locator(".hoja .celda", { hasText: "Torso" }).click(); await espera(800); }
const press = p.locator(".modal-completo .ej").nth(0);
await press.getByLabel("Repeticiones de la serie 1").fill("4");
await press.getByLabel("Peso de la serie 1").fill("115");
await press.locator(".serie .check").first().click(); await espera(300);
await press.locator(".serie .rpe-serie").first().click(); await espera(200);
await press.locator(".tira-rpe:not([hidden]) .chip-rpe", { hasText: /^8$/ }).click(); await espera(500);
const chip = press.locator(".chip-sugerencia", { hasText: "Serie top" });
assert.equal(await chip.count(), 1);
assert.match(await chip.innerText(), /\+\d+ %/);
await chip.click(); await espera(400);
const ser = (await estado()).borrador.ejercicios[0].series;
assert.ok(Number(String(ser[1].peso).replace(",", ".")) > 0 && Number(String(ser[1].peso).replace(",", ".")) < 115, "back-off por debajo del top");

assert.deepEqual(errores, []);
await b.close(); srv.close();
console.log("OK fatiga");
