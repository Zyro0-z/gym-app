// Textos de fechas y cifras para la interfaz (español de España).
import { fmt, kgCorto, leerNumero, plural } from "../core/formato.js";
import { diaSemana, numDia } from "../core/fechas.js";
import { sinTildes } from "../core/nombres.js";
import { rangoDe } from "../core/musculos.js";

export const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];

export const capital = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
/** «domingo, 15 de noviembre» */
export const fechaLarga = (iso) => DIAS[diaSemana(iso) - 1] + ", " + +iso.slice(8, 10) + " de " + MESES[+iso.slice(5, 7) - 1];
/** «12 nov» (con el año si no es el actual) */
export const fechaCorta = (iso, hoy = null) => +iso.slice(8, 10) + " " + MESES_CORTOS[+iso.slice(5, 7) - 1] + (hoy && hoy.slice(0, 4) !== iso.slice(0, 4) ? " " + iso.slice(0, 4) : "");
export const mesAnio = (clave) => MESES[+clave.slice(5, 7) - 1] + " " + clave.slice(0, 4);

export const kg = (v) => kgCorto(Math.round(v * 10) / 10) + " kg";
export const kgTotal = (v) => fmt(Math.round(v)) + " kg";
/** «+5 %», «−2 %» o «=». */
export const pctTxt = (pct) => (pct ? (pct > 0 ? "+" : "−") + Math.abs(pct) + " %" : "=");
export const minutos = (m) => { const t = Math.round(m); return t >= 60 ? Math.floor(t / 60) + " h " + String(t % 60).padStart(2, "0") + " min" : t + " min"; };
/** 1:05 · 12:30 (segundos → m:ss) */
export const reloj = (seg) => { seg = Math.max(0, Math.round(seg)); const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };
/** Un descanso, de 5 en 5 s: lo que dura cada serie es una estimación. */
export const descansoTxt = (seg) => reloj(Math.round(seg / 5) * 5);
/** Duración corta: «1 h 11», «2 h», «47 min». */
export const durCorta = (m) => { const t = Math.round(m); return t < 60 ? t + " min" : Math.floor(t / 60) + " h" + (t % 60 ? " " + String(t % 60).padStart(2, "0") : ""); };
/** «Jueves 17». */
export const diaYNumero = (iso) => capital(DIAS[diaSemana(iso) - 1]) + " " + +iso.slice(8, 10);
/** «Jueves 17 dic» (con el año si no es el actual). */
export const diaYMes = (iso, hoy = null) => capital(DIAS[diaSemana(iso) - 1]) + " " + fechaCorta(iso, hoy);
/** «Hoy», «Ayer», «Hace 6 días». */
export function haceDias(iso, hoy) { const d = numDia(hoy) - numDia(iso); return d <= 0 ? "Hoy" : d === 1 ? "Ayer" : "Hace " + d + " días"; }
/**
 * Una serie: «80 × 12», «12 reps» (sin peso) o «– × 10» (peso sin saber). `peso` puede venir como número o como lo escrito.
 * @param {{tipo?:string}|null} e  ejercicio: con tipo "reps" solo se apuntan repeticiones
 */
export function serieTxt(s, e = null, modo = "total") {
  const kilos = typeof s.peso === "number" ? s.peso : s.peso === "" || s.peso == null ? null : leerNumero(s.peso), reps = s.reps === "" || s.reps == null ? "–" : s.reps;
  if (s.segundos > 0) return reloj(s.segundos);
  if ((e && e.tipo === "reps") || (kilos === 0 && modo === "total")) return reps + " reps";
  return (kilos == null || !Number.isFinite(kilos) ? "–" : (modo === "lastre" ? "+" : modo === "asistido" ? "−" : "") + String(kilos).replace(".", ",")) + " × " + reps;
}
/** «8–12 reps», el rango puesto o el automático; null si no lleva. */
export const rangoTxt = (ej) => { const g = rangoDe(ej); return g ? (g.min === g.max ? g.min : g.min + "–" + g.max) + " reps" : null; };
/** «6 suben, 1 baja», de [{ pct }]. */
export function titularEjercicios(lista) {
  if (!lista.length) return "Progreso";
  const n = (f, uno, varios) => { const k = lista.filter(f).length; return k ? k + " " + (k === 1 ? uno : varios) : null; };
  return [n((e) => e.pct > 0, "sube", "suben"), n((e) => e.pct < 0, "baja", "bajan")].filter(Boolean).join(", ") || "Todo igual";
}
/** «Falta espalda y pierna»: de los que no llegan al mínimo, los dos grupos con más series previstas. */
export function titularSemana(grupos) {
  const total = grupos.reduce((a, g) => a + g.n, 0), con = grupos.filter((g) => g.min != null);
  if (!total) return "Sin entrenos";
  if (!con.length) return plural(total, "serie", "series");
  const [a, b] = con.filter((g) => g.falta).sort((x, y) => y.min - x.min).map((g) => g.grupo.toLowerCase());
  return !a ? "Semana completa" : "Falta " + a + (b ? (/^h?i(?!e)/.test(sinTildes(b)) ? " e " : " y ") + b : "");
}
