// Hora de cada serie y descanso real: al marcar y desmarcar, en el resumen, en Historial y al editar la sesión.
// Uso: node e2e/descansos.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8804;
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
const marcar = async (...cuando) => { await alas(...cuando); await en.pulsar(); await espera(250); };

await alas(18, 23, 45);
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo, unilateral) => ({ id, nombre, grupo, unilateral, tipoAncla: "peso", tipoMaterial: "mancuerna", incremento: null, rangoReps: { min: 8, max: 12 }, top: false, estandar: null });
  await s.guardarCatalogo([ej("press", "Press inclinado", "Pecho", false), ej("curl", "Curl a un brazo", "Bíceps", true)]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "press", series: 3 }, { ejercicioId: "curl", series: 2 }] }]);
  const ser = (peso, reps) => ({ peso, reps, tipo: "normal", hecha: true });
  await s.guardarSesion({ id: "2026-11-11-x", rutina: "Torso", fecha: "2026-11-11", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
    { ejercicioId: "press", nombre: "Press inclinado", tipo: "peso", series: [ser(30, 9), ser(30, 9), ser(30, 9)] },
    { ejercicioId: "curl", nombre: "Curl a un brazo", tipo: "peso", series: [ser(12, 9), ser(12, 9)] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
const horas = async () => (await estado()).borrador.ejercicios.map((e) => e.series.map((s) => s.hora ?? null));

paso("cada serie guarda la hora en que se marca; desmarcarla la borra y corregirla no la cambia");
await marcar(18, 23, 50, 7);
await marcar(18, 23, 50, 40);
assert.deepEqual(await horas(), [["23:50:07", "23:50:40", null], [null, null]]);
await en.fila(2).click(); await espera(200);
await en.capa.getByRole("button", { name: "Desmarcar la serie" }).click(); await espera(250);
assert.deepEqual(await horas(), [["23:50:07", null, null], [null, null]]);
await marcar(18, 23, 53, 7);
await alas(18, 23, 54); await en.fila(1).click(); await en.serie(null, "11"); await espera(250);
assert.deepEqual(await horas(), [["23:50:07", "23:53:07", null], [null, null]]);

paso("sobrevive a cerrar la app a medias y a pasar de la medianoche");
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(900);
await marcar(18, 23, 56, 37); await espera(500);
assert.equal(await en.titulo(), "Curl a un brazo");
await marcar(19, 0, 2, 37);
await marcar(19, 0, 5, 7);
assert.deepEqual(await horas(), [["23:50:07", "23:53:07", "23:56:37"], ["00:02:37", "00:05:07"]]);

paso("el resumen da el descanso medio de cada ejercicio");
await en.terminar(); await espera(1000);
const fin = p.locator(".modal-completo.fin"), filas = await fin.locator(".fila-fin").allInnerTexts();
// Press: 180 − 10 × 3 y 210 − 10 × 3 · Curl: 150 − 10 × 3 × 2 lados
assert.match(filas[0], /^Press inclinado\s+30 × 11\s+2:45\s/);
assert.match(filas[1], /^Curl a un brazo\s+12 × 10\s+1:30\s/);
assert.equal(await fin.getByRole("img", { name: "Descanso" }).count(), 2);
await textoMalo();
await fin.getByRole("button", { name: "Listo" }).click(); await espera(600);

paso("Historial: lo que descansaste entre cada dos series y al cambiar de ejercicio");
const id = (await estado()).sesiones.find((s) => s.id !== "2026-11-11-x").id;
const abrir = async (x) => { await p.evaluate((y) => window.__gym.nav.ir("sesion/" + encodeURIComponent(y), { pestana: "historial" }), x); await espera(900); };
const sesion = p.locator(".pestana.activa .pantalla:not([hidden]) .sesion");
await abrir(id);
assert.match(await sesion.innerText(), /Descanso 2:20 · entre ejercicios 5:00/);
const entre = () => sesion.locator(".ses-ej").evaluateAll((l) => l.map((e) => [...e.querySelectorAll(".s")].map((s) => s.innerText.replace(/\s*Descanso\s*/, " | ").trim())));
assert.deepEqual(await entre(), [["30 × 11 | 2:30", "30 × 10 | 3:00", "30 × 10"], ["12 × 10 | 1:30", "12 × 10"]]);
await textoMalo();

paso("editar la sesión conserva las horas, y lo que se añade no lleva");
await p.locator(".pestana.activa .barra-nav").getByRole("button", { name: "Opciones" }).click(); await p.getByRole("menuitem", { name: "Editar" }).click(); await espera(700);
await en.fila(2).click(); await en.serie(null, "9"); await espera(200);
await en.capa.getByRole("button", { name: "Serie", exact: true }).click(); await espera(200);
await en.pulsar(); await espera(200);
await en.terminar(); await espera(900);
const s = (await estado()).sesiones.find((x) => x.id === id);
assert.deepEqual(s.ejercicios.map((e) => e.series.map((x) => [x.reps, x.hora ?? null])), [[[11, "23:50:07"], [9, "23:53:07"], [10, "23:56:37"], [10, null]], [[10, "00:02:37"], [10, "00:05:07"]]]);

paso("una sesión de antes, sin horas, se ve como siempre");
await abrir("2026-11-11-x");
assert.ok(!/Descanso/.test(await sesion.innerText()));
assert.deepEqual((await entre())[0], ["30 × 9", "30 × 9", "30 × 9"]);

assert.deepEqual(errores, [], "errores de consola: " + errores.join(" | "));
console.log(motor, "errores: ninguno");
await b.close(); srv.close();
