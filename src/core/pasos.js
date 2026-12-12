// Pasos diarios de Apple Salud. Un Atajo de iOS escribe salud/pasos.json en dashboard-data
// ({ fecha: "YYYY-MM-DD", pasos: 8432, actualizado?: "…" }); aquí solo se valida y se formatea.
// Mismo contrato que el Dashboard (js/lib/steps.js): cambiar los dos.
export const RUTA_PASOS = "salud/pasos.json";
const MAX = 200000;

/** Pasos como entero. Acepta número o texto («8432», «8.432», «8 432», «8432,0»). null si no vale. */
export function leerNumeroPasos(v) {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 && v <= MAX ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/ | /g, " ");
  let n = null;
  if (/^\d{1,3}([. ]\d{3})+$/.test(t)) n = Number(t.replace(/[. ]/g, ""));
  else if (/^\d+([.,]\d+)?$/.test(t)) n = Number(t.replace(",", "."));
  return n === null ? null : leerNumeroPasos(n);
}

/** Texto u objeto → { fecha, pasos } o null. */
export function validarPasos(x) {
  let o;
  try { o = typeof x === "string" ? JSON.parse(x) : x; } catch (e) { return null; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  const fecha = typeof o.fecha === "string" ? o.fecha.trim().slice(0, 10) : "", pasos = leerNumeroPasos(o.pasos);
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha) && pasos !== null ? { fecha, pasos } : null;
}

/** Pasos del día `hoy` o null si el dato es de otro día. */
export const pasosDe = (d, hoy) => (d && d.fecha === hoy ? d.pasos : null);
