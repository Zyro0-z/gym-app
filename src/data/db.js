// IndexedDB «gymapp». Versión 1 de la base: almacén «kv». Versión 2: añade «sesiones» (clave id).
// La versión de los DATOS va aparte, en kv.schema (ver modelo.js y repos.js).
const NOMBRE = "gymapp", VERSION = 2;
let conexion = null;      // promesa de la base abierta: una sola, aunque la pidan varios a la vez

/** Olvida una conexión que ya no sirve; la próxima operación abre otra. */
const soltar = (c) => { if (conexion === c) conexion = null; };

export function abrir() {
  if (conexion) return conexion;
  const c = conexion = new Promise((ok, ko) => {
    const r = indexedDB.open(NOMBRE, VERSION);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv");
      if (!d.objectStoreNames.contains("sesiones")) d.createObjectStore("sesiones", { keyPath: "id" });
    };
    r.onblocked = () => ko(new Error("Hay otra pestaña con una versión antigua de la app abierta. Ciérrala y vuelve a abrir esta."));
    r.onsuccess = () => {
      const d = r.result;
      d.onversionchange = () => { d.close(); soltar(c); };
      d.onclose = () => soltar(c);
      ok(d);
    };
    r.onerror = () => ko(r.error);
  });
  c.catch(() => soltar(c));
  return c;
}

// Con la app en segundo plano, iOS puede cerrar la conexión o parar el proceso que atiende IndexedDB, y lo que estuviera
// a medias falla con UnknownError. Se abre otra y se repite una vez. Los fallos de la propia operación no se repiten.
const CORTES = ["InvalidStateError", "UnknownError"];
async function conBase(fn) {
  const c = abrir();
  try { return await fn(await c); }
  catch (e) {
    if (conexion === c && !CORTES.includes(e && e.name)) throw e;
    soltar(c);
    c.then((d) => d.close(), () => {});
    return fn(await abrir());
  }
}

/** Una escritura que no se ha podido hacer. Si quien guardaba no la trata, app.js avisa. */
export class NoGuardado extends Error {
  constructor(causa) { super("No se ha guardado. Vuelve a intentarlo.", { cause: causa }); this.name = "NoGuardado"; }
}

/** Ejecuta `fn(almacenes)` en una transacción; resuelve con lo que devuelva cuando se confirme. Puede llamarla dos veces (conBase). */
export const tx = (almacenes, modo, fn) => conBase((db) => new Promise((ok, ko) => {
  const t = db.transaction(almacenes, modo), st = {};
  for (const a of [].concat(almacenes)) st[a] = t.objectStore(a);
  let res;
  try { res = fn(st, t); } catch (e) { try { t.abort(); } catch (_) {} ko(e); return; }
  t.oncomplete = () => ok(res && typeof res === "object" && "result" in res && res instanceof IDBRequest ? res.result : res);
  t.onabort = () => ko(t.error || new Error("Transacción cancelada"));
})).catch((e) => { throw modo === "readwrite" ? new NoGuardado(e) : e; });

const leer = (almacen, fn) => conBase((db) => new Promise((ok, ko) => {
  const r = fn(db.transaction(almacen, "readonly").objectStore(almacen));
  r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
}));

export const leerKV = (clave) => leer("kv", (s) => s.get(clave));
export const todasSesiones = () => leer("sesiones", (s) => s.getAll());
export const escribirKV = (clave, valor) => tx("kv", "readwrite", (s) => { s.kv.put(valor, clave); });
export const borrarKV = (clave) => tx("kv", "readwrite", (s) => { s.kv.delete(clave); });
export const ponerSesion = (ses) => tx("sesiones", "readwrite", (s) => { s.sesiones.put(ses); });
export const quitarSesion = (id) => tx("sesiones", "readwrite", (s) => { s.sesiones.delete(id); });

/** Copia JSON sin referencias compartidas (IndexedDB clona, pero así nada externo cambia lo guardado). */
export const plano = (x) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
