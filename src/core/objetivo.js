// Qué toca y cuánto: la rutina siguiente a la última hecha, la sesión con la que se compara cada ejercicio y el
// objetivo de cada serie (una repetición más que la vez anterior o, si ya cabe en el rango, el siguiente peso; al volver
// de un parón, menos). Puro.
import { canon } from "./nombres.js";
import { numDia } from "./fechas.js";
import { DIAS_PARON, DIAS_VUELTA } from "./constantes.js";
import { rangoDe } from "./musculos.js";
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
 * Sesión con la que se compara un ejercicio: la última de la misma rutina en que se hizo, salvo que después lo hayas hecho
 * en otra igual o mejor; si no hay, la última de cualquiera. El día que se vuelve de un parón se va más ligero a propósito (`vuelta`) y no sirve para comparar mientras haya
 * otra. `antes` deja fuera esa sesión y las posteriores (para mirar una que ya está guardada).
 * @param {(kg:number, dia:string)=>number} carga  de lo apuntado a la carga que mueve, para saber cuál fue mejor
 * @returns {{ses:object, series:object[]}|null}
 */
export function vezAnterior(sesiones, ejercicioId, rutina = null, antes = null, carga = (kg) => kg) {
  let misma = null, otra = null, ligera = null;
  const ultima = (a, b) => (!a || orden(b.ses) > orden(a.ses) ? b : a);
  for (const s of sesiones || []) {
    if (antes && (s.id === antes.id || orden(s) >= orden(antes))) continue;
    const ejs = (s.ejercicios || []).filter((e) => e.ejercicioId === ejercicioId), x = { ses: s, series: ejs.flatMap((e) => (e.series || []).filter(hecha)) };
    if (!x.series.length) continue;
    if (ejs.some((e) => e.vuelta)) ligera = ultima(ligera, x);
    else if (rutina && s.rutina && canon(s.rutina) === canon(rutina)) misma = ultima(misma, x);
    else otra = ultima(otra, x);
  }
  if (misma && otra && orden(otra.ses) > orden(misma.ses) && llegaA(otra.series, misma.series, (kg) => carga(kg, otra.ses.fecha))) return otra;
  return misma || otra || ligera;
}

const KG_CUERPO = 75;   // sin pesajes, para comparar dos sesiones con lastre o asistencia vale cualquier peso corporal razonable
/** De lo apuntado a la carga que mueve, para elegir entre dos sesiones. */
const cargaPara = (modo, pesajes) => (kg, dia) => cargaTotal(modo, kg, modo === "total" ? null : pesoCorporalEn(pesajes, dia) || KG_CUERPO);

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

const REPS_DE_MAS = 5, REPS_MIN_SALTO = 5;   // pasado el tope del rango en 5, se sube de peso aunque salgan menos del mínimo (pero no menos de 5)
const VUELTA = .9;   // al volver de un parón, un 10 % menos

/** Repeticiones que dan con `kg` el mismo 1RM estimado que `reps` con `peso`. */
const equivalen = (peso, reps, kg) => Math.floor(30 * (epley(peso, reps) / kg - 1) + 1e-6);

/** El peso que puedes poner más cerca de un 10 % menos: a igual distancia, el de abajo. */
function pesoDeVuelta(peso, pesos, paso) {
  const meta = peso * VUELTA;
  let p = peso;
  for (let q; p > meta && (q = pesoVecino(p, -1, pesos, paso)) < p && meta - q <= p - meta + 1e-9;) p = q;
  return p;
}

/**
 * Repeticiones que tocan con `kg` a partir de la misma serie de la vez anterior: con su peso, una más (las mismas si aquello
 * queda lejos: `vieja`); con otro, las que dan el mismo 1RM. Al volver de un parón (`vuelta`), las que dan un 10 % menos, sin
 * pasar de las que hiciste.
 */
export function repsCon(kg, ant, { rango = null, vuelta = false, vieja = false } = {}) {
  const peso = Number(ant.peso) || 0, reps = Number(ant.reps);
  // Sin peso, o con el mismo, da igual cuánto sea: se compara con 1
  if (vuelta) return Math.max(1, Math.min(reps, rango ? rango.max : reps, kg === peso ? equivalen(VUELTA, reps, 1) : equivalen(peso * VUELTA, reps, kg)));
  return kg === peso ? reps + (vieja ? 0 : 1) : Math.max(1, equivalen(peso, reps, kg));
}

/**
 * Objetivo de una serie a partir de la misma serie de la vez anterior.
 *   · una repetición más con el mismo peso;
 *   · el siguiente peso cuando ya se llegó al tope del rango y, a igual 1RM estimado, las repeticiones que salen con él
 *     siguen dentro del rango o ya se pasó del tope en 5: con saltos grandes, como de 7,5 a 10 kg, si no no se subiría nunca (con lastre o asistencia no hay 1RM que comparar: se empieza por el mínimo);
 *   · en descarga, el mismo peso y sin pasar del mínimo del rango;
 *   · al volver de un parón (`vuelta`), un 10 % menos de peso o, si el siguiente de abajo queda lejos, menos repeticiones;
 *   · si aquello fue hace más de tres semanas (`vieja`), lo mismo: primero se iguala.
 */
export function objetivoSerie(ant, { rango = null, pesos = [], paso = PASO, modo = "total", descarga = false, vuelta = false, vieja = false } = {}) {
  if (!ant || !(Number(ant.reps) > 0)) return null;
  const peso = Number(ant.peso) || 0, reps = Number(ant.reps);
  if (vuelta) { const kg = modo === "total" ? pesoDeVuelta(peso, pesos, paso) : peso; return { peso: kg, reps: repsCon(kg, ant, { rango, vuelta }), sube: false }; }
  if (descarga) return { peso, reps: rango ? Math.min(reps, rango.min) : reps, sube: false };
  if (vieja) return { peso, reps, sube: false };
  if (rango && reps >= rango.max && (peso > 0 || modo === "lastre")) {
    const otro = pesoVecino(peso, modo === "asistido" ? -1 : 1, pesos, paso), salen = modo === "total" ? equivalen(peso, reps, otro) : rango.min;
    if (salen >= rango.min || (reps >= rango.max + REPS_DE_MAS && salen >= REPS_MIN_SALTO)) return { peso: otro, reps: Math.min(rango.max, salen), sube: true };
  }
  return { peso, reps: reps + 1, sube: false };
}

/** ¿Cae `dia` en un bloque de descarga que incluya el grupo? */
export const enDescarga = (bloques, grupo, dia) => (bloques || []).some((b) => canon(b.tipo) === "deload" && dia >= b.inicio && dia <= b.fin &&
  (!(b.grupos || []).length || b.grupos.some((g) => canon(g) === canon(grupo || ""))));

const haceMucho = (dia, hoy) => numDia(hoy) - numDia(dia) > DIAS_PARON;

/**
 * Quién vuelve hoy de un parón. Un grupo muscular para si pasa más de tres semanas sin trabajarse, y al volver, la primera vez de
 * cada ejercicio suyo es de vuelta: ese día o en los siguientes. Cuenta el grupo y no el ejercicio, porque uno que haces de tarde en
 * tarde no ha parado si su músculo sigue entrenando.
 * @returns {(ejercicioId: string) => boolean}
 */
export function vuelvenDeParon({ sesiones, catalogo }, hoy, antes = null) {
  const grupos = new Map(catalogo.map((c) => [c.id, canon(c.grupo || "")])), grupo = (id) => grupos.get(id) || id;
  const dias = new Map(), ultima = new Map();   // días en que se trabajó cada grupo y última vez de cada ejercicio
  for (const s of sesiones || []) {
    if (s.fecha > hoy || (antes && s.id === antes.id)) continue;
    for (const { ejercicioId: id, series } of s.ejercicios || []) {
      if (!(series || []).some(cuentaSerie)) continue;
      dias.set(grupo(id), (dias.get(grupo(id)) || new Set()).add(s.fecha));
      if (!(ultima.get(id) >= s.fecha)) ultima.set(id, s.fecha);
    }
  }
  return (id) => {
    const d = [...(dias.get(grupo(id)) || []), hoy].sort(), u = ultima.get(id);
    // El día en que el grupo volvió, si fue hace poco. Lo que nunca se había hecho solo va más ligero ese mismo día
    for (let i = d.length - 1; i > 0 && numDia(hoy) - numDia(d[i]) <= DIAS_VUELTA; i--) if (haceMucho(d[i - 1], d[i])) return u ? u < d[i] : d[i] === hoy;
    return false;
  };
}

/** Series de una sesión de vuelta: la mitad, hacia arriba. */
export const mitadDeSeries = (n) => Math.ceil(n / 2);

/** Ejercicios de una rutina con las series que tocan hoy: las suyas (`objetivo`) o, al volver de un parón, la mitad. */
export function seriesDeHoy(rutina, estado, hoy) {
  const vuelve = vuelvenDeParon(estado, hoy);
  return rutina.ejercicios.map((e) => {
    const objetivo = e.series || 3, vuelta = vuelve(e.ejercicioId);
    return { ejercicioId: e.ejercicioId, rpe: e.rpe, objetivo, series: vuelta ? mitadDeSeries(objetivo) : objetivo, vuelta };
  });
}

/**
 * Lo que hace falta para poner objetivos a un ejercicio: su ficha, la sesión con la que se compara, los pesos que usas en
 * él, el salto, el rango y, si se dice qué día es `hoy`, si está en descarga, si vuelve de un parón y si aquella sesión queda lejos.
 */
export function referenciaDe({ sesiones, catalogo, ajustes, pesajes }, ejercicioId, { rutina = null, antes = null, hoy = null } = {}) {
  const cat = catalogo.find((c) => c.id === ejercicioId) || null, modo = (cat && cat.modoCarga) || "total", pesos = pesosUsados(sesiones, ejercicioId);
  const ant = vezAnterior(sesiones, ejercicioId, rutina, antes, cargaPara(modo, pesajes));
  return { cat, modo, ant, pesos, paso: pasoDe(cat, pesos, ajustes.entreno.pasoPeso), rango: rangoDe(cat),
    descarga: !!hoy && enDescarga(ajustes.bloques, cat && cat.grupo, hoy), vuelta: !!hoy && vuelvenDeParon({ sesiones, catalogo }, hoy, antes)(ejercicioId),
    vieja: !!hoy && !!ant && haceMucho(ant.ses.fecha, hoy) };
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

/** ¿Llega la mejor serie de una lista a la mejor de otra? Sin peso no hay 1RM y mandan las repeticiones. */
export function llegaA(series, otras, carga) {
  const a = mejorSerie(series, carga), b = mejorSerie(otras, carga);
  return !b || (!!a && (a.rm > b.rm + 1e-9 || (Math.abs(a.rm - b.rm) <= 1e-9 && a.serie.reps >= b.serie.reps)));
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
 * Lo que se hizo más ligero al volver de un parón no se compara.
 * @returns {{ e:object, modo:string, mejor:object|null, pct:number|null, record:boolean, ant:object|null }[]}
 */
export function compararSesion(ses, { sesiones, catalogo, pesajes }) {
  const modoDe = (id) => (catalogo.find((c) => c.id === id) || {}).modoCarga || "total";
  const cargaDe = (id) => { const modo = modoDe(id); return (kg, dia) => cargaTotal(modo, kg, modo === "total" ? null : pesoCorporalEn(pesajes, dia)); };
  const records = recordsDeSesion(ses, sesiones, cargaDe);
  return ses.ejercicios.map((e) => {
    const carga = cargaDe(e.ejercicioId), ant = e.vuelta ? null : vezAnterior(sesiones, e.ejercicioId, ses.rutina, ses, cargaPara(modoDe(e.ejercicioId), pesajes));
    const m = mejorSerie(e.series, (kg) => carga(kg, ses.fecha)), a = ant && mejorSerie(ant.series, (kg) => carga(kg, ant.ses.fecha));
    const pct = m && a && a.rm > 0 && m.rm > 0 ? Math.round((m.rm / a.rm - 1) * 100) : null, record = records.includes(e.ejercicioId);
    return { e, modo: modoDe(e.ejercicioId), mejor: m && m.serie, pct: record && pct < 0 ? null : pct, record, ant };
  });
}
