// Datos de la tarjeta de sesión para compartir (la imagen se dibuja en ui/tarjeta.js). Pura.
import { epley, cuentaSerie as cuenta, totalesSesion } from "./sesiones.js";

export const MAX_EJERCICIOS_TARJETA = 6;

/**
 * @param {object} ses   sesión guardada { fecha, rutina, duracion (min), ejercicios: [{ nombre, series: [{ peso, reps, tipo, hecha }] }] }
 * @param {string[]} [prs] nombres de ejercicios que batieron récord en la sesión (si se conocen)
 * @param {object[]} [catalogo] para el modo de carga y las dos mancuernas
 * @param {{fecha,kg}[]} [pesajes] para el peso corporal de lastre y asistido
 * @returns {{ titulo, fecha, duracion, series, volumen, ejercicios: {nombre, series, peso, reps, pr}[], mas, prs }}
 */
export function datosTarjeta(ses, prs = [], catalogo = [], pesajes = []) {
  const esPr = new Set(prs);
  const t = totalesSesion(ses, catalogo, pesajes);
  const filas = [];
  (ses.ejercicios || []).forEach((e, i) => {
    const sets = (e.series || []).filter(cuenta);
    if (!sets.length) return;
    let mejor = null;
    const vol = t.porEjercicio[i].volumen;
    for (const st of sets) {
      const v = st.peso > 0 ? epley(st.peso, st.reps) : st.reps;
      if (!mejor || v > mejor.v) mejor = { v, peso: st.peso > 0 ? st.peso : 0, reps: st.reps };
    }
    filas.push({ nombre: e.nombre || e.ejercicioId, series: sets.length, peso: mejor.peso, reps: mejor.reps, pr: esPr.has(e.nombre || e.ejercicioId), vol });
  });
  filas.sort((a, b) => (b.pr - a.pr) || (b.vol - a.vol));
  return { titulo: ses.rutina || "Entrenamiento", fecha: ses.fecha, duracion: ses.duracion || null, series: t.series, volumen: Math.round(t.volumen),
    ejercicios: filas.slice(0, MAX_EJERCICIOS_TARJETA).map(({ vol, ...x }) => x), mas: Math.max(0, filas.length - MAX_EJERCICIOS_TARJETA), prs: filas.filter((f) => f.pr).length };
}
