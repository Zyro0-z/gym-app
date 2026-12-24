// Interfaz: Progreso a inicio de semana, botón de volver sin truncar y theme-color en vivo. Uso: node e2e/interfaz.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const srv = await servir(8774);
const b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
const p = await ctx.newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
// Lunes 16 de noviembre de 2026, 10:00 (hora local del navegador)
await p.clock.install({ time: new Date(2026, 10, 16, 10, 0) });
await p.goto("http://127.0.0.1:8774/");
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  await s.guardarCatalogo([{ id: "pressbanca", nombre: "Press banca", grupo: "Pecho", unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null }]);
  for (const f of ["2026-11-09", "2026-11-11", "2026-11-13"])
    await s.guardarSesion({ id: f + "-x", rutina: null, fecha: f, inicio: "18:00", fin: "19:00", duracion: 60,
      ejercicios: [{ ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: 60, reps: 8, tipo: "normal", hecha: true }] }] });
  await s.guardarAjustes((a) => { a.objetivos.seriesSemana = [{ grupo: "Pecho", min: 10, max: 20 }]; });
  await s.analisisFresco();
});

paso("Progreso: los apartados se eligen arriba, siguen a mano al bajar y se recuerda el último");
await p.locator(".tabbar [data-tab=progreso]").click(); await p.waitForTimeout(500);
const progreso = p.locator(".pestana.activa .pantalla:not([hidden])"), apartado = (name) => progreso.getByRole("radio", { name });
assert.match(await progreso.innerText(), /Últimos 30 días[\s\S]*Todos los ejercicios/);
assert.equal(await progreso.locator(".series-grupos").count(), 0, "los músculos van en su apartado");
await apartado("Peso").click(); await p.waitForTimeout(300);
assert.match(await progreso.innerText(), /Apuntar peso/);
await apartado("Músculos").click(); await p.waitForTimeout(300);
await progreso.locator(".scroll").evaluate((e) => { e.scrollTop = 9999; }); await p.waitForTimeout(200);
assert.ok(await apartado("Ejercicios").evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "los apartados no se van al bajar");
await recargar(p); await p.waitForFunction(() => window.__gym); await p.waitForTimeout(500);
await p.locator(".tabbar [data-tab=progreso]").click(); await p.waitForTimeout(500);
assert.equal(await apartado("Músculos").getAttribute("aria-checked"), "true");

paso("lunes sin series: Progreso enseña la semana cerrada, y con las flechas se llega a la de ahora");
const bloque = p.locator(".pestana.activa .bloque", { has: p.locator(".series-grupos") });
assert.match(await bloque.innerText(), /Semana del 9[\s\S]*Falta pecho/);
assert.match(await bloque.getByRole("button", { name: /^Pecho: 3 series/ }).getAttribute("aria-label"), /objetivo de 10 a 20/);
await bloque.getByRole("button", { name: "Semana siguiente" }).click(); await p.waitForTimeout(300);
assert.match(await bloque.innerText(), /Esta semana[\s\S]*Sin entrenos/, "sin reprochar lo que aún no toca");
assert.equal(await bloque.getByRole("button", { name: "Semana siguiente" }).isDisabled(), true);
assert.ok(!/−100|-100/.test(await p.locator(".pestana.activa .pantalla:not([hidden])").innerText()), "sin −100 %");

paso("botón de volver: solo el chevrón, con el nombre completo para lectores");
await p.evaluate(() => window.__gym.nav.ir("ejercicio/pressbanca")); await p.waitForTimeout(600);
const atras = p.locator(".pestana.activa .pantalla:not([hidden]) .btn-atras");
assert.equal((await atras.innerText()).trim(), "", "sin texto truncado");
assert.equal(await atras.getAttribute("aria-label"), "Volver a Progreso");
const caja = await atras.boundingBox();
assert.ok(caja.width >= 44 && caja.height >= 44, "zona táctil de 44 × 44");

paso("theme-color sigue al tema sin recargar");
const color = () => p.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
assert.equal(await color(), "#F4F5F8");
await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200);
assert.equal(await color(), "#08090C", "cambio del sistema con tema automático");
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = "claro"; }, { analitico: false })); await p.waitForTimeout(200);
assert.equal(await color(), "#F4F5F8", "tema manual claro");
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = "oscuro"; }, { analitico: false })); await p.waitForTimeout(200);
assert.equal(await color(), "#08090C", "tema manual oscuro");
for (const [tono, fondo] of [["niebla", "#E3E7EC"]]) {
  await p.evaluate((t) => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = t; }, { analitico: false }), tono); await p.waitForTimeout(200);
  assert.equal(await color(), fondo, "theme-color del tono " + tono);
  const r = await p.evaluate(() => ({ theme: document.documentElement.dataset.theme, tono: document.documentElement.dataset.tono, bg: getComputedStyle(document.body).backgroundColor }));
  assert.equal(r.theme, "light", tono + " es un tema claro"); assert.equal(r.tono, tono);
  await recargar(p); await p.waitForFunction(() => window.__gym);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.tono), tono, tono + " persiste al recargar");
  assert.equal(await color(), fondo, "theme-color de " + tono + " antes del primer pintado");
}
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = "claro"; }, { analitico: false })); await p.waitForTimeout(200);
assert.equal(await p.evaluate(() => document.documentElement.dataset.tono), undefined, "volver a claro quita el tono");
assert.equal(await p.evaluate(() => document.querySelectorAll('meta[name="theme-color"]').length), 1, "una sola etiqueta theme-color");
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = "piedra"; }, { analitico: false })); await p.waitForTimeout(200);
assert.equal(await p.evaluate(() => document.documentElement.dataset.tono), "niebla", "el antiguo Piedra pasa a Niebla");
await p.evaluate(() => window.__gym.store.guardarAjustes((a) => { a.apariencia.tema = "claro"; }, { analitico: false })); await p.waitForTimeout(200);
assert.equal(await color(), "#F4F5F8");

paso("un aviso que se está yendo no salta al abrir el entreno");
const salto = await p.evaluate(async () => {
  const g = window.__gym, cuadros = async (n) => { while (n--) await new Promise(requestAnimationFrame); };
  await g.store.guardarRutinas([{ id: "r-pecho", nombre: "Pecho", ejercicios: [{ ejercicioId: "pressbanca", series: 3 }] }]);
  g.toast("Copia exportada"); await cuadros(3);
  const aviso = document.querySelector(".toast"), alto = () => Math.round(aviso.getBoundingClientRect().y), antes = alto();
  aviso.classList.remove("visible"); await cuadros(1);
  await g.entreno.empezar("Pecho"); await cuadros(1);
  return alto() - antes;
});
assert.ok(salto >= 0 && salto <= 12, "solo baja lo que baja siempre al irse, y se ha movido " + salto + " px");

console.log(motor, "errores:", errores.length ? errores : "ninguno");
await b.close(); srv.close();
process.exit(errores.length ? 1 : 0);
