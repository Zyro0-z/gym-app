// La serie que toca: con qué se compara, su objetivo, marcarla hecha y pasar a la siguiente.
import { cargaTotal, pesoCorporalEn, alinearAnteriores, epley } from "../../core/sesiones.js";
import { referenciaDe, objetivoSerie, marcasDe, superaMarcas } from "../../core/objetivo.js";
import { leerNumero, kgCorto } from "../../core/formato.js";
import { esRpe } from "../../core/rpe.js";
import { record } from "../../ui/haptica.js";
import { guardarYa, pintarTodo } from "./pantalla.js";
import { empezarDescanso } from "./descanso.js";
import { abrirTeclado } from "./panel.js";
import { E, aTexto, deCatalogo, hhmm, hhmmss } from "./estado.js";

const REPS_SIN_RANGO = 10;

export const ejActual = () => E.M.d.ejercicios[E.M.i] || null;
/** Primera serie sin hacer del ejercicio, o -1. */
export const pendiente = (e) => e.series.findIndex((s) => !s.hecha);
export const quedan = () => E.M.d.ejercicios.some((e) => pendiente(e) >= 0);
/** Siguiente ejercicio con series por hacer, dando la vuelta; -1 si no queda ninguno más. */
export function siguienteEjercicio(i) {
  const ejs = E.M.d.ejercicios;
  for (let n = 1; n <= ejs.length; n++) { const k = (i + n) % ejs.length; if (k !== i && pendiente(ejs[k]) >= 0) return k; }
  return -1;
}
/** Serie del panel: la elegida a mano o la primera sin hacer. */
export function serieActual() {
  const e = ejActual();
  if (!e) return null;
  const j = E.M.sel ?? pendiente(e);
  return e.series[j] ? { e, j, s: e.series[j] } : null;
}

/** Con qué se compara el ejercicio (vez anterior, pesos usados, salto, rango…). Se calcula una vez por entrada en la pantalla. */
export function refDe(e) {
  const M = E.M, id = e.ejercicioId;
  if (M.refs.has(id)) return M.refs.get(id);
  const est = E.app.store.estado, viva = M.modo === "entreno";
  const antes = viva ? (M.d.idSesion ? { id: M.d.idSesion, fecha: M.d.fecha, inicio: hhmm(M.d.inicio) } : null) : M.original;
  const r = Object.assign(referenciaDe(est, id, { rutina: M.d.rutina, antes, hoy: viva ? E.app.store.hoy() : null }), { marcas: null, avisado: false });
  r.carga = (kg, dia) => cargaTotal(r.modo, kg, r.modo === "total" ? null : pesoCorporalEn(est.pesajes, dia));
  M.refs.set(id, r);
  return r;
}
/** Series de la vez anterior emparejadas con las de hoy (null donde no hay). */
export const anteriores = (e) => { const r = refDe(e); return alinearAnteriores(e.series, r.ant ? r.ant.series : []); };

/** Escribe el objetivo en las series sin hacer que estén vacías. `meta` recuerda el peso propuesto para saber si lo has cambiado. */
export function prefijar(e) {
  const r = refDe(e), prev = r.ant ? r.ant.series.filter((s) => s.tipo !== "calentamiento") : [];
  let n = -1;
  for (const s of e.series) {
    if (s.tipo !== "calentamiento") n++;
    if (s.hecha || s.tipo === "calentamiento" || s.peso || s.reps) continue;
    const o = objetivoSerie(prev[Math.min(n, prev.length - 1)], r);
    s.peso = o ? aTexto(o.peso) : ""; s.reps = String(o ? o.reps : r.rango ? r.rango.min : REPS_SIN_RANGO); s.meta = s.peso;
  }
}

/** Repeticiones que igualan la vez anterior (o el objetivo) con otro peso. */
function repsCon(kg, ref) {
  if (!ref || !(kg > 0) || !(Number(ref.peso) > 0)) return null;
  if (Number(ref.peso) === kg) return Number(ref.reps) + 1;
  return Math.max(1, Math.floor(30 * (epley(Number(ref.peso), Number(ref.reps)) / kg - 1) + 1e-6));
}
/** Si haces una serie con otro peso que el propuesto, las que quedaban con ese mismo peso lo siguen. */
function heredar(e, j) {
  const s = e.series[j], kg = leerNumero(s.peso), prev = anteriores(e);
  if (s.tipo === "calentamiento" || !(kg >= 0)) return;
  e.series.forEach((x, k) => {
    if (x === s || x.hecha || x.tipo === "calentamiento") return;
    if (!x.peso) x.peso = s.peso;
    else if (k > j && s.meta !== undefined && s.meta !== s.peso && x.meta === s.meta && x.peso === x.meta) {
      const reps = repsCon(kg, prev[k] || (prev.length ? prev[prev.length - 1] : null));
      x.peso = s.peso; if (reps) x.reps = String(reps);
    }
  });
}

/** ¿Supera la serie todas las sesiones anteriores? Se avisa una vez por ejercicio. */
function esRecord(e, s) {
  const r = refDe(e);
  if (r.avisado || e.tipo === "reps" || (s.tipo !== "normal" && s.tipo !== "fallo")) return false;
  const hoy = E.M.d.fecha || E.app.store.hoy();
  r.marcas = r.marcas || marcasDe(E.app.store.estado.sesiones, e.ejercicioId, r.carga, (x) => x.fecha < hoy);
  return (r.avisado = superaMarcas(r.marcas, r.carga(leerNumero(s.peso) || 0, hoy), leerNumero(s.reps)));
}

/** Botón del panel: marca la serie (o cierra la que estabas corrigiendo) y pasa a la siguiente. */
export function marcar() {
  const a = serieActual(), M = E.M;
  if (!a) return;
  const { e, j, s } = a, soloReps = e.tipo === "reps", viva = M.modo === "entreno";
  if (s.hecha) { M.sel = null; guardarYa(); pintarTodo(); return; }
  if (!soloReps && !Number.isFinite(leerNumero(s.peso))) { abrirTeclado(0); return; }
  if (!(leerNumero(s.reps) > 0)) { abrirTeclado(soloReps ? 0 : 1); return; }
  s.hecha = true;
  if (!soloReps) heredar(e, j);
  if (viva) {
    M.d.ultima = Date.now();
    s.hora = hhmmss(M.d.ultima);   // de aquí sale el descanso real (descansosDe)
    if (s.tipo !== "calentamiento" && !esRpe(s.rpe) && esRpe(e.rpeObjetivo)) s.rpe = e.rpeObjetivo;   // marcarla da por bueno el RPE de la rutina
    if (esRecord(e, s)) { record(); E.app.toast("Récord · " + kgCorto(leerNumero(s.peso)) + " kg × " + s.reps, { icono: "trofeo" }); }
    empezarDescanso(descansoDe(e));
  }
  M.sel = null;
  const sig = pendiente(e) < 0 ? siguienteEjercicio(M.i) : -1;
  if (sig >= 0) irA(sig); else { guardarYa(); pintarTodo(); }
}

/** Vuelve a dejar pendiente una serie hecha. */
export function desmarcar() {
  const a = serieActual();
  if (!a || !a.s.hecha) return;
  a.s.hecha = false; delete a.s.rpe; delete a.s.hora; E.M.sel = null;
  guardarYa(); pintarTodo();
}

export function irA(i) {
  E.M.i = i; E.M.sel = null;
  if (E.M.modo === "entreno") E.M.d.i = i;
  guardarYa(); pintarTodo({ animado: true });
}

/** Descanso tras una serie: el del ejercicio si lo tiene; si no, el de Ajustes. Con «No» en Ajustes (0) no hay cuenta atrás. */
export function descansoDe(e) {
  const g = E.app.store.estado.ajustes.entreno.descanso ?? 0, c = deCatalogo(e.ejercicioId);
  return g > 0 && c && c.descanso > 0 ? c.descanso : g;
}
