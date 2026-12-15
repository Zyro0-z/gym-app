// Puente con el Dashboard: resumen (contrato v1), cliente de GitHub, cola de subidas y que el token no sale de su almacén.
// Todo con un token FALSO y `fetch` simulado: no hay red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { analizar } from "../../src/core/analisis.js";
import { resumenDashboard, MAX_SESIONES } from "../../src/core/puente.js";
import { crearCopia, instantanea } from "../../src/data/modelo.js";
import { crearCliente, crearCola, URL_ARCHIVO, normalizarToken, RUTA_COPIA, urlDe } from "../../src/data/puente.js";

const TOKEN = "ghp_FALSO0000000000000000000000000000TEST";
const RAIZ = new URL("../..", import.meta.url);
const modelo = () => JSON.parse(readFileSync(new URL("tests/golden/modelo-sintetico.json", RAIZ), "utf8"));
const A = analizar(modelo(), "2026-12-01");
const AHORA = "2026-12-01T10:00:00.000+01:00";

// ── resumen ──
test("resumen: contrato v1 con el fixture sintético", () => {
  const R = resumenDashboard(A, AHORA);
  assert.equal(R.v, 1);
  assert.equal(R.actualizado, AHORA);
  assert.deepEqual(Object.keys(R), ["v", "actualizado", "sesiones", "horario"]);
  assert.equal(R.sesiones.length, MAX_SESIONES);
  assert.ok(A.sesiones.length > MAX_SESIONES);
  for (const s of R.sesiones) {
    assert.deepEqual(Object.keys(s), ["id", "fecha", "rutina", "duracion_min", "ejercicios", "series", "volumen_kg", "records"]);
    assert.match(s.fecha, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(s.rutina.length > 0 && Array.from(s.rutina).length <= 40);
    assert.ok(s.duracion_min === null || Number.isInteger(s.duracion_min));
    assert.ok(Number.isInteger(s.ejercicios) && Number.isInteger(s.series) && Number.isInteger(s.volumen_kg) && Number.isInteger(s.records));
  }
  const fechas = R.sesiones.map((s) => s.fecha);
  assert.deepEqual(fechas, fechas.slice().sort().reverse(), "de más reciente a más antigua");
  assert.equal(new Set(R.sesiones.map((s) => s.id)).size, R.sesiones.length);
});

test("resumen: volumen, series y récords son los de core (no se recalculan)", () => {
  const R = resumenDashboard(A, null);
  assert.equal(R.actualizado, null);
  const porId = new Map(A.sesiones.map((s) => [s.id, s]));
  for (const s of R.sesiones) {
    const o = porId.get(s.id);
    assert.equal(s.series, o.series);
    assert.equal(s.volumen_kg, Math.round(o.volumen));
    assert.equal(s.duracion_min, o.dur.fiable ? Math.round(o.dur.min) : null);
  }
  // el día más reciente: los récords son los «récords nuevos» del análisis, atribuidos a una sola sesión
  const dia = A.sesiones[0].dia, delDia = R.sesiones.filter((s) => porId.get(s.id).dia === dia);
  assert.ok(delDia.length >= 2, "el fixture tiene dos sesiones el último día");
  assert.equal(delDia.reduce((n, s) => n + s.records, 0), A.nuevosPR.length);
  assert.equal(delDia.filter((s) => s.records > 0).length <= 1, true);
});

test("resumen: sin series, pesos por ejercicio, notas ni medidas", () => {
  const m = modelo();
  m.sesiones[0].notas = "NOTA-SECRETA"; m.sesiones[0].ejercicios[0].nota = "NOTA-EJ";
  const R = resumenDashboard(analizar(m, "2026-12-01"), AHORA), t = JSON.stringify(R);
  for (const x of ["NOTA-SECRETA", "NOTA-EJ", "peso", "reps", "medidas", "notas", "catalogo"]) assert.ok(!t.includes(x), x);
  assert.ok(!t.includes(m.catalogo[0].nombre) || !m.catalogo[0].nombre, "sin nombres de ejercicio");
});

test("resumen: rutina de 40 como máximo, sin rutina y sesión que cruza la medianoche", () => {
  const m = { sesiones: [
    { id: "a", fecha: "2026-11-01", rutina: "Ñ".repeat(60), inicio: "23:30", fin: "00:40", duracion: 70, ejercicios: [{ ejercicioId: "x", nombre: "X", tipo: "peso", series: [{ peso: 50, reps: 10, tipo: "normal", hecha: true }] }] },
    { id: "b", fecha: "2026-11-02", rutina: null, ejercicios: [] }],
  catalogo: [], rutinas: [], pesajes: [], ajustes: modelo().ajustes };
  const R = resumenDashboard(analizar(m, "2026-12-01"), AHORA);
  const a = R.sesiones.find((s) => s.id === "a"), b = R.sesiones.find((s) => s.id === "b");
  assert.equal(Array.from(a.rutina).length, 40);
  assert.equal(a.fecha, "2026-11-02", "día en que terminó");
  assert.equal(a.volumen_kg, 500);
  assert.equal(b.rutina, "Entrenamiento");
  assert.deepEqual([b.series, b.volumen_kg, b.duracion_min, b.ejercicios], [0, 0, null, 0]);
  assert.equal(resumenDashboard(analizar({ ...m, sesiones: [] }, "2026-12-01"), AHORA).sesiones.length, 0);
});

test("resumen: horario semanal con solo rutinas que existen (descanso, «Libre» u «Off» → null)", () => {
  const R = resumenDashboard(A, AHORA);
  assert.deepEqual(R.horario, { 1: "Torso A", 2: null, 3: "Pierna A", 4: null, 5: "Torso B", 6: null, 7: null });
  const m = modelo(); m.ajustes.horario = { 1: "torso a", 2: null };
  const H = resumenDashboard(analizar(m, "2026-12-01"), AHORA).horario;
  assert.equal(H[1], "Torso A", "con la grafía de la rutina");
  assert.deepEqual([H[2], H[3], H[7]], [null, null, null]);
});

// ── cliente de GitHub ──
/** fetch simulado: `guion` es una lista de respuestas { status, json } (o Error) en orden; registra cada llamada. */
function falso(guion) {
  const llamadas = [];
  const fn = async (url, o) => {
    llamadas.push({ url, ...o, cuerpo: o.body ? JSON.parse(o.body) : null });
    const r = guion.shift();
    if (r instanceof Error) throw r;
    return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.json || {} };
  };
  return { fn, llamadas };
}
const decodificar = (b64) => Buffer.from(b64, "base64").toString("utf8");

test("normalizarToken: acepta los formatos de GitHub y rechaza lo raro", () => {
  assert.equal(normalizarToken("  " + TOKEN + "\n"), TOKEN);
  assert.equal(normalizarToken("github_pat_11ABC_def-123.x"), "github_pat_11ABC_def-123.x");
  for (const mal of ["", "corto", "con espacio dentro 12345", "ñandú_ñandú_ñandú", null, undefined]) assert.equal(normalizarToken(mal), null);
});

test("subir: GET para el sha y PUT con ese sha, mensaje «gym sync» y contenido en base64", async () => {
  const f = falso([{ status: 200, json: { sha: "abc123" } }, { status: 200 }]);
  await crearCliente({ fetchFn: f.fn }).subir(TOKEN, '{"v":1,"nota":"áéí ñ"}');
  assert.deepEqual(f.llamadas.map((l) => l.method), ["GET", "PUT"]);
  assert.equal(f.llamadas[0].url, URL_ARCHIVO);
  assert.equal(f.llamadas[0].headers.Authorization, "Bearer " + TOKEN);
  assert.deepEqual([f.llamadas[1].cuerpo.message, f.llamadas[1].cuerpo.sha], ["gym sync", "abc123"]);
  assert.equal(decodificar(f.llamadas[1].cuerpo.content), '{"v":1,"nota":"áéí ñ"}');
});

test("subir: si el archivo no existe (404) se crea sin sha", async () => {
  const f = falso([{ status: 404 }, { status: 201 }]);
  await crearCliente({ fetchFn: f.fn }).subir(TOKEN, "{}");
  assert.equal("sha" in f.llamadas[1].cuerpo, false);
});

test("subir: con 409 o 422 por sha relee y reintenta una vez", async () => {
  for (const [status, message] of [[409, "gym/resumen.json does not match abc"], [422, "Invalid request. \"sha\" wasn't supplied."]]) {
    const f = falso([{ status: 200, json: { sha: "viejo" } }, { status, json: { message } }, { status: 200, json: { sha: "nuevo" } }, { status: 200 }]);
    await crearCliente({ fetchFn: f.fn }).subir(TOKEN, "{}");
    assert.deepEqual(f.llamadas.map((l) => l.method), ["GET", "PUT", "GET", "PUT"], String(status));
    assert.equal(f.llamadas[3].cuerpo.sha, "nuevo");
  }
});

test("subir: solo reintenta una vez y un 422 que no es del sha no se reintenta", async () => {
  const dos = falso([{ status: 200, json: { sha: "a" } }, { status: 409 }, { status: 200, json: { sha: "b" } }, { status: 409 }]);
  await assert.rejects(crearCliente({ fetchFn: dos.fn }).subir(TOKEN, "{}"), (e) => e.status === 409);
  assert.equal(dos.llamadas.length, 4);
  const otro = falso([{ status: 200, json: { sha: "a" } }, { status: 422, json: { message: "contenido no válido" } }]);
  await assert.rejects(crearCliente({ fetchFn: otro.fn }).subir(TOKEN, "{}"), (e) => e.status === 422);
  assert.equal(otro.llamadas.length, 2);
});

test("comprobar: 200 y 404 valen; 401, 403 y la falta de red dan un error legible sin el token", async () => {
  for (const status of [200, 404]) await crearCliente({ fetchFn: falso([{ status }]).fn }).comprobar(TOKEN);
  for (const [status, re] of [[401, /no acepta el token/], [403, /permiso/], [500, /no responde/]])
    await assert.rejects(crearCliente({ fetchFn: falso([{ status }]).fn }).comprobar(TOKEN), (e) => re.test(e.message) && !e.message.includes(TOKEN));
  await assert.rejects(crearCliente({ fetchFn: falso([new TypeError("Failed to fetch " + TOKEN)]).fn }).comprobar(TOKEN), (e) => e.red === true && !e.message.includes(TOKEN));
  await assert.rejects(crearCliente({ fetchFn: falso([]).fn }).comprobar("no válido"), /formato/);
});

// ── cola ──
/** Cola con almacén en memoria, temporizador manual y cliente guionizado. */
function montar({ subidas = [], inicial = null, generar = async () => '{"v":1}' } = {}) {
  const almacen = { v: inicial }, envios = [], avisos = [];
  let tick = null, n = 0;
  const cliente = {
    comprobar: async (t) => { if (t === "malo-malo-malo") throw new Error("GitHub no acepta el token (caducado o mal copiado)."); },
    subir: async (t, texto) => { envios.push({ t, texto }); const r = subidas.shift(); if (r instanceof Error) throw r; return r; },
  };
  const cola = crearCola({ cliente, generar, leer: async () => almacen.v, escribir: async (c) => { almacen.v = c; }, avisar: () => avisos.push(cola.estado()),
    ahora: () => new Date("2026-12-01T10:00:00Z"), poner: (fn, ms) => { tick = { fn, ms }; return ++n; }, quitar: () => { tick = null; } });
  const disparar = async () => { const t = tick; tick = null; assert.ok(t, "hay un temporizador"); t.fn(); await new Promise((ok) => setImmediate(ok)); await new Promise((ok) => setImmediate(ok)); };
  return { cola, cliente, almacen, envios, avisos, disparar, hayTick: () => !!tick, espera: () => tick && tick.ms };
}
const reposo = () => new Promise((ok) => setImmediate(ok));

test("cola: conectar valida, guarda y sube tras 3 s; queda sincronizado con hora", async () => {
  const m = montar();
  await assert.rejects(m.cola.conectar("malo-malo-malo"), /no acepta el token/);
  assert.equal(m.almacen.v, null);
  await m.cola.conectar(TOKEN);
  assert.equal(m.espera(), 3000);
  assert.equal(m.cola.estado().pendiente, true);
  await m.disparar();
  assert.equal(m.envios.length, 1);
  assert.deepEqual(m.cola.estado(), { conectado: true, ultima: "2026-12-01T10:00:00.000Z", pendiente: false, error: null, subiendo: false, copia: null });
});

test("cola: varias sesiones seguidas se agrupan en una sola subida", async () => {
  const m = montar({ inicial: { token: TOKEN, ultima: null, pendiente: false, error: null } });
  m.cola.marcar(); await reposo(); m.cola.marcar(); await reposo(); m.cola.marcar(); await reposo();
  await m.disparar();
  assert.equal(m.envios.length, 1);
  assert.equal(m.hayTick(), false);
});

test("cola: ahora() sube lo pendiente sin esperar los 3 s (al salir de la app) y no hace nada sin cambios", async () => {
  const m = montar({ inicial: { token: TOKEN, ultima: null, pendiente: false, error: null } });
  await m.cola.ahora(); assert.equal(m.envios.length, 0);
  m.cola.marcar(); await reposo(); assert.equal(m.hayTick(), true);
  await m.cola.ahora();
  assert.equal(m.envios.length, 1);
  assert.equal(m.hayTick(), false);
  assert.equal(m.cola.estado().pendiente, false);
});

test("cola: sin red queda pendiente con el error, y se reintenta al reabrir y con la siguiente sesión", async () => {
  const sinRed = Object.assign(new Error("Sin conexión con GitHub."), { red: true });
  const m = montar({ subidas: [sinRed, sinRed, undefined], inicial: { token: TOKEN, ultima: null, pendiente: false, error: null } });
  m.cola.marcar(); await reposo(); await m.disparar();
  let e = m.cola.estado();
  assert.deepEqual([e.pendiente, e.error, e.ultima], [true, "Sin conexión con GitHub.", null]);
  assert.equal(m.hayTick(), false, "no reintenta en bucle");
  // reabrir la app (otra cola sobre el mismo almacén)
  const m2 = montar({ subidas: [sinRed, undefined], inicial: m.almacen.v });
  await m2.cola.reanudar(); assert.equal(m2.cola.estado().pendiente, true);
  await m2.disparar(); assert.equal(m2.cola.estado().error, "Sin conexión con GitHub.");
  // la siguiente sesión
  m2.cola.marcar(); await reposo(); await m2.disparar();
  e = m2.cola.estado();
  assert.deepEqual([e.pendiente, e.error, e.ultima !== null], [false, null, true]);
});

test("cola: una sesión guardada mientras se sube deja otra subida pendiente", async () => {
  let soltar; const frena = new Promise((ok) => { soltar = ok; });
  const m = montar({ inicial: { token: TOKEN, ultima: null, pendiente: true, error: null }, generar: async () => { await frena; return "{}"; } });
  await m.cola.reanudar(); const subida = m.disparar();
  await reposo(); assert.equal(m.cola.estado().subiendo, true);
  m.cola.marcar(); await reposo(); soltar(); await subida; await reposo();
  assert.equal(m.cola.estado().pendiente, true, "la sesión nueva no estaba en esa subida");
  assert.equal(m.hayTick(), true);
});

test("cola: reanudar sin conectar o sin cambios no avisa (no repinta la pantalla en cada vuelta a la app)", async () => {
  const m = montar();
  await m.cola.reanudar(); await m.cola.reanudar();
  assert.equal(m.avisos.length, 0);
  const c = montar({ inicial: { token: TOKEN, ultima: "2026-12-01T10:00:00.000Z", pendiente: false, error: null } });
  await c.cola.reanudar(); await c.cola.reanudar(); await c.cola.reanudar();
  assert.equal(c.avisos.length, 1, "solo la primera lectura cambia lo que se ve");
  assert.equal(c.hayTick(), false);
});

test("cola: desconectar borra el token, y sin conectar marcar no hace nada", async () => {
  const m = montar();
  m.cola.marcar(); await reposo(); assert.equal(m.hayTick(), false);
  await m.cola.conectar(TOKEN); await m.cola.desconectar();
  assert.equal(m.almacen.v, null); assert.equal(m.hayTick(), false);
  assert.deepEqual(m.cola.estado(), { conectado: false, ultima: null, pendiente: false, error: null, subiendo: false, copia: null });
});

test("cola: ningún fallo del puente llega a quien guarda la sesión", async () => {
  const roto = crearCola({ cliente: {}, leer: async () => { throw new Error("IndexedDB roto"); }, escribir: async () => { throw new Error("roto"); }, generar: async () => { throw new Error("roto"); },
    avisar: () => { throw new Error("oyente roto"); }, poner: () => { throw new Error("sin temporizadores"); } });
  assert.equal(roto.marcar(), undefined);
  await roto.reanudar();
  await reposo();
  const sinGenerar = montar({ inicial: { token: TOKEN, ultima: null, pendiente: true, error: null }, generar: async () => { throw new Error("El análisis tarda demasiado"); } });
  await sinGenerar.cola.reanudar(); await sinGenerar.disparar();
  assert.deepEqual([sinGenerar.cola.estado().pendiente, sinGenerar.cola.estado().error], [true, "El análisis tarda demasiado"]);
});

// ── el token no sale de su almacén ──
test("el token no está en copias, copias internas, resumen, petición, errores, estado ni logs", async () => {
  const logs = [], viejo = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(viejo)) console[k] = (...a) => logs.push(a.map(String).join(" "));
  try {
    const f = falso([{ status: 404 }, { status: 404 }, { status: 201 }, { status: 401 }]);   // comprobar, GET+PUT de la primera subida, GET de la segunda (rechazada)
    const almacen = { v: null };
    const cola = crearCola({ cliente: crearCliente({ fetchFn: f.fn }), generar: async () => JSON.stringify(resumenDashboard(A, AHORA)),
      leer: async () => almacen.v, escribir: async (c) => { almacen.v = c; }, poner: (fn) => { fn(); return 1; }, quitar: () => {} });
    await cola.conectar(TOKEN); await reposo(); await reposo(); await reposo();
    cola.marcar(); await reposo(); await reposo(); await reposo(); await reposo();
    assert.equal(almacen.v.token, TOKEN, "el token vive en su almacén");
    const m = modelo(), estado = { ...m, medidas: [], molestias: [], borrador: null };
    const fuera = { copia: JSON.stringify(crearCopia(estado)), interna: JSON.stringify(instantanea(estado, "sesiones")), resumen: JSON.stringify(resumenDashboard(A, AHORA)),
      estadoCola: JSON.stringify(cola.estado()), estadoApp: JSON.stringify(estado), logs: logs.join("\n"),
      cuerposPUT: JSON.stringify(f.llamadas.filter((l) => l.method === "PUT").map((l) => decodificar(l.cuerpo.content))) };
    for (const [donde, t] of Object.entries(fuera)) assert.ok(!t.includes(TOKEN), donde);
    assert.ok(f.llamadas.some((l) => l.headers.Authorization.includes(TOKEN)), "solo va en la cabecera Authorization");
    assert.ok(f.llamadas.every((l) => !l.url.includes(TOKEN) && !(l.body || "").includes(TOKEN)));
    assert.match(cola.estado().error || "", /no acepta el token/);
    assert.ok(!(cola.estado().error || "").includes(TOKEN));
  } finally { Object.assign(console, viejo); }
});

test("CSP: api.github.com en connect-src, y el service worker no toca peticiones de otro origen", () => {
  const html = readFileSync(new URL("index.html", RAIZ), "utf8");
  const connect = html.match(/connect-src ([^;"]+)/)[1].split(" ");
  assert.deepEqual(connect, ["'self'", "https://api.github.com"]);
  let manejador = null;
  const self = { addEventListener: (t, fn) => { if (t === "fetch") manejador = fn; }, location: { origin: "https://zyro0-z.github.io" }, registration: {}, clients: {}, caches: {} };
  vm.runInNewContext(readFileSync(new URL("sw.js", RAIZ), "utf8"), { self, location: self.location, URL, Request: class {}, Response: class {}, caches: self.caches });
  for (const method of ["GET", "PUT"]) {
    let respondio = false;
    manejador({ request: { method, url: URL_ARCHIVO, mode: "cors" }, respondWith: () => { respondio = true; } });
    assert.equal(respondio, false, method + " a api.github.com pasa de largo (no se cachea)");
  }
});

test("cola: con varios archivos los sube en orden y guarda cuándo fue la copia completa", async () => {
  const copia = { at: "2026-12-01T10:00:00.000Z", sesiones: 3 };
  const m = montar({ generar: async () => ({ archivos: [{ ruta: "gym/resumen.json", texto: "{\"v\":1}" }, { ruta: "gym/copia.json", texto: "{\"app\":\"gym\"}" }], copia }) });
  m.cliente.subir = async (t, texto, ruta) => { m.envios.push({ t, texto, ruta }); };
  await m.cola.conectar(TOKEN);
  await m.disparar();
  assert.deepEqual(m.envios.map((e) => e.ruta), ["gym/resumen.json", "gym/copia.json"]);
  assert.deepEqual(m.cola.estado().copia, copia);
  assert.deepEqual(m.almacen.v.copia, copia);
});

test("cliente: subir a otra ruta usa su URL", async () => {
  const urls = [];
  const fetchFn = async (url, o) => { urls.push(o.method + " " + url); return { ok: o.method === "PUT", status: o.method === "PUT" ? 201 : 404, json: async () => ({}) }; };
  await crearCliente({ fetchFn }).subir(TOKEN, "{}", RUTA_COPIA);
  assert.deepEqual(urls, ["GET " + urlDe(RUTA_COPIA), "PUT " + urlDe(RUTA_COPIA)]);
});
