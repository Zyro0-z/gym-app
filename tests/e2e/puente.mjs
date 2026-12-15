// Puente con el Dashboard en el navegador, con api.github.com interceptado (nunca sale a la red) y un token FALSO.
// Conectar desde Ajustes › Datos, terminar sesiones por la interfaz y comprobar el PUT, el trabajo sin red, los reintentos,
// que el guardado no espera a GitHub y que el token no está en ningún sitio salvo su almacén. Uso: node e2e/puente.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";

const PUERTO = 8796, ORIGEN = "http://127.0.0.1:" + PUERTO;
const TOKEN = "ghp_FALSO0000000000000000000000000000TEST";
const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const srv = await servir(PUERTO);
const b = await nav.launch();
// Sin service worker: en WebKit, ctx.route no intercepta las peticiones de una página controlada por uno y el PUT
// saldría a la red de verdad (github.com responde 401 al token falso). El puente no depende del service worker.
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium", serviceWorkers: "block" });
const p = await ctx.newPage();
const errores = [], consola = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => { consola.push(m.text()); if (m.type() === "error") errores.push(m.text()); });
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const hasta = async (cond, ms = 12000, que = "condición") => { const t0 = Date.now(); while (!(await cond())) { if (Date.now() - t0 > ms) throw new Error("Tiempo agotado: " + que); await p.waitForTimeout(100); } };

// ── GitHub simulado: el archivo y las peticiones que recibe ──
const gh = { archivos: {}, puts: [], copias: [], gets: 0, fallos: [], sinRed: false, puerta: null, n: 0 };
const BASE = "https://api.github.com/repos/Zyro0-z/dashboard-data/contents/";
const cors = { "access-control-allow-origin": ORIGEN, "access-control-allow-headers": "authorization,content-type,accept,x-github-api-version", "access-control-allow-methods": "GET,PUT,OPTIONS" };
await ctx.route("https://api.github.com/**", async (route) => {
  const r = route.request(), h = r.headers();
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  if (gh.sinRed) return route.abort("internetdisconnected");
  const ruta = r.url().startsWith(BASE) ? r.url().slice(BASE.length) : null;
  if (ruta === "salud/pasos.json") {               // pasos de hoy: solo se leen, nunca se escriben
    if (r.method() !== "GET") gh.fallos.push("escritura en salud/pasos.json");
    if (h.authorization !== "Bearer " + TOKEN) gh.fallos.push("cabecera Authorization incorrecta");
    return route.fulfill({ status: 404, headers: { ...cors, "content-type": "application/json" }, body: "{}" });
  }
  if (ruta !== "gym/resumen.json" && ruta !== "gym/copia.json") gh.fallos.push("URL inesperada: " + r.url());
  if (h.authorization !== "Bearer " + TOKEN) gh.fallos.push("cabecera Authorization incorrecta");
  const json = (status, o) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(o) });
  if (gh.puerta) await gh.puerta;
  const actual = gh.archivos[ruta];
  if (r.method() === "GET") { if (ruta === "gym/resumen.json") gh.gets++; return actual ? json(200, { sha: actual.sha }) : json(404, { message: "Not Found" }); }
  const c = JSON.parse(r.postData());
  if (actual && c.sha !== actual.sha) return json(409, { message: ruta + " does not match " + actual.sha });
  if (c.message !== "gym sync") gh.fallos.push("mensaje de commit: " + c.message);
  const nuevo = !actual;
  gh.archivos[ruta] = { sha: (ruta === "gym/resumen.json" ? "sha" : "copia") + (ruta === "gym/resumen.json" ? ++gh.n : gh.copias.length + 1) };
  (ruta === "gym/resumen.json" ? gh.puts : gh.copias).push({ sha: c.sha || null, json: JSON.parse(Buffer.from(c.content, "base64").toString("utf8")) });
  return json(nuevo ? 201 : 200, { content: { sha: gh.archivos[ruta].sha } });
});

await p.goto(ORIGEN + "/");
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const s = window.__gym.store;
  await s.guardarCatalogo([{ id: "pressbanca", nombre: "Press banca", grupo: "Pecho", unilateral: false, tipoAncla: "peso", tipoMaterial: "barra", incremento: null, rangoReps: { min: 6, max: 10 }, top: false, estandar: null }]);
  await s.guardarRutinas([{ id: "torso", nombre: "Torso", ejercicios: [{ ejercicioId: "pressbanca", series: 2 }] }]);
  await s.guardarAjustes((a) => { a.entreno.descanso = 0; }, { analitico: false });
});
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);

/** Un entrenamiento completo por la interfaz: 2 series de press banca, terminar y guardar. */
async function entrenar(peso, reps) {
  await p.locator(".tabbar [data-tab=hoy]").click(); await espera(500);
  await p.getByRole("button", { name: /Empezar/ }).first().click(); await espera(600);
  if (await p.locator(".hoja").count()) { await p.locator(".hoja .celda", { hasText: "Torso" }).click(); await espera(800); }
  for (const i of [1, 2]) {
    await p.getByLabel("Peso de la serie " + i).first().fill(String(peso));
    await p.getByLabel("Repeticiones de la serie " + i).first().fill(String(reps));
    await p.locator(".modal-completo .serie .check").nth(i - 1).click(); await espera(300);
  }
  await p.locator(".modal-completo .btn-barra.fuerte", { hasText: "Terminar" }).click(); await espera(700);
  await p.locator(".hoja .btn-barra.fuerte", { hasText: "Guardar" }).click(); await espera(1000);
  await p.locator(".hoja .btn-barra.fuerte", { hasText: "Hecho" }).click(); await espera(500);
}
const filaPuente = () => p.locator(".pestana.activa .pantalla:not([hidden]) .celda", { hasText: "Puente con el Dashboard" });
const irADatos = async () => { await p.evaluate(() => window.__gym.nav.ir("datos", { pestana: "ajustes" })); await espera(900); };
const estadoPuente = () => p.evaluate(() => window.__gym.store.puenteEstado());
const hoy = await p.evaluate(() => window.__gym.store.hoy());

paso("Ajustes › Datos: la fila empieza «Sin conectar» y el token se teclea oculto");
await irADatos();
assert.match(await filaPuente().innerText(), /Sin conectar/);
await filaPuente().click(); await espera(600);
assert.equal(await p.locator(".hoja input[type=password]").count(), 1, "campo de token oculto");

paso("Conectar valida con un GET (404 vale) y sube el resumen inicial");
await p.locator(".hoja input[type=password]").fill(TOKEN);
await p.locator(".hoja button.celda", { hasText: /^Conectar$/ }).click();
await hasta(() => gh.puts.length === 1, 12000, "primera subida");
assert.deepEqual(gh.puts[0].json.sesiones, []);
assert.equal(gh.puts[0].json.v, 1);
assert.equal(gh.puts[0].sha, null, "el archivo no existía: se crea sin sha");
await hasta(async () => (await estadoPuente()).ultima && !(await estadoPuente()).pendiente, 5000, "estado sincronizado");
await espera(400);
assert.match(await filaPuente().innerText(), /Sincronizado · hoy \d\d:\d\d/);

paso("terminar una sesión produce el PUT con el JSON esperado");
await entrenar(60, 8);
await hasta(() => gh.puts.length === 2, 12000, "PUT tras la sesión");
let r = gh.puts[1];
assert.equal(r.sha, "sha1", "el PUT lleva el sha que dio el GET");
assert.deepEqual(Object.keys(r.json), ["v", "actualizado", "sesiones", "horario"]);
assert.match(r.json.actualizado, /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/);
assert.equal(r.json.sesiones.length, 1);
const { id, ...resto } = r.json.sesiones[0];
assert.match(id, new RegExp("^" + hoy));
assert.deepEqual(resto, { fecha: hoy, rutina: "Torso", duracion_min: resto.duracion_min, ejercicios: 1, series: 2, volumen_kg: 960, records: 1 });
assert.ok(resto.duracion_min === null || Number.isInteger(resto.duracion_min));
assert.ok(!JSON.stringify(r.json).includes("Press banca") && !/peso|reps/.test(JSON.stringify(r.json)), "sin ejercicios ni pesos");

paso("con el resumen sube la copia completa (gym/copia.json) y Ajustes la muestra");
await hasta(() => gh.copias.length === 2, 12000, "copia completa tras la sesión");
const copia = gh.copias[1].json;
assert.equal(copia.app, "gym");
assert.equal(copia.sesiones.length, 1);
assert.equal(copia.sesiones[0].ejercicios[0].ejercicioId, "pressbanca", "la copia sí lleva el detalle");
assert.equal(gh.copias[1].sha, "copia1", "la copia se sustituye con su sha");
await hasta(async () => !(await estadoPuente()).pendiente, 5000, "sincronizado con copia");
const ec = await p.evaluate(() => window.__gym.store.estadoCopia());
assert.equal(ec.nube, true); assert.equal(ec.dias, 0); assert.equal(ec.nuevas, 0); assert.equal(ec.avisar, false);

paso("sin red: la sesión se guarda, queda pendiente y se avisa del error");
gh.sinRed = true;
await entrenar(62.5, 8);
assert.equal(await p.evaluate(() => window.__gym.store.estado.sesiones.length), 2, "la sesión se guardó igualmente");
await hasta(async () => (await estadoPuente()).error, 12000, "error por falta de red");
assert.equal((await estadoPuente()).pendiente, true);
assert.equal(gh.puts.length, 2);
await irADatos();
assert.match(await filaPuente().innerText(), /Error: Sin conexión con GitHub/);

paso("al volver la red se envía lo pendiente (las dos sesiones, la más reciente primero)");
gh.sinRed = false;
await p.evaluate(() => window.dispatchEvent(new Event("online")));
await hasta(() => gh.puts.length === 3, 12000, "PUT al volver la red");
assert.equal(gh.puts[2].json.sesiones.length, 2);
assert.equal(gh.puts[2].json.sesiones[0].volumen_kg, 1000, "62,5 × 8 × 2");
assert.equal(gh.puts[2].json.sesiones[1].volumen_kg, 960);
await hasta(async () => !(await estadoPuente()).pendiente, 5000, "sincronizado");

paso("sin red y cerrando la app: al abrirla de nuevo con red, se sube");
gh.sinRed = true;
await entrenar(65, 8);
await hasta(async () => (await estadoPuente()).error, 12000, "segundo error");
gh.sinRed = false;
await recargar(p); await p.waitForFunction(() => window.__gym);
await hasta(() => gh.puts.length === 4, 12000, "PUT al reabrir");
assert.equal(gh.puts[3].json.sesiones.length, 3);

paso("el guardado de la sesión no espera a GitHub aunque no conteste");
let soltar; gh.puerta = new Promise((ok) => { soltar = ok; });
const ms = await p.evaluate(async () => {
  const s = window.__gym.store, t0 = performance.now();
  await s.guardarSesion({ id: "2026-01-02-x", rutina: "Torso", fecha: "2026-01-02", inicio: "18:00", fin: "19:00", duracion: 60, ejercicios: [{ ejercicioId: "pressbanca", nombre: "Press banca", tipo: "peso", series: [{ peso: 50, reps: 10, tipo: "normal", hecha: true }] }] });
  return performance.now() - t0;
});
assert.ok(ms < 1000, "guardarSesion tardó " + Math.round(ms) + " ms");
assert.equal(await p.evaluate(() => window.__gym.store.estado.sesiones.length), 4);
await hasta(async () => (await estadoPuente()).subiendo, 8000, "subida en curso, colgada");
soltar(); gh.puerta = null;
await hasta(() => gh.puts.length === 5, 12000, "PUT cuando GitHub contesta");
assert.equal(gh.puts[4].json.sesiones.length, 4);
assert.equal(gh.puts[4].json.sesiones.at(-1).fecha, "2026-01-02", "ordenadas de más reciente a más antigua");

paso("el token no está en copias, copias internas, estado, almacenamiento ni consola; solo en su clave");
await p.evaluate(async () => { const s = window.__gym.store; await s.importar(s.leerCopia(s.textoCopia())); });   // crea copias internas
const dentro = await p.evaluate(async (TOKEN) => {
  const s = window.__gym.store;
  const kv = await new Promise((ok, no) => {
    const q = indexedDB.open("gymapp");
    q.onerror = () => no(q.error);
    q.onsuccess = () => {
      const db = q.result, nombres = [...db.objectStoreNames], tx = db.transaction(nombres, "readonly"), todo = {};
      for (const n of nombres) { const st = tx.objectStore(n), k = st.getAllKeys(), v = st.getAll(); v.onsuccess = () => { todo[n] = k.result.map((c, i) => [String(c), JSON.stringify(v.result[i])]); }; }
      tx.oncomplete = () => { db.close(); ok(todo); };
    };
  });
  const sitios = { textoCopia: s.textoCopia(), estado: JSON.stringify(s.estado), puenteEstado: JSON.stringify(s.puenteEstado()), respaldos: JSON.stringify(await s.listarRespaldos()),
    localStorage: JSON.stringify(Object.entries(localStorage)), sessionStorage: JSON.stringify(Object.entries(sessionStorage)) };
  const claves = {};
  for (const [almacen, filas] of Object.entries(kv)) for (const [k, v] of filas) claves[almacen + "/" + k] = v.includes(TOKEN);
  return { sitios: Object.fromEntries(Object.entries(sitios).map(([k, v]) => [k, v.includes(TOKEN)])), claves, claveNombres: Object.keys(claves) };
}, TOKEN);
assert.ok(dentro.claveNombres.some((k) => k.startsWith("kv/respaldo-auto") || k === "kv/respaldo-importacion"), "hay copias internas que comprobar");
assert.deepEqual(Object.entries(dentro.sitios).filter(([, v]) => v), []);
assert.deepEqual(Object.entries(dentro.claves).filter(([, v]) => v).map(([k]) => k), ["kv/puente"], "solo está en su clave");
assert.ok(!consola.join("\n").includes(TOKEN), "ni en la consola");

paso("Desconectar borra el token y ya no se sube nada");
await hasta(async () => !(await estadoPuente()).pendiente, 12000, "importar subió su resumen");
await irADatos();
await filaPuente().click(); await espera(600);
await p.locator(".hoja button.celda", { hasText: /^Desconectar$/ }).click(); await espera(500);
await p.locator(".alerta button", { hasText: "Desconectar" }).click(); await espera(800);
assert.equal((await estadoPuente()).conectado, false);
assert.equal(await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open("gymapp"); q.onsuccess = () => { const g = q.result.transaction("kv").objectStore("kv").get("puente"); g.onsuccess = () => { q.result.close(); ok(g.result === undefined); }; }; })), true, "kv.puente borrada");
const antes = gh.puts.length + gh.gets;
await entrenar(70, 5); await espera(4500);
assert.equal(gh.puts.length + gh.gets, antes, "sin conectar no hay peticiones");
assert.match(await filaPuente().innerText().catch(async () => { await irADatos(); return filaPuente().innerText(); }), /Sin conectar/);

assert.deepEqual(gh.fallos, []);
// Chrome anota como error de consola el 404 de «el archivo aún no existe» y los cortes de red que simulo a propósito;
// WebKit anota «access control checks» cuando una recarga corta la subida que sale al ocultar la página (queda pendiente y se reintenta)
assert.deepEqual(errores.filter((e) => !/^Failed to load resource: (the server responded with a status of 404 \(Not Found\)|net::ERR_INTERNET_DISCONNECTED)$/.test(e)
  && !/api\.github\.com\/repos\/[^ ]+\/contents\/gym\/[a-z]+\.json due to access control checks\.$/.test(e)), []);
console.log("Puente con el Dashboard: todo en verde (" + motor + ")");
await b.close(); srv.close();
