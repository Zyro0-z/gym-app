// Sesiones: qué series cuentan, volumen, 1RM estimado, descanso real y fiabilidad de la duración.
import { canon } from "./nombres.js";
import { implementosDe } from "./musculos.js";
import { minutosDelDia, segundosDelDia } from "./fechas.js";
import { fmt, leerNumero } from "./formato.js";
import { MAX_DURACION_MIN, MAX_MIN_POR_SERIE, TOLERANCIA_MIN, REPS_UMBRAL_FIABILIDAD_1RM } from "./constantes.js";

/** 1RM estimado (Epley; con 1 repetición, el propio peso). */
/** 1RM de Epley. Con 1 repetición es el propio peso; entre 1 y 2 (RIR a medios puntos) se interpola para que no haya salto. */
export const epley = (w, r) => (w <= 0 || r <= 0 ? 0 : r <= 1 ? w : r < 2 ? w * (1 + (r - 1) / 15) : w * (1 + r / 30));
export const pocoFiable = (reps) => Number(reps) > REPS_UMBRAL_FIABILIDAD_1RM;

const CUENTA = { normal: true, fallo: true };
const TIPO_EJ = { peso: "weight", reps: "reps", duracion: "duration", temporizador: "timer" };

function umbralesDe(C, rutina) {
  const u = rutina ? C.umbrales.get(canon(rutina)) : null;
  return { plantilla: u ? u.plantilla : null,
    maxDur: u && u.maxDur != null ? u.maxDur : MAX_DURACION_MIN, maxSerie: u && u.maxSerie != null ? u.maxSerie : MAX_MIN_POR_SERIE,
    durPropio: !!(u && u.maxDur != null), seriePropio: !!(u && u.maxSerie != null) };
}

/** ¿Es fiable la duración? Cota superior, coherencia con inicio→fin y minutos por serie. */
export function evaluarDuracion(C, s, seriesContadas) {
  const u = umbralesDe(C, s.rutina);
  const deQuien = (propio) => (propio ? " de la rutina «" + u.plantilla + "»" : "");
  const d = s.duracion == null ? NaN : Number(s.duracion);
  const ini = minutosDelDia(s.inicio), fin = minutosDelDia(s.fin);
  let rango = null;
  if (ini != null && fin != null) { rango = fin - ini; if (rango < 0) rango += 1440; }
  if (!Number.isFinite(d) || d <= 0) return { min: null, fiable: false, motivo: "sin duración", codigo: "sinDato" };
  if (d > u.maxDur) return { min: d, fiable: false, codigo: "irreal",
    motivo: "irreal: " + fmt(d) + " min supera el umbral" + deQuien(u.durPropio) + " de " + fmt(u.maxDur) + " min" };
  if (rango != null && Math.abs(d - rango) > TOLERANCIA_MIN) return { min: d, fiable: false, codigo: "inconsistente",
    motivo: "inconsistente: la duración dice " + fmt(d) + " min pero inicio→fin son " + fmt(rango) + " min" };
  if (seriesContadas > 0 && d / seriesContadas > u.maxSerie) return { min: d, fiable: false, codigo: "sospechosa",
    motivo: "sospechosa: " + fmt(d / seriesContadas, 1) + " min por serie (máx " + fmt(u.maxSerie, Number.isInteger(u.maxSerie) ? 0 : 1) + deQuien(u.seriePropio) + ")" };
  return { min: d, fiable: true, motivo: null, codigo: null };
}

/** Sesiones normalizadas, de la más reciente a la más antigua. */
/** Carga del sistema: con «lastre» el peso corporal + lo apuntado; con «asistido», el peso corporal − la ayuda; en otro caso, lo apuntado. Sin peso corporal conocido, 0. */
export function cargaTotal(modo, anotado, kgCorporal) {
  if (modo === "lastre") return kgCorporal ? kgCorporal + anotado : 0;
  if (modo === "asistido") return kgCorporal ? Math.max(0, kgCorporal - anotado) : 0;
  return anotado;
}
/** Peso corporal (kg) vigente el `dia`: el último pesaje de ese día o anterior, o el más antiguo si todos son posteriores. null si no hay pesajes. */
export function pesoCorporalEn(pesajes, dia) {
  const l = (pesajes || []).slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  let r = null;
  for (const x of l) { if (x.fecha <= dia) r = x; else break; }
  return (r || l[0] || { kg: null }).kg;
}

/** Kg de volumen por kg apuntado y repetición: ×2 con dos mancuernas (se apunta una) y ×2 si se apunta por lado. */
export const factorVolumen = (ej) => implementosDe(ej) * (ej && ej.unilateral ? 2 : 1);

/** Serie que cuenta para series y volumen: hecha, normal o al fallo, con repeticiones o segundos. */
export const cuentaSerie = (st) => st.hecha !== false && (!st.tipo || st.tipo === "normal" || st.tipo === "fallo") && (st.reps > 0 || st.segundos > 0);

/**
 * Series y volumen de una sesión guardada, con el mismo criterio que el análisis (modo de carga y factor de volumen).
 * @param {object} s sesión del modelo
 * @param {object[]|Map} catalogo
 * @param {{fecha,kg}[]} [pesajes]
 * @returns {{series:number, volumen:number, porEjercicio:{series:number, volumen:number}[]}}
 */
export function totalesSesion(s, catalogo, pesajes = []) {
  const cat = catalogo instanceof Map ? catalogo : new Map((catalogo || []).map((c) => [c.id, c]));
  let series = 0, volumen = 0;
  const porEjercicio = (s.ejercicios || []).map((e) => {
    const c = cat.get(e.ejercicioId) || cat.get(canon(e.nombre || "")) || null, modo = (c && c.modoCarga) || "total";
    const bw = modo === "total" ? null : pesoCorporalEn(pesajes, s.fecha), f = factorVolumen(c || { nombre: e.nombre || e.ejercicioId });
    let n = 0, vol = 0;
    for (const st of e.series || []) {
      if (!cuentaSerie(st)) continue;
      n++;
      const w = cargaTotal(modo, Number(st.peso) || 0, bw), r = Number(st.reps) || 0;
      if (w > 0 && r > 0) vol += w * r * f;
    }
    series += n; volumen += vol;
    return { series: n, volumen: vol };
  });
  return { series, volumen, porEjercicio };
}

/** Volumen de un entreno en curso: solo las series marcadas como hechas, con el mismo cálculo que `totalesSesion`. */
export function volumenBorrador(d, catalogo, pesajes = [], fecha = null) {
  const ejercicios = (d.ejercicios || []).map((e) => ({ ejercicioId: e.ejercicioId, nombre: e.nombre, series: (e.series || []).filter((st) => st.hecha)
    .map((st) => ({ peso: leerNumero(st.peso) || 0, reps: leerNumero(st.reps) || 0, segundos: st.segundos, tipo: st.tipo || "normal", hecha: true })) }));
  return totalesSesion({ fecha, ejercicios }, catalogo, pesajes).volumen;
}

const OLVIDO_MS = 10 * 60000;
/** Fin por defecto de un entreno: ahora o, si hace más de 10 min de la última serie (se te olvidó terminar), la hora de esa serie. */
export const finPorDefecto = (ultima, ahora) => (ultima && ahora - ultima > OLVIDO_MS ? ultima : ahora);

const SEG_POR_REP = 3, DESCANSO_MIN = 10, DESCANSO_MAX = OLVIDO_MS / 1000, DIA_S = 86400;
/**
 * Descanso real de una sesión, en segundos: de marcar una serie a marcar la siguiente, menos lo que dura esta (sus segundos o
 * unos 3 por repetición, el doble si se hace un lado y luego el otro). Pasar de un ejercicio a otro va aparte (`entre`).
 * De varias series marcadas seguidas solo es real la hora de la última, y más de 10 minutos ya no es descanso.
 * @returns {{ media:number|null, entre:number|null, ejercicios:{ media:number|null, tras:(number|null)[] }[] }}
 *   tras[j]: lo que descansaste entre la serie j y la siguiente · null donde no se sabe
 */
export function descansosDe(ses, catalogo) {
  const marcas = ses.ejercicios.flatMap((e, i) => {
    const lados = (catalogo.find((c) => c.id === e.ejercicioId) || {}).unilateral ? 2 : 1;
    return e.series.map((st, j) => ({ i, j, t: segundosDelDia(st.hora), dura: Number(st.segundos) || Number(st.reps) * SEG_POR_REP * lados }));
  }).filter((m) => m.t != null);
  const ultima = Math.max(...marcas.map((m) => m.t));
  for (const m of marcas) if (ultima - m.t > DIA_S / 2) m.t += DIA_S;   // la sesión cruzó la medianoche
  marcas.sort((a, b) => a.t - b.t);
  const huecos = [], tras = ses.ejercicios.map((e) => e.series.map(() => null));   // hueco: n descansos de `seg` s en el ejercicio i, o al pasar a otro (i null)
  let a = -1;
  marcas.forEach((m, b) => {
    const sig = marcas[b + 1];
    if (sig && sig.t - m.t < sig.dura + DESCANSO_MIN) return;   // no da tiempo a hacer la siguiente: se marcaron seguidas
    if (a >= 0) {
      const tramo = marcas.slice(a, b + 1), n = b - a, mismo = tramo.every((x) => x.i === m.i);
      const seg = (m.t - tramo[0].t - tramo.slice(1).reduce((s, x) => s + x.dura, 0)) / n;
      if (seg >= DESCANSO_MIN && seg <= DESCANSO_MAX && (mismo || n === 1)) {
        huecos.push({ i: mismo ? m.i : null, seg, n });
        if (mismo && m.j === tramo[0].j + 1) tras[m.i][m.j - 1] = seg;
      }
    }
    a = b;
  });
  const media = (l) => (l.length ? l.reduce((s, x) => s + x.seg * x.n, 0) / l.reduce((s, x) => s + x.n, 0) : null);
  return { media: media(huecos.filter((x) => x.i !== null)), entre: media(huecos.filter((x) => x.i === null)),
    ejercicios: tras.map((l, i) => ({ media: media(huecos.filter((x) => x.i === i)), tras: l })) };
}

export function leerSesiones(C) {
  const orden = (C.modelo.sesiones || []).slice().sort((a, b) =>
    (b.fecha ? Date.parse(b.fecha) : 0) - (a.fecha ? Date.parse(a.fecha) : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return orden.map((s) => {
    let series = 0, volumen = 0, descartadas = 0, sinPeso = 0;
    const ejercicios = (s.ejercicios || []).map((ex) => {
      const k = ex.ejercicioId;
      const cat = C.catalogo.get(k);
      const nombre = ex.nombre || (cat ? cat.nombre : k);
      const tipoEj = TIPO_EJ[ex.tipo || (cat && cat.tipoAncla) || "peso"] || ex.tipo;
      const unilateral = C.unilateral(canon(nombre));
      const factor = (unilateral ? 2 : 1) * implementosDe(cat || { nombre });
      // Peso corporal: con «lastre» la carga del sistema es el peso corporal + el lastre; con «asistido», el peso corporal − la ayuda.
      // Sin ningún pesaje conocido no hay carga calculable y la serie cuenta solo como serie (sin 1RM ni volumen).
      const modo = (cat && cat.modoCarga) || "total";
      const bw = modo === "total" ? null : (C.pesoEn(s.fecha) || (C.peso.registros || [])[0] || null);
      const cargaDe = (peso) => cargaTotal(modo, peso, bw ? bw.kg : null);
      const sets = [];
      for (const st of ex.series || []) {
        if (st.hecha === false) continue;
        const tipo = st.tipo || "normal";
        const segundos = Number(st.segundos) || 0, pesoAnotado = Number(st.peso) || 0, reps = Number(st.reps) || 0;
        const peso = cargaDe(pesoAnotado);
        const paraSeries = !!CUENTA[tipo] && (tipoEj === "duration" ? segundos > 0 : reps > 0);
        const paraPR = paraSeries && tipoEj !== "duration" && peso > 0 && reps > 0;
        sets.push({ peso, reps, segundos, tipo, tipoEj, paraSeries, paraPR, unilateral, ...(modo === "total" ? {} : { modoCarga: modo, anotado: pesoAnotado }),
          volumen: paraPR ? peso * reps * factor : 0, oneRM: paraPR ? epley(peso, reps) : 0,
          ...(typeof st.rpe === "number" && st.rpe >= 5 && st.rpe <= 10 ? { rpe: st.rpe } : {}) });
        if (paraSeries) { series += 1; volumen += paraPR ? peso * reps * factor : 0; if (!paraPR) sinPeso += 1; }
        else descartadas += 1;
      }
      return { nombre: String(nombre).trim(), k: canon(nombre), tipoEj, unilateral, sets, ...(ex.vuelta ? { vuelta: true } : {}) };
    });
    return { id: s.id, dia: s.fecha || null, rutina: s.rutina || null, plantilla: s.rutina ? String(s.rutina) : "—",
      ejercicios, series, volumen, descartadas, sinPeso, dur: evaluarDuracion(C, s, series), ref: s };
  });
}

/** Todas las series realizadas (también sin peso: cuentan para su grupo). */
export function todasLasSeries(C, SESIONES) {
  const out = [];
  for (const s of SESIONES) for (const ex of s.ejercicios) for (const st of ex.sets)
    if (st.paraSeries) out.push({ st, ejercicio: ex.nombre, k: ex.k, grupo: C.grupoDe(ex.nombre), dia: s.dia, ses: s, ...(ex.vuelta ? { vuelta: true } : {}) });
  return out;
}

/** Agregado por ejercicio: series, volumen, PRs e historial de mejor 1RM por sesión. */
export function porEjercicio(C, TODAS) {
  const porEj = new Map();
  for (const x of TODAS) {
    let e = porEj.get(x.k);
    if (!e) {
      const cat = C.catalogo.get(x.k);
      e = { k: x.k, nombre: cat ? cat.nombre : x.ejercicio, grupo: x.grupo, ser: 0, serSinPeso: 0, vol: 0, unilateral: C.unilateral(x.k),
            pesoMax: null, rmMax: null, sesiones: new Map() };
      porEj.set(x.k, e);
    }
    e.ser += 1;
    e.vol += x.st.volumen;
    if (!x.st.paraPR) { e.serSinPeso += 1; continue; }
    if (!e.pesoMax || x.st.peso > e.pesoMax.st.peso || (x.st.peso === e.pesoMax.st.peso && x.st.reps > e.pesoMax.st.reps)) e.pesoMax = x;
    if (!e.rmMax || x.st.oneRM > e.rmMax.st.oneRM) e.rmMax = x;
    if (x.dia) {
      const s = e.sesiones.get(x.dia) || { dia: x.dia, mejorRM: 0, mejorRMReps: 0, vol: 0, ser: 0, series: [] };
      if (x.st.oneRM > s.mejorRM) { s.mejorRM = x.st.oneRM; s.mejorRMReps = x.st.reps; }
      s.vol += x.st.volumen; s.ser += 1;
      s.series.push(x.st);
      if (x.vuelta) s.vuelta = true;
      e.sesiones.set(x.dia, s);
    }
  }
  const lista = Array.from(porEj.values());
  for (const e of lista) e.hist = Array.from(e.sesiones.values()).sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  return lista;
}

/**
 * Récords de un día: ejercicios que ese día superaron su mejor 1RM estimado o su mayor peso de todos los días anteriores.
 * Igualar una marca no es superarla, y la primera vez que se hace un ejercicio no hay ninguna que superar.
 */
export function prsDelDia(EJERCICIOS, dia) {
  const out = [], tope = (h) => h.series.reduce((m, st) => Math.max(m, st.peso), 0);
  for (const e of EJERCICIOS) {
    const hoy = e.hist.find((h) => h.dia === dia), antes = e.hist.filter((h) => h.dia < dia);
    if (!hoy || !antes.length) continue;
    const rm = hoy.mejorRM > Math.max(...antes.map((h) => h.mejorRM)) + 1e-9 ? hoy.mejorRM : null;
    const peso = tope(hoy) > Math.max(...antes.map(tope)) + 1e-9 ? tope(hoy) : null;
    if (rm != null || peso != null) out.push({ e, peso, rm, reps: hoy.mejorRMReps });
  }
  return out;
}

/**
 * Empareja cada serie de hoy con la de la vez anterior del mismo tipo: calentamientos con calentamientos y series de
 * trabajo con series de trabajo, en orden. Devuelve un array del largo de `actuales` (null donde no hay pareja).
 */
export function alinearAnteriores(actuales, anteriores) {
  const esCal = (s) => !!s && s.tipo === "calentamiento";
  const cal = (anteriores || []).filter(esCal), trab = (anteriores || []).filter((s) => s && !esCal(s));
  let c = 0, t = 0;
  return (actuales || []).map((s) => (esCal(s) ? cal[c++] : trab[t++]) || null);
}
