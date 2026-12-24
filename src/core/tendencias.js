// Cómo va cada ejercicio: su mejor marca de cada día (1RM estimado o, si nunca lleva peso, repeticiones) y cuánto ha cambiado.
import { masDias } from "./fechas.js";

/**
 * Mejor marca de cada día, de la más antigua a la más reciente. Sin contar la descarga ni la vuelta de un parón, donde bajar es
 * lo previsto.
 * @returns {{ unidad: "kg"|"reps", puntos: { dia: string, valor: number }[] }}
 */
export function marcasDiarias(A, k) {
  const e = A.ejercicios.find((x) => x.k === k), con = e ? e.hist.filter((x) => x.mejorRM > 0) : [];
  const enDescarga = (dia) => { const b = A.C.bloqueProtector(e.grupo, dia); return !!(b && b.esDeload); };
  if (con.length) return { unidad: "kg", puntos: con.filter((x) => !x.vuelta && !enDescarga(x.dia)).map((x) => ({ dia: x.dia, valor: x.mejorRM })) };
  const por = new Map();
  for (const x of A.series) if (x.k === k && x.dia && x.st.reps > 0 && !x.vuelta) por.set(x.dia, Math.max(por.get(x.dia) || 0, x.st.reps));
  return { unidad: "reps", puntos: [...por].filter(([dia]) => !enDescarga(dia)).map(([dia, valor]) => ({ dia, valor })).sort((a, b) => (a.dia < b.dia ? -1 : 1)) };
}

/**
 * Ejercicios con al menos `minimo` días en los últimos `dias`, del que más sube al que más baja.
 * @returns {{ k: string, nombre: string, valores: number[], pct: number }[]}  pct: del primer día al último, redondeado
 */
export function tendencias(A, { dias = 30, minimo = 3 } = {}) {
  const desde = masDias(A.hoy, 1 - dias), out = [];
  for (const e of A.ejercicios) {
    const v = marcasDiarias(A, e.k).puntos.filter((p) => p.dia >= desde).map((p) => p.valor);
    if (v.length >= minimo) out.push({ k: e.k, nombre: e.nombre, valores: v, cambio: v[v.length - 1] / v[0] - 1 });
  }
  return out.sort((a, b) => b.cambio - a.cambio || a.nombre.localeCompare(b.nombre, "es"))
    .map(({ cambio, ...e }) => ({ ...e, pct: Math.round(cambio * 100) || 0 }));
}
