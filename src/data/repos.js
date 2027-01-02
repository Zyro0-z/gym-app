// Repositorios: cargar y guardar el modelo. Toda escritura de varias partes es atómica.
import { tx, leerKV, todasSesiones, escribirKV, borrarKV, ponerSesion, quitarSesion, plano } from "./db.js";
import { ESQUEMA, CLAVES_RESPALDO, completarAjustes, instantanea } from "./modelo.js";

const CLAVE_EJERCICIO = "respaldo-ejercicio";
import { guardarEspejo, leerEspejo } from "./espejo.js";
import { catalogoSinRetirados } from "../core/retirados.js";

/**
 * Abre la base, migra del esquema 3 al 4 si hace falta (sin perder nada) y devuelve el estado completo.
 * Los datos del formato anterior a la 2.0 (claves «sessions», «templates»…) ya no se convierten: se dejan sin tocar.
 */
export async function cargar() {
  const schema = (await leerKV("schema")) || 1;
  let informe = null;
  if (schema === 3) informe = await migrar3a4();
  else if (schema < ESQUEMA) await escribirKV("schema", ESQUEMA);

  const [sesiones, catalogo, rutinas, pesajes, medidas, molestias, ajustes, borrador] = await Promise.all([
    todasSesiones(), leerKV("catalogo"), leerKV("rutinas"), leerKV("pesajes"), leerKV("medidas"), leerKV("molestias"), leerKV("ajustes"), leerKV("borrador")]);
  let b = borrador || null;
  const esp = leerEspejo() || {};
  // Gana lo último que se guardó, aquí o en la réplica (iOS pudo perder la última escritura), también si fue que ya no hay entreno
  if ((esp.cambio || (esp.borrador && esp.borrador.cambio) || 0) > ((b && b.cambio) || 0)) b = esp.borrador || null;
  const estado = { sesiones, catalogo: catalogo || [], rutinas: rutinas || [], pesajes: pesajes || [], medidas: medidas || [], molestias: molestias || [], ajustes: completarAjustes(ajustes), borrador: b, informe };
  if (!estado.ajustes.retirados) await quitarRetirados(estado);
  return estado;
}

/** Una sola vez (`ajustes.retirados`): catálogo y marca van juntos. Si falla, se abre con lo que hay y se reintenta la próxima vez. */
async function quitarRetirados(estado) {
  const cat = catalogoSinRetirados(estado), ajustes = Object.assign({}, estado.ajustes, { retirados: 1 });
  try {
    await tx("kv", "readwrite", (s) => { if (cat.length < estado.catalogo.length) s.kv.put(plano(cat), "catalogo"); s.kv.put(plano(ajustes), "ajustes"); });
    estado.catalogo = cat; estado.ajustes = ajustes;
  } catch (e) { console.warn("Ejercicios retirados:", e); }
}

/**
 * Esquema 3 → 4 en UNA transacción que lee y escribe: copia íntegra en «backup-esquema-v3» (si
 * no existía ya) y en la rotación de copias internas, ajustes completados, medidas vacías y
 * schema = 4. Las sesiones no se reescriben: los campos nuevos son opcionales. Si algo falla no
 * se escribe nada y la próxima apertura lo vuelve a intentar.
 */
export async function migrar3a4(ahora = new Date().toISOString()) {
  let n = 0, error = null;
  await tx(["kv", "sesiones"], "readwrite", (s, t) => {
    const datos = {}, claves = ["catalogo", "rutinas", "pesajes", "ajustes", "medidas", "schema", "backup-esquema-v3"];
    let pend = claves.length + 1;
    const listo = () => {
      if (--pend) return;
      try { escribir(); } catch (e) { error = e; t.abort(); }     // nada a medias: se deshace todo
    };
    const escribir = () => {
      if (datos.schema !== 3) return;                    // otra pestaña ya migró: nada que hacer
      n = datos.sesiones.length;
      const estado = { sesiones: datos.sesiones, catalogo: datos.catalogo || [], rutinas: datos.rutinas || [], pesajes: datos.pesajes || [], ajustes: datos.ajustes || null };
      if (datos["backup-esquema-v3"] === undefined) s.kv.put(plano({ fecha: ahora, esquema: 3, datos: estado }), "backup-esquema-v3");
      const inst = instantanea(estado, "migrar", ahora); inst.esquema = 3;
      rotarRespaldos(s.kv, inst);
      s.kv.put(plano(completarAjustes(datos.ajustes)), "ajustes");
      if (!Array.isArray(datos.medidas)) s.kv.put([], "medidas");
      s.kv.put(ESQUEMA, "schema");
    };
    for (const k of claves) { const q = s.kv.get(k); q.onsuccess = () => { datos[k] = q.result; listo(); }; }
    const q = s.sesiones.getAll(); q.onsuccess = () => { datos.sesiones = q.result; listo(); };
  }).catch((e) => { throw error || e; });
  return { tipo: "esquema4", sesiones: n };
}

export const guardarSesion = (s) => ponerSesion(plano(s));
export const borrarSesion = (id) => quitarSesion(id);
export const guardarCatalogo = (c) => escribirKV("catalogo", plano(c));
export const guardarRutinas = (r) => escribirKV("rutinas", plano(r));
export const guardarPesajes = (p) => escribirKV("pesajes", plano(p));
export const guardarAjustes = (a) => escribirKV("ajustes", plano(a));
export const guardarMedidas = (m) => escribirKV("medidas", plano(m));
export const guardarMolestias = (m) => escribirKV("molestias", plano(m));
/** Puente con el Dashboard (token, última subida, pendiente): clave aparte de los datos, como las copias no se exporta ni entra en ellas. */
export const leerPuente = () => leerKV("puente");
export const guardarPuente = (c) => (c ? escribirKV("puente", plano(c)) : borrarKV("puente"));
/** El entreno en curso va a la réplica (al momento) y a IndexedDB: con que quede en una de las dos no se pierde. */
export async function guardarBorrador(b) {
  const cambio = Date.now(), v = b ? Object.assign(plano(b), { cambio }) : null;
  const replicado = guardarEspejo({ borrador: v, cambio });
  try { await escribirKV("borrador", v); }
  catch (e) { if (!replicado) throw e; console.warn("El entreno en curso solo ha quedado en la réplica:", e.cause); }
}

/**
 * Copias internas: rota respaldo-auto-1 → 2 → 3 y escribe la nueva en la 1, dentro de la
 * transacción `s` que se le pase (así la copia y el cambio que la motiva van juntos).
 */
export function rotarRespaldos(kv, inst) {
  // Las peticiones se encadenan en callbacks (sin await) para que la transacción siga viva:
  // la 2 pasa a la 3, la 1 a la 2 y la nueva entra en la 1
  const sig = (i) => {
    if (i < 0) { kv.put(plano(inst), CLAVES_RESPALDO[0]); return; }
    const q = kv.get(CLAVES_RESPALDO[i]);
    q.onsuccess = () => { if (q.result !== undefined) kv.put(q.result, CLAVES_RESPALDO[i + 1]); sig(i - 1); };
  };
  sig(CLAVES_RESPALDO.length - 2);
}

/** Copia interna ahora (tras N sesiones nuevas, antes de importar, restaurar o migrar). */
export const respaldoAuto = (estado, motivo) => tx("kv", "readwrite", (s) => { rotarRespaldos(s.kv, instantanea(estado, motivo)); s.kv.put(0, "respaldo-contador"); });

/** Cuenta una sesión nueva; devuelve cuántas van desde la última copia interna. */
export async function contarSesionNueva() {
  const n = ((await leerKV("respaldo-contador")) || 0) + 1;
  await escribirKV("respaldo-contador", n);
  return n;
}

/** Copias internas disponibles (sin los datos), de la más reciente a la más antigua. */
export async function listarRespaldos() {
  const out = [];
  for (const k of [...CLAVES_RESPALDO, "respaldo-importacion", CLAVE_EJERCICIO]) {
    const r = await leerKV(k);
    if (!r) continue;
    const datos = r.datos || r;      // respaldo-importacion de la versión 2 guarda los datos sueltos
    out.push({ clave: k, fecha: r.fecha || null, motivo: r.motivo || (k === "respaldo-importacion" ? "importar" : null),
      sesiones: Array.isArray(datos.sesiones) ? datos.sesiones.length : 0, bytes: r.bytes || JSON.stringify(datos).length });
  }
  return out;
}

/** Datos de una copia interna, con la forma de una copia exportada (para validarla antes de usarla). */
export async function leerRespaldo(clave) {
  const r = await leerKV(clave);
  if (!r) return null;
  const d = r.datos || r;
  const esq = r.esquema || 3;
  const out = { app: "gym", version: esq >= 4 ? 3 : 2, esquema: esq, exportado: r.fecha, sesiones: d.sesiones, catalogo: d.catalogo, rutinas: d.rutinas, pesajes: d.pesajes, ajustes: d.ajustes };
  if (d.medidas) out.medidas = d.medidas;
  if (d.molestias) out.molestias = d.molestias;
  return out;
}

/**
 * Reemplaza todos los datos por los de una copia. Antes, en la misma transacción, guarda los
 * actuales en «respaldo-importacion» y en la rotación de copias internas (o en «respaldo-ejercicio» si
 * el motivo es renombrar, unir o borrar un ejercicio).
 */
export async function reemplazarTodo(m, actual, motivo = "importar") {
  await tx(["kv", "sesiones"], "readwrite", (s) => {
    // Renombrar, unir o borrar un ejercicio guarda su copia en una ranura propia: no gasta la rotación ni el «deshacer importación»
    if (motivo === "ejercicio") s.kv.put(plano(instantanea(actual, motivo)), CLAVE_EJERCICIO);
    else {
      s.kv.put(plano({ fecha: new Date().toISOString(), sesiones: actual.sesiones, catalogo: actual.catalogo, rutinas: actual.rutinas,
        pesajes: actual.pesajes, medidas: actual.medidas || [], molestias: actual.molestias || [], ajustes: actual.ajustes }), "respaldo-importacion");
      rotarRespaldos(s.kv, instantanea(actual, motivo));
    }
    s.sesiones.clear();
    for (const ses of m.sesiones) s.sesiones.put(plano(ses));
    s.kv.put(plano(m.catalogo), "catalogo");
    s.kv.put(plano(m.rutinas), "rutinas");
    s.kv.put(plano(m.pesajes), "pesajes");
    s.kv.put(plano(m.ajustes), "ajustes");
    s.kv.put(plano(m.medidas || []), "medidas");
    s.kv.put(plano(m.molestias || []), "molestias");
    s.kv.put(ESQUEMA, "schema");
  });
}

/** Estado del almacenamiento: persistente o no, y espacio usado. */
export async function estadoAlmacen() {
  const r = { persistente: null, usado: null, cuota: null };
  try { if (navigator.storage && navigator.storage.persisted) r.persistente = await navigator.storage.persisted(); } catch (e) {}
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); r.usado = e.usage; r.cuota = e.quota; } } catch (e) {}
  return r;
}
export async function pedirPersistencia() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
  return false;
}
