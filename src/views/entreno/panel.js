// Panel fijo de abajo: la serie que toca (o la que corriges) con peso, repeticiones, RPE, teclado y un solo botón.
import { h, poner } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { camposNumericos, numTxt } from "../../ui/teclado.js";
import { conToque, seleccion } from "../../ui/haptica.js";
import { pesoVecino } from "../../core/objetivo.js";
import { leerNumero } from "../../core/formato.js";
import { rpeTxt } from "../../core/rpe.js";
import { serieActual, refDe, marcar, marcarTodas, porMarcar, desmarcar, quedan, siguienteEjercicio, irA } from "./serie.js";
import { guardarPronto, guardarYa, pintarTodo } from "./pantalla.js";
import { terminar } from "./revision.js";
import { E, contarHechas } from "./estado.js";

const RPES = [7, 8, 8.5, 9, 9.5, 10];
const leer = (t) => { const n = leerNumero(t); return Number.isFinite(n) ? n : null; };
/** Campo del panel sobre la serie actual, sea la que sea en cada momento. */
const campo = (clave, o) => Object.assign({
  valor: () => { const a = serieActual(); return a ? leer(a.s[clave]) : null; },
  poner: (n) => { const a = serieActual(); if (a) { a.s[clave] = numTxt(n); guardarPronto(); } },
}, o);
const KG = campo("peso", { etiqueta: "Peso", unidad: "kg", corto: "Peso", decimal: true, salto: (d, n) => { const r = refDe(serieActual().e); return pesoVecino(n, d, r.pesos, r.paso); } });
const REPS = campo("reps", { etiqueta: "Repeticiones", unidad: "reps", corto: "Reps", decimal: false, salto: (d, n) => n + d });

export function crearPanel() {
  const M = E.M;
  M.num = camposNumericos({ campos: [KG, REPS], aceptar: { etiqueta: "Hecha", alPulsar: () => { M.num.cerrar(); marcar(); } }, alCambiar: () => { if (E.M === M) pintarTodo(); } });
  M.soloReps = false;
  const etq = h("span", { class: "etq num" }), quitar = h("button", { class: "desmarcar", "aria-label": "Desmarcar la serie", onClick: desmarcar }, "Desmarcar"), todas = h("button", { class: "marcar-todas num", onClick: marcarTodas });
  const rpe = h("div", { class: "rpes", role: "radiogroup", "aria-label": "RPE" }, h("span", { class: "t", "aria-hidden": "true" }, "RPE"),
    RPES.map((v) => h("button", { class: "num", role: "radio", dataset: { v: String(v) }, onClick: () => {
      const { s } = serieActual();
      if (s.rpe === v) delete s.rpe; else s.rpe = v;
      seleccion(); guardarYa(); pintarTodo();
    } }, rpeTxt(v))));
  const boton = h("button", { class: "btn principal" });
  M.boton = boton;
  M.panel = h("section", { class: "panel-serie", "aria-label": "Serie actual" }, h("div", { class: "cab" }, etq, quitar, todas), M.num.campos, rpe, h("div", { class: "accion" }, conToque(boton, pulsar)), M.num.teclado);
  M.partes = { etq, quitar, todas, rpe, accion: M.panel.querySelector(".accion") };
  return M.panel;
}

/** Qué enseña el panel: la serie, el paso al ejercicio que queda, terminar o nada. */
function estado() {
  if (serieActual()) return "serie";
  if (E.M.modo === "edicion") return "nada";
  return quedan() ? "siguiente" : contarHechas(E.M.d) ? "terminar" : "nada";
}

function pulsar() {
  if (!E.M) return;
  const q = estado();
  if (q === "serie") marcar();
  else if (q === "siguiente") irA(siguienteEjercicio(E.M.i));
  else if (q === "terminar") terminar();
}

export const abrirTeclado = (i) => E.M.num.abrir(i);

export function pintarPanel() {
  const M = E.M, q = estado(), a = q === "serie" ? serieActual() : null, { etq, quitar, todas, rpe, accion } = M.partes;
  M.panel.hidden = q === "nada";
  M.panel.classList.toggle("solo-boton", !a);
  if (a) {
    const solo = a.e.tipo === "reps";
    if (solo !== M.soloReps) { M.soloReps = solo; M.num.usar(solo ? [REPS] : [KG, REPS]); }
    M.num.pintar();
    etq.textContent = "Serie " + (a.j + 1) + (a.s.hecha ? "" : " de " + a.e.series.length);
    rpe.hidden = !a.s.hecha || M.num.abierto;
    for (const b of rpe.querySelectorAll("button")) b.setAttribute("aria-checked", String(Number(b.dataset.v) === a.s.rpe));
  } else rpe.hidden = true;
  etq.parentNode.hidden = M.num.campos.hidden = !a;
  accion.hidden = M.num.abierto;
  const texto = !a ? (q === "terminar" ? "Terminar" : "Siguiente") : !a.s.hecha ? "Hecha" : M.modo === "edicion" ? "Listo" : "Guardar";
  if (M.boton.dataset.t !== texto) { M.boton.dataset.t = texto; poner(M.boton, a ? icono("check", { tam: 24, grosor: 2.8 }) : null, texto); }
  quitar.hidden = !(a && a.s.hecha && M.modo === "entreno");
  const n = a && !a.s.hecha ? porMarcar(a.e) : 0;
  todas.hidden = !n;
  if (n) todas.textContent = "Marcar las " + n;
  const alto = M.panel.hidden ? 0 : M.panel.offsetHeight;
  M.capa.style.setProperty("--alto-panel", alto + "px");
  document.body.style.setProperty("--alto-panel", alto + "px");
}
