// Estado compartido del entrenamiento (E.app, E.M, …) y utilidades pequeñas.

/**
 * Estado compartido por los módulos del entrenamiento. M: lo que hay abierto:
 *   modo "entreno" | "edicion" · d borrador · i ejercicio a la vista · sel serie elegida a mano (null: la que toca) ·
 *   refs referencias por ejercicio (serie.js) · capa, cab, tramos, cuerpo, panel: partes de la pantalla.
 */
export const E = { app: null, M: null, barraMin: null, tickMin: 0, wake: null, guardarT: 0 };

export const copiar = (x) => JSON.parse(JSON.stringify(x));

/** Número → texto con coma; lo que no hay es "". */
export const aTexto = (n) => (n === null || n === undefined || n === "" ? "" : String(n).replace(".", ","));

export const hhmm = (ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };

export const hhmmss = (ms) => hhmm(ms) + ":" + String(new Date(ms).getSeconds()).padStart(2, "0");

export const fechaLocal = (ms) => { const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

export const vacia = () => ({ peso: "", reps: "", tipo: "normal", hecha: false });

export const CLAVE_MIN = "gym-entreno-minimizado";

export function leerMin() { try { return localStorage.getItem(CLAVE_MIN) === "1"; } catch (e) { return false; } }

export function marcarMin(v) { try { if (v) localStorage.setItem(CLAVE_MIN, "1"); else localStorage.removeItem(CLAVE_MIN); } catch (e) {} }

export const deCatalogo = (id) => E.app.store.estado.catalogo.find((x) => x.id === id) || null;

/** `{ tipo: "reps" }` si el catálogo dice que el ejercicio solo apunta repeticiones; `{}` en otro caso (peso y repeticiones). */
export function tipoDeCatalogo(ejercicioId) {
  const c = deCatalogo(ejercicioId);
  return c && c.tipoAncla === "reps" ? { tipo: "reps" } : {};
}

export function nombreDe(id, porDefecto) { const c = deCatalogo(id); return c ? c.nombre : porDefecto || id; }

export const contarHechas = (d) => d.ejercicios.reduce((a, e) => a + e.series.filter((s) => s.hecha).length, 0);
