// Recorre todas las pantallas con datos (el conjunto sintético), hace
// capturas para el bucle visual y falla si hay errores de consola o textos rotos. Uso:
//   node e2e/capturas.mjs <carpeta> [chromium|webkit] [pantallas separadas por comas] [solo390]
import { chromium, webkit } from "playwright";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { servir } from "../serve.mjs";
import { manejar } from "../manejo.mjs";
import { crearCopia } from "../../src/data/modelo.js";

const dir = process.argv[2] || "shots", motor = process.argv[3] || "chromium", nav = { chromium, webkit }[motor];
const solo = process.argv[4] && process.argv[4] !== "-" ? process.argv[4].split(",") : null;
const tamanos = process.argv[5] ? [[390, 844]] : [[390, 844], [430, 932]];
mkdirSync(dir, { recursive: true });
const datos = JSON.stringify(crearCopia(JSON.parse(readFileSync(new URL("../../tests/golden/modelo-sintetico.json", import.meta.url), "utf8")), "2026-11-15T12:00:00.000Z"));
const srv = await servir(8767);
const b = await nav.launch();
let fallos = 0;
const MALOS = ["NaN", "undefined", "[object", "Infinity", "null"];

for (const [w, hh] of tamanos) for (const tema of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: w, height: hh }, deviceScaleFactor: 2, colorScheme: tema, hasTouch: true, isMobile: motor === "chromium" });
  const p = await ctx.newPage(); const errores = [];
  p.on("pageerror", (e) => errores.push(e.message + " " + (e.stack || "").split("\n")[1]));
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  await p.goto("http://127.0.0.1:8767/");
  await p.waitForFunction(() => window.__gym);
  if (datos) await p.evaluate(async (t) => { const g = window.__gym; await g.store.importar(g.store.leerCopia(t)); }, datos);
  await p.waitForTimeout(400);
  const pref = `${dir}/${w}-${tema}-`;
  const revisar = async (n) => {
    const t = await p.evaluate(() => [...document.querySelectorAll(".pestana.activa .pantalla:not([hidden]), .hoja, .modal-completo, .barra-entreno")].map((x) => x.innerText).join("\n"));
    for (const m of MALOS) if (new RegExp("(^|[^\\p{L}])" + m.replace("[", "\\[") + "($|[^\\p{L}])", "u").test(t)) errores.push(n + ": texto con «" + m + "»");
  };
  const foto = async (n, scroll = 1) => {
    await p.waitForTimeout(450);
    await revisar(n);
    if (solo && !solo.some((s) => n.startsWith(s))) return;
    for (let i = 0; i < scroll; i++) {
      await p.screenshot({ path: pref + n + (i ? "-" + (i + 1) : "") + ".png" });
      const sigue = await p.evaluate(() => { const s = [...document.querySelectorAll(".pestana.activa .pantalla:not([hidden]) .scroll")].pop(); if (!s || s.scrollTop + s.clientHeight >= s.scrollHeight - 4) return false; s.scrollBy(0, s.clientHeight - 140); return true; });
      if (!sigue) break;
      await p.waitForTimeout(250);
    }
  };
  const ir = (r, pestana) => p.evaluate(([r, pestana]) => window.__gym.nav.ir(r, pestana ? { pestana } : {}), [r, pestana]);
  const tab = async (id) => { await p.locator(`.tabbar [data-tab=${id}]`).click(); await p.waitForTimeout(350); };
  const ids = await p.evaluate(() => {
    const g = window.__gym, A = g.store.analisis(), e = g.store.estado;
    return { ej: A.ejercicios[0] && A.ejercicios[0].k, ses: e.sesiones[0] && e.sesiones[0].id, rut: e.rutinas[0] && e.rutinas[0].id, cat: e.catalogo[0] && e.catalogo[0].id, grupo: e.ajustes.grupos[0].nombre };
  });

  const abrir = async (n, ruta, pestana, scroll = 2) => { await tab(pestana); await tab(pestana); await ir(ruta); await foto(n, scroll); };
  await foto("01-hoy", 2);
  await p.locator(".hoy-portada").click(); await foto("01-hoy-ejercicios"); await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  await p.getByRole("button", { name: "Otra rutina" }).click(); await foto("01-hoy-rutinas"); await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  await tab("progreso");
  for (const [i, nombre] of ["Ejercicios", "Músculos", "Peso"].entries()) { await p.getByRole("radio", { name: nombre, exact: true }).click(); await foto("02-progreso-" + (i + 1), 2); }
  if (ids.ej) await abrir("03-ejercicio", "ejercicio/" + encodeURIComponent(ids.ej), "progreso", 3);
  await abrir("04-grupo", "grupo/" + encodeURIComponent(ids.grupo), "progreso");
  await abrir("05-musculos", "musculos", "progreso");
  await tab("historial"); await foto("06-historial", 2);
  if (ids.ses) await abrir("07-sesion", "sesion/" + encodeURIComponent(ids.ses), "historial");
  for (const [n, r] of [["08-ajustes", "ajustes"], ["08-pesajes", "pesajes"], ["09-rutinas", "rutinas"], ["10-rutina", ids.rut && "rutina/" + encodeURIComponent(ids.rut)], ["11-horario", "horario"], ["12-ejercicios", "ejercicios"],
    ["13-ejercicio-cat", ids.cat && "ejercicioCat/" + encodeURIComponent(ids.cat)], ["14-entrenamiento", "entrenamiento"], ["15-objetivos", "objetivos"], ["16-cuerpo", "cuerpo"],
    ["17-bloques", "bloques"], ["18-bloque", "bloque/+"], ["19-grupos", "grupos"], ["20-apariencia", "apariencia"], ["21-datos", "datos"], ["22-calidad", "calidad"], ["23-avanzado", "avanzado"]]) {
    if (r) await abrir(n, r, "hoy");
  }
  // Entrenamiento: empezar con la primera rutina, marcar una serie, teclado, corregirla, minimizar y terminar
  await tab("hoy");
  await p.evaluate(async (rut) => { const g = window.__gym; const r = g.store.estado.rutinas.find((x) => x.id === rut); await g.entreno.empezar(r ? r.nombre : null); }, ids.rut);
  await p.waitForTimeout(700); await foto("24-entreno");
  const en = manejar(p);
  await en.pulsar(); await foto("25-entreno-hecha");
  await en.campo("Peso").or(en.campo("Repeticiones")).first().click(); await foto("26-entreno-teclado"); await p.keyboard.press("Escape");
  await en.fila(1).click(); await foto("26-entreno-corregir"); await en.pulsar();
  await p.locator(".modal-completo [aria-label=Minimizar]").click(); await tab("historial"); await foto("27-barra-entreno");
  await p.locator(".barra-entreno").click(); await p.waitForTimeout(600);
  await en.terminar(); await foto("28-terminar");
  await p.locator(".modal-completo.fin").getByRole("button", { name: "Listo" }).click();
  console.log(w, tema, "errores:", errores.length ? errores : "ninguno");
  fallos += errores.length;
  await ctx.close();
}
await b.close(); srv.close();
process.exit(fallos ? 1 : 0);
