// Fatiga acumulada: el e1RM (ajustado por RPE) de las últimas sesiones de un ejercicio cae por debajo de lo
// habitual más allá del ruido personal, varias veces seguidas. Es la señal para una descarga reactiva, en
// lugar de descargar cada N semanas: una semana de descarga programada no mejoró la hipertrofia y restó algo
// de fuerza (Coleman y cols., 2024), y el consenso de práctica es descargar según la fatiga (Bell y cols., 2023). Puro.
import { e1rmAjustado } from "./rpe.js";
import { ruidoE1rm } from "./prescripcion.js";
import { numDia, masDias } from "./fechas.js";
import { DIAS_PARON } from "./constantes.js";

const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
export const BASE = 4, SEGUIDAS = 2, MARGEN_MIN = 0.02, DIAS_RECIENTE = 14, DIAS_TRAS_DESCARGA = 21;

/** e1RM de cada sesión (mejor serie, con su RPE si lo tiene). */
const e1rmSesion = (h) => Math.max(0, ...h.series.map((st) => e1rmAjustado(st.peso, st.reps, st.rpe)).filter((x) => x > 0));

/** Sesiones desde el último parón: lo de antes no sirve de base, porque volver más flojo no es fatiga. */
function desdeElParon(hist) {
  let desde = 0;
  for (let i = 1; i < hist.length; i++) if (numDia(hist[i].dia) - numDia(hist[i - 1].dia) > DIAS_PARON) desde = i;
  return hist.slice(desde);
}

/**
 * @param {{hist:{dia:string, series:object[], vuelta?:boolean}[]}} e ejercicio del análisis
 * @param {(dia:string)=>boolean} [protegido] días que no cuentan (en descarga o bloque de foco)
 * @returns {null | {caida:number}} caída % de las últimas sesiones frente a la media de las anteriores
 */
export function fatigaEjercicio(e, protegido = () => false) {
  const hist = desdeElParon(e.hist || []).filter((h) => !h.vuelta && !protegido(h.dia)).map((h) => ({ dia: h.dia, mejorRM: e1rmSesion(h) })).filter((h) => h.mejorRM > 0);
  if (hist.length < BASE + SEGUIDAS) return null;
  const base = hist.slice(-(BASE + SEGUIDAS), -SEGUIDAS).map((h) => h.mejorRM), ult = hist.slice(-SEGUIDAS).map((h) => h.mejorRM);
  const m = media(base), ruido = ruidoE1rm(hist.slice(0, -SEGUIDAS));
  const margen = Math.max(ruido ? ruido.sd : 0, m * MARGEN_MIN);
  if (!ult.every((v) => v < m - margen)) return null;
  return { caida: Math.round(((m - media(ult)) / m) * 1000) / 10 };
}

/**
 * Aviso de descarga: ejercicios activos (entrenados en los últimos 14 días) con fatiga acumulada. Avisa con una serie
 * top fatigada o con dos ejercicios cualesquiera. Nada si hay una descarga en curso o terminó hace menos de 21 días.
 * @returns {null | {ejercicios:{nombre:string, caida:number}[]}}
 */
export function avisoDescarga(C, ejercicios, hoy) {
  const desde = masDias(hoy, -DIAS_TRAS_DESCARGA);
  if ((C.bloques || []).some((b) => b.esDeload && b.fin >= desde && b.inicio <= hoy)) return null;
  const out = [];
  let conTop = false;
  for (const e of ejercicios) {
    const u = e.hist && e.hist[e.hist.length - 1];
    if (!u || numDia(hoy) - numDia(u.dia) > DIAS_RECIENTE) continue;
    const f = fatigaEjercicio(e, (dia) => !!C.bloqueProtector(e.grupo, dia));
    if (!f) continue;
    const o = C.objetivos && C.objetivos.get(e.k);
    if (o && o.top) conTop = true;
    out.push({ nombre: e.nombre, caida: f.caida });
  }
  return conTop || out.length >= 2 ? { ejercicios: out.sort((a, b) => b.caida - a.caida) } : null;
}
