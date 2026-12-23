// Datos que el entreno guarda o conserva y dónde se ven después: RPE, superseries y notas en Historial, 1RM ajustado por
// RPE en el ejercicio, calculadora de discos y copia exportada.
// Uso: node e2e/fase3.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8776;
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
  for (const [f, extra] of [["2026-11-09", {}], ["2026-11-12", { grupoId: "g1" }]])
    await s.guardarSesion({ id: f + "-x", rutina: "Torso", fecha: f, inicio: "18:00", fin: "19:00", duracion: 60, nota: extra.grupoId ? "Buen día; hombro bien" : undefined, ejercicios: [
      { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", ...extra, series: [{ peso: 80, reps: 10, tipo: "normal", hecha: true }, { peso: 80, reps: 10, tipo: "normal", hecha: true }] },
      { ejercicioId: "remoconbarra", nombre: "Remo con barra", tipo: "peso", ...extra, series: [{ peso: 60, reps: 8, tipo: "normal", hecha: true }] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

paso("apuntar RPE con medios puntos");
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
await en.serie("82,5", "7"); await espera(300);
await en.fila(1).click(); await espera(200);
await en.capa.getByRole("radio", { name: "8,5", exact: true }).click(); await en.pulsar(); await espera(300);

paso("calculadora de discos");
await en.menu("Discos"); await espera(600);
const discos = () => p.locator(".hoja").innerText();
await p.getByLabel("Peso total en kg").fill("100"); await espera(200);
assert.match(await discos(), /25 kg\s*× 1/); assert.match(await discos(), /15 kg\s*× 1/);
await p.getByLabel("Peso total en kg").fill("100,4"); await espera(200);
assert.match(await discos(), /llegas a 100 kg; faltan 0,4 kg/);
await p.getByLabel("Peso total en kg").fill("10"); await espera(200);
assert.match(await discos(), /menor que la barra/);
await textoMalo();
await p.locator(".hoja .btn-barra", { hasText: "Cerrar" }).click(); await espera(500);

paso("terminar: números de verdad y sin campos vacíos");
await en.irA("Remo con barra"); await espera(500);
await en.serie("62,5", "8"); await espera(300);
await en.terminar(); await espera(1000);
await p.getByRole("button", { name: "Listo" }).click(); await espera(500);
let e = await estado();
const ses = e.sesiones.find((s) => !s.id.endsWith("-x"));
assert.ok(ses, "sesión guardada");
assert.deepEqual(ses.ejercicios.map((x) => x.series.map((s) => [s.peso, s.reps, s.rpe])), [[[82.5, 7, 8.5]], [[62.5, 8, undefined]]]);
assert.ok(!("rpe" in ses.ejercicios[1].series[0]), "sin RPE no se guarda el campo");
assert.ok(!("nota" in ses) && !("grupoId" in ses.ejercicios[0]) && !("meta" in ses.ejercicios[0].series[0]));

paso("Historial: RPE y cambios frente a la vez anterior; en las antiguas, superserie y nota");
const vista = () => p.evaluate(() => window.__gym.nav.pantalla.el.innerText);
await p.evaluate((id) => window.__gym.nav.ir("sesion/" + encodeURIComponent(id)), ses.id); await espera(900);
let txt = await vista();
assert.match(txt, /82,5 × 7\s*@8,5 \+2,5 kg/);
await p.evaluate(() => window.__gym.nav.ir("sesion/2026-11-12-x")); await espera(900);
txt = await vista();
assert.match(txt, /Superserie con Remo con barra/); assert.match(txt, /Buen día; hombro bien/);
await textoMalo();

paso("editar una sesión antigua conserva la nota y la superserie");
await p.locator(".pestana.activa .pantalla:not([hidden]) .barra-nav").getByRole("button", { name: "Opciones" }).click();
await p.getByRole("menuitem", { name: "Editar" }).click(); await espera(700);
await en.fila(1).click(); await en.serie(null, "11"); await espera(200);
await en.terminar(); await espera(900);
e = await estado();
const antigua = e.sesiones.find((s) => s.id === "2026-11-12-x");
assert.equal(antigua.nota, "Buen día; hombro bien"); assert.equal(antigua.ejercicios[0].series[0].reps, 11);
assert.ok(antigua.ejercicios[0].grupoId && antigua.ejercicios[0].grupoId === antigua.ejercicios[1].grupoId);

paso("ejercicio: la mejor marca y las sesiones");
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pressbanca")); await espera(1200);
txt = await vista();
assert.match(txt, /Press banca/); assert.match(txt, /82,5/);
await textoMalo();

paso("la copia exportada es la versión 3 (esquema 4) y conserva RPE, superserie y nota");
const copia = await p.evaluate(async () => { const m = await import("/src/data/modelo.js"); const c = m.crearCopia(window.__gym.store.estado); const r = m.leerCopia(JSON.stringify(c)); return { version: c.version, esquema: c.esquema, ses: r.sesiones }; });
assert.equal(copia.version, 3); assert.equal(copia.esquema, 4);
assert.equal(copia.ses.find((s) => s.id === ses.id).ejercicios[0].series[0].rpe, 8.5);
assert.deepEqual([copia.ses.find((s) => s.id === "2026-11-12-x").nota, copia.ses.find((s) => s.id === "2026-11-12-x").ejercicios[0].grupoId], ["Buen día; hombro bien", "g1"]);

await b.close(); srv.close();
assert.deepEqual(errores, [], "errores de consola");
console.log(motor + " errores: ninguno");
