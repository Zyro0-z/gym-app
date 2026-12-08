// Ayudas en la sala: ajuste del peso según cómo ha ido la primera serie.
import { h } from "../../ui/dom.js";
import { fmt, leerNumero } from "../../core/formato.js";
import { esRpe, e1rmAjustado } from "../../core/rpe.js";
import { e1rmReciente, autorregulacion, backoffs } from "../../core/prescripcion.js";
import { E } from "./estado.js";
import { esTop } from "./herramientas.js";

/** Chip con el peso para el RPE objetivo según el e1RM de hoy, tras la primera serie de trabajo hecha con RPE. `aplicar(a)` rellena las series vacías. */
export function chipAutorregulacion(e, paso, aplicar) {
  if (E.M.modo === "entreno" && esTop(e.ejercicioId)) return chipTop(e, paso, aplicar);
  if (E.M.modo !== "entreno" || !esRpe(e.rpeObjetivo)) return null;
  const s1 = e.series.find((s) => s.tipo !== "calentamiento");
  if (!s1 || !s1.hecha || !esRpe(s1.rpe)) return null;
  if (!e.series.some((s) => !s.hecha && s.tipo !== "calentamiento" && (s.peso === "" || s.peso == null))) return null;
  try {
    const ej = E.app.store.analisis().ejercicios.find((x) => x.k === e.ejercicioId), r = ej && e1rmReciente(ej);
    const a = r && autorregulacion({ peso: leerNumero(s1.peso), reps: leerNumero(s1.reps), rpe: s1.rpe }, r.e1rm, e.rpeObjetivo, paso);
    if (!a) return null;
    const pct = (a.desv > 0 ? "+" : "−") + fmt(Math.abs(a.desv) * 100, 1) + " %", kg = fmt(a.peso, Number.isInteger(a.peso) ? 0 : 1);
    return h("button", { class: "chip-sugerencia", "aria-label": "Hoy tu e1RM estimado es " + fmt(a.e1rm, 0) + " kilos, " + pct + " sobre el habitual. Para " + a.reps + " repeticiones al RPE objetivo: " + kg + " kilos. Toca para ponerlo en las series vacías.",
      onClick: () => aplicar(a) },
      h("span", { class: "t" }, "Hoy"), h("span", { class: "num" }, kg + " kg × " + a.reps), h("span", { class: "m" }, "e1RM de hoy " + fmt(a.e1rm, 0) + " kg (" + pct + ")"));
  } catch (_) { return null; }
}

/**
 * Serie top hecha con RPE: si su e1RM se aleja ≥ 5 % del de la última sesión, es la señal del día (sueño, estrés, fatiga) y
 * propone los back-offs que salen de la serie de hoy, no de la de la semana pasada.
 */
function chipTop(e, paso, aplicar) {
  const top = e.series.find((s) => s.tipo !== "calentamiento");
  if (!top || !top.hecha || !esRpe(top.rpe)) return null;
  if (!e.series.some((s) => !s.hecha && s.tipo !== "calentamiento" && (s.peso === "" || s.peso == null))) return null;
  try {
    const ej = E.app.store.analisis().ejercicios.find((x) => x.k === e.ejercicioId), r = ej && e1rmReciente(ej);
    const peso = leerNumero(top.peso), reps = leerNumero(top.reps);
    if (!r || !(r.e1rm > 0) || !(peso > 0) || !(reps > 0)) return null;
    const desv = (e1rmAjustado(peso, reps, top.rpe) - r.e1rm) / r.e1rm;
    if (Math.abs(desv) < 0.05) return null;
    const b = backoffs({ peso, reps, rpe: top.rpe }, { n: 1, paso })[0];
    if (!b) return null;
    const pct = (desv > 0 ? "+" : "−") + fmt(Math.abs(desv) * 100, 0) + " %", kg = fmt(b.peso, Number.isInteger(b.peso) ? 0 : 1);
    return h("button", { class: "chip-sugerencia", "aria-label": "Serie top " + pct + " frente a la última vez. Back-offs: " + kg + " kilos por " + b.reps + ". Toca para ponerlos en las series vacías.",
      onClick: () => aplicar({ peso: b.peso, reps: b.reps }) },
      h("span", { class: "t" }, "Hoy"), h("span", { class: "num" }, kg + " kg × " + b.reps), h("span", { class: "m" }, "Serie top " + pct));
  } catch (_) { return null; }
}
