// Terminar en un paso, descartar, convertir a sesión y guardar una edición.
import { exito } from "../../ui/haptica.js";
import { leerNumero } from "../../core/formato.js";
import { finPorDefecto } from "../../core/sesiones.js";
import { llegaA } from "../../core/objetivo.js";
import { diffRutina } from "../../core/rutinas.js";
import { esRpe } from "../../core/rpe.js";
import { idSesion } from "../../data/modelo.js";
import { E, copiar, hhmm, fechaLocal, nombreDe, contarHechas } from "./estado.js";
import { cerrarModal, guardarYa } from "./pantalla.js";
import { quedan, refDe } from "./serie.js";
import { mostrarResumen } from "./resumen.js";
import { minutosEntre } from "./horas.js";

export async function descartar() {
  if (!(await E.app.confirmar("¿Descartar el entrenamiento?", "Se perderán las series de esta sesión.", "Descartar", true))) return;
  await E.app.store.guardarBorrador(null);
  cerrarModal();
}

/** Convierte el borrador o la edición en una sesión del modelo: solo las series hechas. */
export function aSesion(d, { id, fecha, inicio, fin }) {
  const ejercicios = d.ejercicios.map((e) => {
    const series = e.series.filter((s) => s.hecha).map((s) => {
      const out = { peso: leerNumero(s.peso) || 0, reps: leerNumero(s.reps) || 0, tipo: s.tipo || "normal", hecha: true };
      if (s.segundos != null) out.segundos = s.segundos;
      if (esRpe(s.rpe)) out.rpe = s.rpe;
      if (s.hora) out.hora = s.hora;
      return out;
    });
    const x = { ejercicioId: e.ejercicioId, nombre: e.nombre || nombreDe(e.ejercicioId), tipo: e.tipo || "peso", series };
    if (e.nota) x.nota = e.nota;
    if (e.grupoId) x.grupoId = e.grupoId;
    if (e.vuelta) { const r = refDe(e); if (r.ant && !llegaA(series, r.ant.series, (kg) => r.carga(kg, fecha))) x.vuelta = true; }   // si igualas lo de antes, es una sesión más
    return x;
  }).filter((e) => e.series.length);
  // Una superserie antigua que se queda con un solo ejercicio deja de serlo
  const grupo = (i) => (ejercicios[i] ? ejercicios[i].grupoId : undefined), solos = ejercicios.filter((e, i) => e.grupoId && grupo(i - 1) !== e.grupoId && grupo(i + 1) !== e.grupoId);
  for (const e of solos) delete e.grupoId;
  const ses = { id, rutina: d.rutina || null, fecha, inicio: inicio || null, fin: fin || null, duracion: minutosEntre(inicio, fin), ejercicios };
  if (d.nota && d.nota.trim()) ses.nota = d.nota.trim();
  return ses;
}

/** Guarda la sesión y enseña el resumen; el día, el inicio y el fin se corrigen allí. */
export async function terminar() {
  const M = E.M, d = M.d, { store } = E.app;
  if (M.terminando) return;
  M.terminando = true;
  try {
    if (!contarHechas(d)) {
      const r = await E.app.alerta({ titulo: "No hay series hechas", mensaje: "Marca al menos una serie para guardar el entrenamiento.",
        botones: [{ texto: "Descartar entrenamiento", valor: "d", estilo: "peligro" }, { texto: "Seguir entrenando", valor: null, estilo: "fuerte" }] });
      if (r === "d") { await store.guardarBorrador(null); cerrarModal(); }
      return;
    }
    const fecha = d.fecha || fechaLocal(d.inicio), previo = quedan() ? copiar(d) : null, rutina = d.rutina ? store.estado.rutinas.find((x) => x.nombre === d.rutina) : null;
    // Id fijo por borrador, guardado antes que la sesión: un segundo toque, o un borrador que revive
    // porque iOS cerró la app entre los dos pasos, sobrescribe la misma sesión en vez de duplicarla.
    if (!d.idSesion) d.idSesion = idSesion(fecha, d.inicio);
    await guardarYa();
    const ses = aSesion(d, { id: d.idSesion, fecha, inicio: hhmm(d.inicio), fin: hhmm(finPorDefecto(d.ultima, Date.now())) });
    await store.guardarSesion(ses);
    await store.guardarBorrador(null);
    const cambio = rutina && !previo ? diffRutina(rutina, d.ejercicios, nombreDe) : null;   // lo que quedó sin hacer no es un cambio de rutina
    const { records } = mostrarResumen(ses, {
      // Con series por hacer se puede volver: el entreno sigue donde estaba y la sesión recién guardada se quita. En este orden y con
      // el mismo id, un fallo entre los dos pasos no pierde nada ni la duplica.
      seguir: previo ? async () => { await store.guardarBorrador(Object.assign(previo, { idSesion: ses.id })); await store.borrarSesion(ses.id); } : null,
      cambio: cambio ? { textos: cambio.cambios, guardar: () => store.guardarRutinas(store.estado.rutinas.map((x) => (x.id === rutina.id ? Object.assign({}, x, { ejercicios: cambio.ejercicios }) : x))) } : null,
    });
    if (!records) exito();
    cerrarModal(true);
  } catch (e) {
    console.error(e);
    await E.app.alerta({ titulo: "No se ha guardado", mensaje: "Tus series siguen aquí. Vuelve a pulsar Terminar." });
  } finally { M.terminando = false; }
}

export async function cancelarEdicion() {
  if (JSON.stringify(E.M.d) !== E.M.inicial) {
    const r = await E.app.hojaAcciones({ opciones: [{ texto: "Descartar cambios", valor: "s", peligro: true }] });
    if (r !== "s") return;
  }
  cerrarModal();
}

export async function guardarEdicion() {
  const d = E.M.d, orig = E.M.original;
  const ses = aSesion(d, { id: E.M.id, fecha: d.fecha, inicio: d.inicioTxt || null, fin: d.finTxt || null });
  if (!d.inicioTxt || !d.finTxt) ses.duracion = orig.duracion ?? null;
  if (orig.origen) ses.origen = orig.origen;
  if (!ses.ejercicios.length) {
    const ok = await E.app.confirmar("La sesión se queda vacía", "Sin series no se puede guardar. ¿Borrar la sesión?", "Borrar sesión", true);
    if (!ok) return;
    const copia = copiar(orig);
    await E.app.store.borrarSesion(ses.id);
    cerrarModal(); E.app.toast("Sesión borrada", { icono: "papelera", accion: { texto: "Deshacer", alPulsar: () => E.app.store.restaurarSesion(copia) } });
    if (E.app.nav.pantalla && E.app.nav.pantalla.nombre === "sesion") E.app.nav.atras();
    return;
  }
  await E.app.store.guardarSesion(ses);
  cerrarModal();
  E.app.toast("Cambios guardados");
}
