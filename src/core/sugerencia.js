// Sugerencia de carga para la próxima serie, a partir de la doble progresión (progresion.js).
// No calcula nada nuevo: traduce el estado «sube / mantén / debajo» y el incremento del ejercicio a
// un peso y unas repeticiones concretas.
//   sube    peso máximo + incremento, desde el mínimo del rango
//   mantén  mismo peso; una repetición más que la serie pesada, sin pasar del tope
//   debajo  peso máximo − incremento (si queda por encima de 0), al mínimo del rango
// Sin incremento conocido para subir o bajar, no sugiere peso (null): no se inventan números.
import { ajustarPorRpe } from "./prescripcion.js";
import { kgCorto } from "./formato.js";

/**
 * @param {object} p   resultado de progresionDe(id)
 * @param {{kg:number}|null} inc resultado de incrementoDe(p)
 * @returns {{ peso: number, reps: number, motivo: string } | null}
 */
export function sugerirCarga(p, inc) {
  if (!p || p.sinDatos || !p.obj || !(p.pesoMax > 0)) return null;
  const { min, max } = p.obj;
  if (p.clave === "sube") return inc ? { peso: red(p.pesoMax + inc.kg), reps: min, motivo: "Llegaste al tope del rango" } : null;
  if (p.clave === "debajo") return inc && p.pesoMax - inc.kg > 0 ? { peso: red(p.pesoMax - inc.kg), reps: min, motivo: "La primera serie no llegó al mínimo" } : null;
  const top = p.work.filter((s) => s.peso === p.pesoMax)[0];
  return { peso: p.pesoMax, reps: Math.min(max, (top ? top.reps : min) + 1), motivo: "Mismo peso, una repetición más" };
}
const red = (x) => Math.round(x * 100) / 100;

/** ¿El grupo del ejercicio está hoy en un bloque de descarga? */
export const enDescarga = (A, id) => { const b = A.C.bloqueProtector(A.C.grupoDe(id), A.hoy); return !!(b && b.esDeload); };

/**
 * La sugerencia de carga de la app, la misma en Hoy y en la Sala: doble progresión, ajustada por el RPE
 * real (prescripcion.js) y sin pedir subir en semana de descarga.
 * @param {object} A análisis; `rpeObjetivo` el de la rutina para el ejercicio (o null)
 */
export function sugerenciaPara(A, id, rpeObjetivo = null) {
  const p = A.progresionDe(id);
  if (!p || p.sinDatos || !p.obj) return null;
  const top = !!p.obj.top;
  if (p.pesoMax > 0 && enDescarga(A, id)) return { peso: p.pesoMax, reps: p.obj.min, motivo: "Semana de descarga: sin subir carga", descarga: true, top };
  const inc = A.incrementoDe(p);
  const sug = ajustarPorRpe(sugerirCarga(p, inc), p, rpeObjetivo, inc);
  return sug && top ? Object.assign({}, sug, { top: true }) : sug;
}

/** RPE objetivo del ejercicio en la primera rutina que lo fija (o null). */
export function rpeObjetivoDe(A, id) {
  for (const pl of A.C.plantillas.values()) for (const e of pl.ejercicios) if (e.k === id && typeof e.rpe === "number") return e.rpe;
  return null;
}

/** Texto «próxima vez» coherente con la sugerencia: si el RPE o la descarga cambian la cifra, se dice esa cifra. */
export function proximaVezPara(A, id, rpeObjetivo = rpeObjetivoDe(A, id)) {
  const p = A.progresionDe(id);
  if (!p) return null;
  const s = sugerenciaPara(A, id, rpeObjetivo), inc = A.incrementoDe(p);
  const reps = (n) => n + " reps" + (p.unilateral ? "/lado" : "");
  if (s && s.descarga) return "mantén " + kgCorto(s.peso) + " kg (descarga)";
  if (s && s.consolida) return "repite " + kgCorto(s.peso) + " kg × " + reps(s.reps) + " antes de subir";
  if (s && p.clave === "sube" && s.peso > p.pesoMax && !(inc && red(p.pesoMax + inc.kg) === s.peso)) return "sube de " + kgCorto(p.pesoMax) + " a " + kgCorto(s.peso) + " kg · " + reps(s.reps);
  return A.proximaVez(p);
}
