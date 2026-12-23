// Tiempo entre series. Sin cuenta atrás (Ajustes › Entrenamiento), el panel dice lo que llevas desde la última serie; con
// ella, lo que queda. Se guarda la HORA de fin, no un contador: con la pantalla bloqueada el JavaScript se para y al volver
// todo se recalcula con Date.now().
import { exito } from "../../ui/haptica.js";
import { campana } from "../../ui/sonido.js";
import { reloj } from "../../ui/textos.js";
import { guardarYa } from "./pantalla.js";
import { pintarPausa } from "./panel.js";
import { E } from "./estado.js";

/** Borrador del entrenamiento en curso, esté la pantalla abierta o minimizada. */
const enCurso = () => (E.M && E.M.modo === "entreno" ? E.M.d : E.app && E.app.store.estado.borrador);
const ajustes = () => E.app.store.estado.ajustes.entreno;
function guardar(d) { if (E.M && E.M.modo === "entreno" && E.M.d === d) guardarYa(); else E.app.store.guardarBorrador(d); }

/** «hace 45 s», «hace 2 min». */
export function haceTxt(seg) { return seg < 60 ? "hace " + seg + " s" : "hace " + Math.round(seg / 60) + " min"; }

/** Lo que queda de descanso o el tiempo desde la última serie; "" antes de la primera. */
export function pausaTxt(d, ahora = Date.now()) {
  const resto = d.descanso ? Math.ceil((d.descanso.fin - ahora) / 1000) : 0;
  return resto > 0 ? reloj(resto) : d.ultima ? reloj((ahora - d.ultima) / 1000) : "";
}

export function empezarDescanso(seg) {
  if (!E.M || E.M.modo !== "entreno") return;
  E.M.d.descanso = seg > 0 ? { fin: Date.now() + seg * 1000, total: seg, avisado: false } : null;
  if (seg > 0) anunciar("Descanso de " + reloj(seg));
}

export function finDescanso(d) {
  const tarde = Math.floor((Date.now() - d.descanso.fin) / 1000);
  d.descanso = null;
  exito();
  if (ajustes().sonido !== false) campana();
  E.app.toast(tarde >= 3 ? "Descanso terminado " + haceTxt(tarde) : "Descanso terminado", { icono: "cronometro" });
  guardar(d);
}

/** Cada segundo y al volver a la app: avisa si el descanso ha terminado y pone la hora al día. */
export function alDia() {
  const d = enCurso();
  if (!d) return;
  if (d.descanso) {
    const resto = Math.ceil((d.descanso.fin - Date.now()) / 1000);
    if (d.descanso.avisado) d.descanso = null;
    else if (resto <= 0) finDescanso(d);
    else if (resto === 10) anunciar("Quedan 10 segundos de descanso");
  }
  if (E.M && E.M.modo === "entreno") pintarPausa();
}

/** Región para lectores de pantalla: inicio y últimos 10 s; el final lo dice el aviso. */
function anunciar(t) { if (E.M && E.M.anuncio && E.M.anuncio.textContent !== t) E.M.anuncio.textContent = t; }

/** Cuenta atrás a mano, tocando el tiempo del panel. */
export async function elegirDescanso() {
  const e = ajustes(), presets = (e.presets && e.presets.length ? e.presets : [60, 90, 120, 180]).slice().sort((a, b) => a - b);
  const r = await E.app.hojaAcciones({ mensaje: "Descanso", opciones: presets.map((s) => ({ texto: reloj(s), valor: s })).concat(E.M.d.descanso ? [{ texto: "Parar el descanso", valor: 0, peligro: true }] : []) });
  if (r === null || !E.M) return;
  empezarDescanso(r); guardarYa(); pintarPausa();
}
