// Resumen para el Dashboard (contrato v1, gym/resumen.json). Puro: recibe el análisis y devuelve el objeto.
// Solo totales por sesión: sin series, pesos por ejercicio, notas ni medidas. Volumen y duración salen de
// leerSesiones y los récords de prsDelDia (core/sesiones.js); aquí no se recalcula nada.
import { prsDelDia } from "./sesiones.js";
import { minutosDelDia, masDias } from "./fechas.js";
import { canon } from "./nombres.js";

export const MAX_SESIONES = 60;
export const MAX_RUTINA = 40;

/** Día local en que terminó la sesión: su fecha, o la siguiente si cruzó la medianoche (fin antes que inicio). */
export function diaFin(s) {
  const ini = minutosDelDia(s.ref && s.ref.inicio), fin = minutosDelDia(s.ref && s.ref.fin);
  return s.dia && ini != null && fin != null && fin < ini ? masDias(s.dia, 1) : s.dia;
}

/**
 * @param {object} A      análisis (store.analisis / analizar): usa sesiones y ejercicios
 * @param {string|null} ahora  ISO con zona del momento de la subida
 * @returns {{ v: 1, actualizado: string|null, sesiones: object[], horario: object }}
 */
export function resumenDashboard(A, ahora = null) {
  const orden = A.sesiones.filter((s) => s.dia).map((s) => ({ s, fin: diaFin(s) }))
    .sort((a, b) => (a.fin < b.fin ? 1 : a.fin > b.fin ? -1 : a.s.id < b.s.id ? 1 : a.s.id > b.s.id ? -1 : 0)).slice(0, MAX_SESIONES);
  // Los récords se cuentan por día: con varias sesiones el mismo día, la primera de la lista los lleva y las demás 0
  const contados = new Set();
  // Horario semanal (lunes = "1"): la rutina que toca o null (descanso, sin asignar o un nombre que ya no es rutina)
  const horario = {};
  for (let i = 1; i <= 7; i++) {
    const v = A.C && A.C.horario && A.C.horario.get(i), p = v && A.C.plantillas && A.C.plantillas.get(canon(v));
    horario[i] = p ? Array.from(p.nombre).slice(0, MAX_RUTINA).join("") : null;
  }
  return {
    v: 1,
    actualizado: ahora,
    sesiones: orden.map(({ s, fin }) => {
      const primera = !contados.has(s.dia); contados.add(s.dia);
      return {
        id: s.id,
        fecha: fin,
        rutina: Array.from(s.rutina || "Entrenamiento").slice(0, MAX_RUTINA).join(""),
        duracion_min: s.dur && s.dur.fiable && s.dur.min > 0 ? Math.round(s.dur.min) : null,
        ejercicios: s.ejercicios.filter((e) => e.sets.some((x) => x.paraSeries)).length,
        series: s.series,
        volumen_kg: Math.round(s.volumen),
        records: primera ? prsDelDia(A.ejercicios, s.dia).length : 0,
      };
    }),
    horario,
  };
}
