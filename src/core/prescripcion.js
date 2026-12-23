// Lectura del 1RM estimado: cuánto varía de una sesión a otra y la mejor serie de cada rango de repeticiones. Puro.
const red = (x, d = 2) => { const f = 10 ** d; return Math.round(x * f) / f; };

/**
 * Ruido personal del e1RM: desviación típica de los residuos respecto a la tendencia lineal de las
 * últimas sesiones. Una mejora menor que esto no se distingue de la variación normal.
 * @param {{mejorRM:number}[]} hist sesiones del ejercicio, de la más antigua a la más reciente
 * @returns {{n:number, sd:number, pct:number}|null} null con menos de 5 sesiones
 */
export function ruidoE1rm(hist, ventana = 8) {
  const ys = hist.map((x) => x.mejorRM).filter((v) => v > 0).slice(-ventana);
  const n = ys.length;
  if (n < 5) return null;
  const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0;
  ys.forEach((y, i) => { sxy += (i - mx) * (y - my); sxx += (i - mx) ** 2; });
  const b = sxy / sxx, a = my - b * mx;
  const ss = ys.reduce((t, y, i) => t + (y - (a + b * i)) ** 2, 0);
  const sd = Math.sqrt(ss / (n - 2));
  return { n, sd: red(sd), pct: red((sd / my) * 100, 1) };
}

export const RANGOS_REPS = [{ id: "1", txt: "1", min: 1, max: 1 }, { id: "2-3", txt: "2–3", min: 2, max: 3 }, { id: "4-5", txt: "4–5", min: 4, max: 5 },
  { id: "6-8", txt: "6–8", min: 6, max: 8 }, { id: "9-12", txt: "9–12", min: 9, max: 12 }, { id: "13+", txt: "13+", min: 13, max: Infinity }];
export const rangoDe = (reps) => RANGOS_REPS.find((r) => reps >= r.min && reps <= r.max) || null;

/** Mejor serie de cada rango de repeticiones: [{rango, peso, reps, dia}] (solo los rangos con datos). */
export function prPorRango(e) {
  const mejor = new Map();
  for (const h of e.hist || []) for (const st of h.series) {
    const r = rangoDe(st.reps);
    if (!r || !(st.peso > 0)) continue;
    const a = mejor.get(r.id);
    if (!a || st.peso > a.peso || (st.peso === a.peso && st.reps > a.reps)) mejor.set(r.id, { rango: r, peso: st.peso, reps: st.reps, dia: h.dia });
  }
  return RANGOS_REPS.filter((r) => mejor.has(r.id)).map((r) => mejor.get(r.id));
}
