// Qué toca y cuánto: la rutina siguiente a la última hecha, la sesión con la que se compara cada ejercicio y el
// objetivo de cada serie (una repetición más que la vez anterior o, si ya cabe en el rango, el siguiente peso). Puro.
import { canon } from "./nombres.js";
import { epley, cuentaSerie, cargaTotal, pesoCorporalEn } from "./sesiones.js";

const PASO = 2.5;
const r2 = (v) => Math.round(v * 100) / 100;
const orden = (s) => (s.fecha || "") + " " + (s.inicio || "");
const hecha = (st) => st.hecha !== false && st.tipo !== "calentamiento" && Number(st.reps) > 0;

/** Rutina que toca: la siguiente, en el orden de la lista, a la de la última sesión. Sin sesiones de ninguna, la primera. */
export function rutinaQueToca(rutinas, sesiones) {
  const lista = (rutinas || []).filter((r) => r.ejercicios.length);
  if (!lista.length) return null;
  let ultima = null, i = -1;
  for (const s of sesiones || []) {
    if (!s.rutina || (ultima && orden(s) <= orden(ultima))) continue;
    const j = lista.findIndex((r) => canon(r.nombre) === canon(s.rutina));
    if (j >= 0) { ultima = s; i = j; }
  }
  return lista[(i + 1) % lista.length];
}

/** Las rutinas con ejercicios en el orden en que tocan, empezando por la siguiente a la última hecha. */
export function rotacion(rutinas, sesiones) {
  const con = (rutinas || []).filter((r) => r.ejercicios.length), i = Math.max(0, con.indexOf(rutinaQueToca(rutinas, sesiones)));
  return con.slice(i).concat(con.slice(0, i));
}

/** Última sesión de una rutina, o null. */
export function ultimaDeRutina(sesiones, nombre) {
  let r = null;
  for (const s of sesiones || []) if (s.rutina && canon(s.rutina) === canon(nombre) && (!r || orden(s) > orden(r))) r = s;
  return r;
}

/**
 * Sesión con la que se compara un ejercicio: la última de la misma rutina en que se hizo y, si no hay, la última de
 * cualquiera. `antes` deja fuera esa sesión y las posteriores (para mirar una que ya está guardada).
 * @returns {{ses:object, series:object[]}|null}
 */
export function vezAnterior(sesiones, ejercicioId, rutina = null, antes = null) {
  let misma = null, otra = null;
  for (const s of sesiones || []) {
    if (antes && (s.id === antes.id || orden(s) >= orden(antes))) continue;
    const series = (s.ejercicios || []).filter((e) => e.ejercicioId === ejercicioId).flatMap((e) => (e.series || []).filter(hecha));
    if (!series.length) continue;
    if (rutina && s.rutina && canon(s.rutina) === canon(rutina)) { if (!misma || orden(s) > orden(misma.ses)) misma = { ses: s, series }; }
    else if (!otra || orden(s) > orden(otra.ses)) otra = { ses: s, series };
  }
  return misma || otra;
}

/** Pesos distintos apuntados en el ejercicio, de menor a mayor. */
export function pesosUsados(sesiones, ejercicioId) {
  const out = new Set();
  for (const s of sesiones || []) for (const e of s.ejercicios || []) {
    if (e.ejercicioId === ejercicioId) for (const st of e.series || []) if (hecha(st) && Number(st.peso) > 0) out.add(r2(Number(st.peso)));
  }
  return [...out].sort((a, b) => a - b);
}

/** Salto de peso: el que tenga puesto el ejercicio, el menor hueco entre los pesos que usas en él o el general. */
export function pasoDe(ej, pesos, general) {
  if (ej && ej.incremento > 0) return ej.incremento;
  let paso = null;
  for (let i = 1; i < pesos.length; i++) { const d = r2(pesos[i] - pesos[i - 1]); if (paso == null || d < paso) paso = d; }
  return paso || (general > 0 ? general : PASO);
}

/** Peso vecino (teclas − y +): el que ya has usado si queda a menos de salto y medio; si no, un salto. */
export function pesoVecino(peso, dir, pesos, paso) {
  const usados = (pesos || []).filter((p) => (p - peso) * dir > 1e-9 && Math.abs(p - peso) <= paso * 1.5 + 1e-9);
  return usados.length ? (dir > 0 ? usados[0] : usados[usados.length - 1]) : Math.max(0, r2(peso + dir * paso));
}

/**
 * Objetivo de una serie a partir de la misma serie de la vez anterior.
 *   · una repetición más con el mismo peso;
 *   · el siguiente peso cuando ya se llegó al tope del rango y, a igual 1RM estimado, las repeticiones que salen con él
 *     siguen dentro del rango (con lastre o asistencia no hay 1RM que comparar: se empieza por el mínimo);
 *   · en descarga, el mismo peso y sin pasar del mínimo del rango.
 */
export function objetivoSerie(ant, { rango = null, pesos = [], paso = PASO, modo = "total", descarga = false } = {}) {
  if (!ant || !(Number(ant.reps) > 0)) return null;
  const peso = Number(ant.peso) || 0, reps = Number(ant.reps);
  if (descarga) return { peso, reps: rango ? Math.min(reps, rango.min) : reps, sube: false };
  if (rango && reps >= rango.max && (peso > 0 || modo === "lastre")) {
    const otro = pesoVecino(peso, modo === "asistido" ? -1 : 1, pesos, paso);
    const salen = modo === "total" ? Math.floor(30 * (epley(peso, reps) / otro - 1) + 1e-6) : rango.min;
    if (salen >= rango.min) return { peso: otro, reps: Math.min(rango.max, salen), sube: true };
  }
  return { peso, reps: reps + 1, sube: false };
}

/** ¿Cae `dia` en un bloque de descarga que incluya el grupo? */
export const enDescarga = (bloques, grupo, dia) => (bloques || []).some((b) => canon(b.tipo) === "deload" && dia >= b.inicio && dia <= b.fin &&
  (!(b.grupos || []).length || b.grupos.some((g) => canon(g) === canon(grupo || ""))));

/**
 * Lo que hace falta para poner objetivos a un ejercicio: su ficha, la sesión con la que se compara, los pesos que usas en
 * él, el salto, el rango y si `hoy` está en descarga (sin `hoy`, no se mira).
 */
export function referenciaDe({ sesiones, catalogo, ajustes }, ejercicioId, { rutina = null, antes = null, hoy = null } = {}) {
  const cat = catalogo.find((c) => c.id === ejercicioId) || null, pesos = pesosUsados(sesiones, ejercicioId);
  return { cat, modo: (cat && cat.modoCarga) || "total", ant: vezAnterior(sesiones, ejercicioId, rutina, antes), pesos,
    paso: pasoDe(cat, pesos, ajustes.entreno.pasoPeso), rango: (cat && cat.rangoReps) || null, descarga: !!hoy && enDescarga(ajustes.bloques, cat && cat.grupo, hoy) };
}

/** Mejor serie (por 1RM estimado) de una lista, con la carga que mueve de verdad (`carga` suma el peso corporal con lastre). */
export function mejorSerie(series, carga = (kg) => kg) {
  let m = null;
  for (const st of series || []) {
    if (!cuentaSerie(st)) continue;
    const rm = epley(carga(Number(st.peso) || 0), Number(st.reps) || 0);
    if (!m || rm > m.rm || (rm === m.rm && st.reps > m.serie.reps)) m = { serie: st, rm };
  }
  return m;
}

/**
 * Mejores marcas de un ejercicio en las sesiones que cumplan `filtro`: 1RM estimado y peso (0 si no hay ninguna).
 * @param {(kg:number, dia:string)=>number} carga  de lo apuntado a la carga que mueve
 */
export function marcasDe(sesiones, ejercicioId, carga = (kg) => kg, filtro = () => true) {
  let rm = 0, peso = 0;
  for (const s of sesiones || []) {
    if (!filtro(s)) continue;
    for (const e of s.ejercicios || []) if (e.ejercicioId === ejercicioId) for (const st of e.series || []) {
      if (!cuentaSerie(st)) continue;
      const w = carga(Number(st.peso) || 0, s.fecha);
      rm = Math.max(rm, epley(w, Number(st.reps) || 0)); if (Number(st.reps) > 0) peso = Math.max(peso, w);
    }
  }
  return { rm, peso };
}

/** ¿Supera una serie las marcas anteriores? Igualar no es superar, y sin marcas no hay récord. */
export const superaMarcas = (m, kg, reps) => m.rm > 0 && kg > 0 && reps > 0 && (kg > m.peso + 1e-9 || epley(kg, reps) > m.rm + 1e-9);

/** Ids de los ejercicios de una sesión que superaron todas las anteriores (la misma regla que `prsDelDia`, sin esperar al análisis). */
export function recordsDeSesion(ses, sesiones, cargaDe = () => (kg) => kg) {
  const antes = (s) => s.id !== ses.id && s.fecha < ses.fecha, out = [];
  for (const id of new Set(ses.ejercicios.map((e) => e.ejercicioId))) {
    const carga = cargaDe(id), m = marcasDe(sesiones, id, carga, antes);
    if (ses.ejercicios.some((e) => e.ejercicioId === id && e.series.some((st) => cuentaSerie(st) && superaMarcas(m, carga(Number(st.peso) || 0, ses.fecha), Number(st.reps) || 0)))) out.push(id);
  }
  return out;
}

/**
 * Una sesión frente a las anteriores, ejercicio a ejercicio: la mejor serie, cuánto cambia (en %) el 1RM que da frente a la
 * vez anterior y si bate todas las marcas (un récord de peso con menos repeticiones puede dar un 1RM algo menor: va sin %).
 * @returns {{ e:object, modo:string, mejor:object|null, pct:number|null, record:boolean, ant:object|null }[]}
 */
export function compararSesion(ses, { sesiones, catalogo, pesajes }) {
  const modoDe = (id) => (catalogo.find((c) => c.id === id) || {}).modoCarga || "total";
  const cargaDe = (id) => { const modo = modoDe(id); return (kg, dia) => cargaTotal(modo, kg, modo === "total" ? null : pesoCorporalEn(pesajes, dia)); };
  const records = recordsDeSesion(ses, sesiones, cargaDe);
  return ses.ejercicios.map((e) => {
    const carga = cargaDe(e.ejercicioId), ant = vezAnterior(sesiones, e.ejercicioId, ses.rutina, ses);
    const m = mejorSerie(e.series, (kg) => carga(kg, ses.fecha)), a = ant && mejorSerie(ant.series, (kg) => carga(kg, ant.ses.fecha));
    const pct = m && a && a.rm > 0 && m.rm > 0 ? Math.round((m.rm / a.rm - 1) * 100) : null, record = records.includes(e.ejercicioId);
    return { e, modo: modoDe(e.ejercicioId), mejor: m && m.serie, pct: record && pct < 0 ? null : pct, record, ant };
  });
}
