// Fase 6: Hoy con un botón principal que parte de la última vez, tarjeta de instalación en Safari, mapa
// corporal con su resumen en texto, teclado en hojas y alertas (Escape, foco atrapado y
// devuelto), movimiento reducido, resumen textual de las gráficas y temporizador accesible.
// Uso: node e2e/fase6.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const PUERTO = 8779;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const srv = await servir(PUERTO);
const b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, reducedMotion: "reduce" });
const p = await ctx.newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));
const ir = async (ruta, pestana) => { await p.evaluate(([r, t]) => window.__gym.nav.ir(r, { pestana: t }), [ruta, pestana]); await espera(900); };
const activo = () => p.evaluate(() => { const e = document.activeElement; return e ? (e.getAttribute("aria-label") || e.textContent || "").trim() : ""; });

await p.clock.install({ time: new Date("2026-11-16T10:00:00") });
await p.goto(`http://127.0.0.1:${PUERTO}/`);
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  const ej = (id, nombre, grupo) => ({ id, nombre, grupo, unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null });
  await s.guardarCatalogo([ej("pressbanca", "Press banca", "Pecho"), ej("remo", "Remo", "Espalda")]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 2 }, { ejercicioId: "remo", series: 2 }] }]);
  await s.guardarAjustes((a) => { for (let d = 1; d <= 7; d++) a.horario[d] = "Torso"; });
  for (const [f, kg] of [["2026-11-09", 80], ["2026-11-12", 82.5]])
    await s.guardarSesion({ id: f + "-x", rutina: "Torso", fecha: f, inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [
      { ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: kg, reps: 8, tipo: "normal", hecha: true, rpe: 8 }, { peso: kg, reps: 7, tipo: "normal", hecha: true }] },
      { ejercicioId: "remo", nombre: "Remo", tipo: "peso", series: [{ peso: 60, reps: 10, tipo: "normal", hecha: true }, { peso: 60, reps: 9, tipo: "normal", hecha: false }] }] });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(900);

paso("Safari sin instalar: la tarjeta de instalación aparece una vez");
const inst = p.locator("[aria-label='Instalar la app']");
await inst.waitFor({ timeout: 4000 });
assert.match(await inst.innerText(), /Añadir a pantalla de inicio/);
await inst.getByRole("button", { name: "Entendido" }).click(); await espera(500);
assert.equal(await inst.count(), 0);
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(900);
assert.equal(await inst.count(), 0, "no vuelve a salir");

paso("Hoy: un solo botón relleno y Empezar propone el objetivo a partir de la última sesión de la rutina");
const hoy = p.locator(".pestana.activa .pantalla:not([hidden])");
assert.equal(await hoy.locator(".btn:not(.texto):not(.gris):not(.suave)").count(), 1, "un único botón protagonista");
assert.match(await hoy.locator(".hoy-portada .meta").innerText(), /^Hace 4 días/);
await hoy.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(900);
const bor = (await estado()).borrador, en = manejar(p);
assert.equal(bor.rutina, "Torso");
assert.deepEqual(bor.ejercicios[0].series.map((s) => [s.peso, s.reps, s.hecha, s.rpe]), [["82,5", "9", false, undefined], ["82,5", "8", false, undefined]], "una repetición más con el mismo peso");
assert.equal(bor.ejercicios[1].series.length, 2, "las series de la rutina");

paso("descanso: se anuncia una vez y la cuenta no se lee cada segundo");
await p.evaluate(() => window.__gym.store.guardarAjustes((x) => { x.entreno.descanso = 90; }));
await en.pulsar(); await espera(500);
assert.match(await en.capa.locator(".pausa").innerText(), /^1:\d\d$/);
assert.match(await p.locator("[data-anuncio-descanso]").textContent(), /^Descanso de \d:\d\d$/);
assert.equal(await en.capa.locator(".pausa[aria-live], .pausa [aria-live]").count(), 0);

paso("modal de entreno: Escape minimiza y el foco no sale del modal con Tab");
for (let i = 0; i < 25; i++) { await p.keyboard.press("Tab"); assert.ok(await p.evaluate(() => !!document.activeElement.closest(".modal-completo")), "foco dentro del modal"); }
await p.keyboard.press("Escape"); await espera(600);
assert.equal(await p.locator(".modal-completo").count(), 0);
await p.evaluate(() => window.__gym.entreno.descartar()); await espera(400);

paso("panel: Escape lo cierra y el foco vuelve al botón que lo abrió");
const mas = p.getByRole("button", { name: "Apuntar peso" });
await mas.focus(); await p.keyboard.press("Enter"); await espera(700);
assert.equal(await p.locator(".panel").count(), 1);
assert.ok(await p.locator(".panel").getAttribute("aria-label"), "el panel tiene nombre");
for (let i = 0; i < 12; i++) { await p.keyboard.press("Tab"); assert.ok(await p.evaluate(() => !!document.activeElement.closest(".panel")), "foco dentro del panel"); }
await p.keyboard.press("Escape"); await espera(700);
assert.equal(await p.locator(".panel").count(), 0);
assert.equal(await activo(), "Apuntar peso");

paso("alerta: nombre, foco en la acción, Escape = Cancelar");
const r = p.evaluate(() => window.__gym.confirmar("¿Borrar la sesión?", "No se puede deshacer.", "Borrar", true));
await espera(500);
const al = p.getByRole("alertdialog", { name: "¿Borrar la sesión?" });
assert.equal(await al.count(), 1);
assert.equal(await activo(), "Borrar");
await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab");
assert.ok(await p.evaluate(() => !!document.activeElement.closest(".alerta-capa")));
await p.keyboard.press("Escape");
assert.equal(await r, false);

paso("movimiento reducido: duraciones a 0 y sin animaciones en bucle");
const mov = await p.evaluate(() => ({ dur: getComputedStyle(document.documentElement).getPropertyValue("--dur-2").trim(), btn: getComputedStyle(document.querySelector(".btn")).transitionDuration }));
assert.equal(mov.dur, "0ms"); assert.match(mov.btn, /^0s/);

paso("mapa corporal: la etiqueta dice los grupos y sus series");
await p.locator(".tabbar [data-tab=progreso]").click(); await espera(600);
await p.getByRole("radio", { name: "Músculos" }).click(); await espera(900);
assert.match(await p.locator(".pestana.activa .figura").getAttribute("aria-label"), /De más a menos: (Pecho|Espalda), \d+ series/);

paso("gráficas: resumen textual en la etiqueta");
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pressbanca")); await espera(1000);
assert.match(await p.locator('.pantalla[data-ruta^="ejercicio"] .grafica').first().getAttribute("aria-label"), /^1RM estimado por sesión.*\. Mínimo/);

await b.close(); srv.close();
assert.deepEqual(errores, [], "errores de consola");
console.log(motor + " errores: ninguno");
