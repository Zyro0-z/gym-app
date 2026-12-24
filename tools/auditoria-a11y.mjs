// Auditoría automática de accesibilidad (Fase 6.7). Recorre todas las pantallas y estados (hojas,
// alertas, entrenamiento con descanso) en claro y oscuro y comprueba, con los estilos resueltos:
//   · contraste: texto 4,5:1 (3:1 si es grande) y controles/gráficos 3:1
//   · objetivo táctil ≥ 44×44 px (cuenta la zona ampliada con ::before/::after)
//   · nombre accesible en botones, campos, interruptores, imágenes (árbol de accesibilidad, Chromium)
//   · orden de foco lógico (en orden visual y atrapado en hojas y alertas) y foco visible
//   · roles y aria-live: temporizador de descanso, avisos (toast), hojas y alertas
//   · cero saltos de layout (layout-shift sin interacción) y textos sin «NaN/undefined/[object»
// y, con texto grande (Dynamic Type de accesibilidad, 28 px de cuerpo), que nada se corta, se
// solapa ni desborda en horizontal.
// Uso: node tools/auditoria-a11y.mjs [chromium|webkit] [--fotos carpeta] [--solo grande|normal] [--parte 1/4]
// (--parte reparte las pasadas para lanzar varias a la vez)
// Sale con código 1 si hay incumplimientos. Datos: los sintéticos del golden master.
import { chromium, webkit } from "playwright";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { servir } from "../tests/serve.mjs";
import { manejar } from "../tests/manejo.mjs";
import { crearCopia } from "../src/data/modelo.js";
import { instalar, auditarVista, auditarGrande, focoActual, focoAlPrincipio, ROLES_CON_NOMBRE } from "./a11y-pagina.mjs";

const args = process.argv.slice(2);
const motor = args.find((a) => a === "chromium" || a === "webkit") || "chromium";
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const fotos = opt("--fotos"), solo = opt("--solo");
if (fotos) mkdirSync(fotos, { recursive: true });
const modelo = JSON.parse(readFileSync(new URL("../tests/golden/modelo-sintetico.json", import.meta.url), "utf8"));
// Con la hora de cada serie (una cada tres minutos), para que la sesión enseñe también los descansos
for (const s of modelo.sesiones) { let min = 0; for (const e of s.ejercicios) for (const x of e.series) x.hora = "18:" + String(min += 3).padStart(2, "0") + ":00"; }
const HOY = "2026-11-15T12:00:00.000Z", datos = JSON.stringify(crearCopia(modelo, HOY));   // la última sesión es de dos días antes
const PUERTO = 8791;
const srv = await servir(PUERTO);
const nav = { chromium, webkit }[motor];
const b = await nav.launch();
const fallos = new Map(), avisos = new Map();
const cuenta = { pantallas: 0, focos: 0, nodos: 0 };
const anotar = (mapa, pantalla, x) => { const k = x.tipo + "|" + x.donde + "|" + (x.texto || ""); if (!mapa.has(k)) mapa.set(k, { ...x, pantallas: [] }); const e = mapa.get(k); if (!e.pantallas.includes(pantalla)) e.pantallas.push(pantalla); };

/** Pasos del recorrido: [nombre, abrir(p, g)] con g = utilidades. Los estados con capas al final. */
function recorrido(ids) {
  const P = [["hoy", (g) => g.tab("hoy")]];
  const apartado = (nombre) => async (g) => { await g.tab("progreso"); await g.p.getByRole("radio", { name: nombre, exact: true }).click(); await g.espera(500); };
  P.push(["progreso", apartado("Ejercicios")], ["progreso-musculos", apartado("Músculos")], ["progreso-peso", apartado("Peso")], ["historial", (g) => g.tab("historial")]);
  const rutas = [["ejercicio", ids.ej && "ejercicio/" + encodeURIComponent(ids.ej), "progreso"], ["grupo", "grupo/" + encodeURIComponent(ids.grupo), "progreso"], ["musculos", "musculos", "progreso"], ["marcas", "marcas", "progreso"], ["ajustes", "ajustes", "hoy"], ["pesajes", "pesajes", "hoy"],
    ["sesion", ids.ses && "sesion/" + encodeURIComponent(ids.ses), "historial"], ["rutinas", "rutinas", "hoy"], ["rutina", ids.rut && "rutina/" + encodeURIComponent(ids.rut), "hoy"],
    ["horario", "horario", "hoy"], ["ejercicios", "ejercicios", "hoy"], ["ejercicio-cat", ids.cat && "ejercicioCat/" + encodeURIComponent(ids.cat), "hoy"],
    ["entrenamiento", "entrenamiento", "hoy"], ["objetivos", "objetivos", "hoy"], ["cuerpo", "cuerpo", "hoy"], ["bloques", "bloques", "hoy"], ["bloque", "bloque/+", "hoy"],
    ["grupos", "grupos", "hoy"], ["apariencia", "apariencia", "hoy"], ["datos", "datos", "hoy"], ["calidad", "calidad", "hoy"], ["avanzado", "avanzado", "hoy"], ["guia", "guia", "hoy"]];
  for (const [n, r, t] of rutas) if (r) P.push([n, async (g) => { await g.tab(t); await g.tab(t); await g.ir(r, t); }]);
  P.push(
    ["panel-pesaje", async (g) => { await g.tab("hoy"); await g.tab("hoy"); await g.p.getByRole("button", { name: "Apuntar peso" }).click(); await g.espera(600); }, { capa: ".panel", rol: "dialog" }],
    ["panel-rutinas", async (g) => { await g.cerrarCapas(); await g.p.getByRole("button", { name: "Otra rutina" }).click(); await g.espera(600); }, { capa: ".panel", rol: "dialog" }],
    ["panel-ejercicios", async (g) => { await g.cerrarCapas(); await g.p.locator(".hoy-portada").click(); await g.espera(600); }, { capa: ".panel", rol: "dialog" }],
    ["alerta", async (g) => { await g.cerrarCapas(); g.p.evaluate(() => { window.__alerta = window.__gym.confirmar("¿Borrar la sesión?", "No se puede deshacer.", "Borrar", true); }); await g.espera(600); }, { capa: ".alerta-capa", rol: "alertdialog" }],
    ["toast", async (g) => { await g.cerrarCapas(); await g.p.evaluate(() => window.__gym.toast("Copia exportada")); await g.espera(300); }, { toast: true }],
    ["entreno", async (g) => { await g.cerrarCapas(); await g.p.locator(".toast.visible").waitFor({ state: "detached", timeout: 4000 }).catch(() => {}); await g.p.evaluate(async (rut) => { const x = window.__gym; const r = x.store.estado.rutinas.find((y) => y.id === rut); await x.entreno.empezar(r ? r.nombre : null); }, ids.rut); await g.espera(900); }, { capa: ".modal-completo" }],
    ["entreno-descanso", async (g) => { await g.en.pulsar(); await g.espera(600); }, { capa: ".modal-completo", descanso: true }],
    ["entreno-teclado", async (g) => { await g.en.campo("Repeticiones").click(); await g.espera(500); }, { capa: ".modal-completo" }],
    ["entreno-corregir", async (g) => { await g.p.keyboard.press("Escape"); await g.en.fila(1).click(); await g.espera(500); }, { capa: ".modal-completo" }],
    ["entreno-menu", async (g) => { await g.en.pulsar(); await g.p.getByRole("button", { name: /^Opciones de / }).click(); await g.espera(500); }, { capa: ".menu" }],
    ["resumen", async (g) => { await g.p.keyboard.press("Escape"); await g.espera(400); await g.p.evaluate(() => { window.__reloj.mas += 180000; }); await g.en.pulsar(); await g.en.terminar(); await g.espera(900); }, { capa: ".modal-completo.fin", rol: "dialog" }],
    ["entreno-vuelta", async (g) => { await g.p.getByRole("button", { name: "Listo" }).click(); await g.espera(600); await g.p.evaluate(async (rut) => { window.__reloj.mas += 100 * 864e5; const x = window.__gym; await x.entreno.empezar(x.store.estado.rutinas.find((y) => y.id === rut).nombre); }, ids.rut); await g.espera(900); }, { capa: ".modal-completo" }],
  );
  return P;
}

const ACENTOS = ["azul", "indigo", "marino", "turquesa", "verde", "oro", "naranja", "rojo", "rosa", "fucsia", "morado", "grafito"];
const PANTALLAS_ACENTO = new Set(["hoy", "progreso", "progreso-musculos", "historial", "apariencia"]);

async function pasada(tema, grande, acento = null, tono = null) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: tema, hasTouch: true, isMobile: motor === "chromium" });
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message));
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
  await p.addInitScript(instalar);
  // La fecha de los datos: con la de verdad quedan lejos, y Progreso saldría vacío y el entreno, como vuelta de un parón. Solo la
  // fecha: los saltos de layout necesitan el reloj de rendimiento de verdad
  await p.addInitScript((mas) => {
    const D = Date, r = (window.__reloj = { mas });
    window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + r.mas); } static now() { return D.now() + r.mas; } };
  }, Date.parse(HOY) - Date.now());
  await p.addInitScript((grande) => {
    window.__cambios = [];
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cambios.push({ v: e.value, t: e.startTime, src: (e.sources || []).map((s) => s.node && s.node.nodeType === 1 ? s.node.tagName.toLowerCase() + "." + [...s.node.classList].join(".") : "?") }); }).observe({ type: "layout-shift", buffered: true }); } catch (e) {}
    // Por CSSOM: la CSP de la app (style-src 'self') bloquea un <style> inyectado
    if (grande) document.addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("font-size", "28px", "important"));
  }, grande);
  await p.goto(`http://127.0.0.1:${PUERTO}/`);
  await p.waitForFunction(() => window.__gym);
  await p.evaluate(async (t) => { const g = window.__gym; await g.store.importar(g.store.leerCopia(t)); }, datos);
  await p.reload(); await p.waitForFunction(() => window.__gym); await p.waitForTimeout(1200);
  if (acento || tono) { await p.evaluate(async ([a, t]) => { await window.__gym.store.guardarAjustes((x) => { if (a) x.apariencia.acento = a; if (t) x.apariencia.tema = t; }, { analitico: false }); }, [acento, tono]); await p.waitForTimeout(500); }
  const ids = await p.evaluate(() => {
    const g = window.__gym, A = g.store.analisis(), e = g.store.estado;
    return { ej: A.ejercicios[0] && A.ejercicios[0].k, ses: e.sesiones[0] && e.sesiones[0].id, rut: e.rutinas[0] && e.rutinas[0].id, cat: e.catalogo[0] && e.catalogo[0].id, grupo: e.ajustes.grupos[0].nombre };
  });
  const g = {
    p, espera: (ms = 450) => p.waitForTimeout(ms),
    tab: async (id) => { await p.locator(`.tabbar [data-tab=${id}]`).click(); await p.waitForTimeout(350); },
    en: manejar(p),
    ir: (r, t) => p.evaluate(([r, t]) => window.__gym.nav.ir(r, { pestana: t }), [r, t]),
    cerrarCapas: async () => { for (let i = 0; i < 3 && await p.locator(".hoja, .alerta-capa, .panel, .menu").count(); i++) { await p.keyboard.press("Escape"); await p.waitForTimeout(400); } },
  };
  const cdp = motor === "chromium" && !grande ? await ctx.newCDPSession(p) : null;
  for (const [nombre, abrir, extra = {}] of recorrido(ids)) {
    if (acento && !PANTALLAS_ACENTO.has(nombre)) continue;
    const marca = await p.evaluate(() => performance.now());
    await abrir(g); await p.waitForTimeout(900);
    const id = (tono || tema) + (grande ? "-grande" : "") + (acento ? " · acento " + acento : "") + " · " + nombre;
    cuenta.pantallas++;
    if (fotos) await p.screenshot({ path: `${fotos}/${motor}-${tono || tema}${grande ? "-grande" : ""}-${nombre}.png` });
    if (grande) {
      for (const x of await p.evaluate(auditarGrande)) anotar(x.grave ? fallos : avisos, id, x);
      continue;
    }
    for (const x of await p.evaluate(auditarVista, { ...extra, estructura: tema === "light" })) anotar(x.grave === false ? avisos : fallos, id, x);
    // Saltos de layout desde que se abrió la pantalla
    const cambios = await p.evaluate((m) => window.__cambios.filter((c) => c.t >= m), marca);
    const total = cambios.reduce((a, c) => a + c.v, 0);
    if (total > 0.01) anotar(fallos, id, { tipo: "salto de layout", donde: [...new Set(cambios.flatMap((c) => c.src))].join(", "), texto: "CLS " + total.toFixed(3) });
    if (tema !== "light" || acento || tono) continue;
    // Nombres accesibles (árbol de accesibilidad de Chromium)
    if (cdp) {
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      for (const n of nodes) {
        const rol = n.role && n.role.value;
        if (!n.ignored && ROLES_CON_NOMBRE.includes(rol)) cuenta.nodos++;
        if (n.ignored || !ROLES_CON_NOMBRE.includes(rol) || (n.name && String(n.name.value || "").trim())) continue;
        let donde = rol;
        try { const d = await cdp.send("DOM.describeNode", { backendNodeId: n.backendDOMNodeId }); const a = d.node.attributes || []; const c = a[a.indexOf("class") + 1]; donde = rol + " <" + d.node.localName + (a.includes("class") ? "." + c.split(" ").join(".") : "") + ">"; } catch (e) {}
        anotar(fallos, id, { tipo: "sin nombre accesible", donde });
      }
    }
    // Orden y visibilidad del foco con el teclado
    await p.evaluate(() => { const s = [...document.querySelectorAll(".pestana.activa .pantalla:not([hidden]) .scroll")].pop(); if (s) s.scrollTop = 0; });
    await p.evaluate(focoAlPrincipio);
    const vistos = [];
    for (let i = 0; i < 70; i++) {
      await p.keyboard.press("Tab");
      const f = await p.evaluate(focoActual, extra.capa || null);
      if (!f || (vistos.length && f.clave === vistos[0].clave)) break;
      if (!f.visible) anotar(fallos, id, { tipo: "foco invisible o en elemento oculto", donde: f.donde });
      else if (!f.marcado) anotar(fallos, id, { tipo: "foco sin indicador visible", donde: f.donde });
      if (f.fuera) anotar(fallos, id, { tipo: "foco fuera de la capa abierta", donde: f.donde });
      const ant = vistos[vistos.length - 1];
      if (ant && !f.fijo && !ant.fijo && f.contenedor === ant.contenedor && f.y < ant.y - 24) anotar(fallos, id, { tipo: "orden de foco no visual", donde: ant.donde + " → " + f.donde });
      vistos.push(f);
      cuenta.focos++;
    }
  }
  if (errores.length) for (const e of errores) anotar(fallos, tema + (grande ? "-grande" : ""), { tipo: "error de consola", donde: e.slice(0, 160) });
  await ctx.close();
}

const pasadas = [];
for (const [tema, tono] of [["light", null], ["dark", null], ["light", "niebla"]]) {
  if (solo !== "grande") pasadas.push([tema, false, null, tono], ...ACENTOS.map((a) => [tema, false, a, tono]));
  if (solo !== "normal" && !tono) pasadas.push([tema, true]);
}
const [parte, partes] = (opt("--parte") || "1/1").split("/").map(Number);
for (const [i, x] of pasadas.entries()) if (i % partes === parte - 1) await pasada(...x);
await b.close(); srv.close();

const linea = (x) => "  · " + x.tipo + ": " + x.donde + (x.texto ? " — " + x.texto : "") + "\n      en " + x.pantallas.slice(0, 4).join(", ") + (x.pantallas.length > 4 ? " y " + (x.pantallas.length - 4) + " más" : "");
const porTipo = (m) => [...m.values()].reduce((a, x) => ((a[x.tipo] = (a[x.tipo] || 0) + 1), a), {});
console.log("Auditoría de accesibilidad · " + motor + " · 390×844 · claro, niebla y oscuro · texto normal y grande");
console.log("Comprobado: " + cuenta.pantallas + " vistas · " + cuenta.nodos + " controles con nombre · " + cuenta.focos + " pasos de foco");
console.log("Incumplimientos: " + fallos.size + (fallos.size ? " " + JSON.stringify(porTipo(fallos)) : ""));
for (const x of fallos.values()) console.log(linea(x));
console.log("Avisos (no bloquean): " + avisos.size + (avisos.size ? " " + JSON.stringify(porTipo(avisos)) : ""));
for (const x of avisos.values()) console.log(linea(x));
const SALIDA = fileURLToPath(new URL("../tests/salida/", import.meta.url));
mkdirSync(SALIDA, { recursive: true });
writeFileSync(SALIDA + "a11y-" + motor + (partes > 1 ? "-" + parte : "") + ".json", JSON.stringify({ fallos: [...fallos.values()], avisos: [...avisos.values()] }, null, 1));
process.exit(fallos.size ? 1 : 0);
