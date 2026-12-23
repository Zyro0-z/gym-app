// Portada de Hoy y del resumen: el cuerpo recortado (tronco o piernas) con lo que trabaja la sesión teñido en la escala del
// mapa. Se funde con el fondo por abajo.
import { h } from "./dom.js";
import { cargarCuerpo, pintarCuerpo, nivelDe, colorNivel } from "./cuerpo.js";

const PIERNA = new Set(["recto-femoral", "vastos", "aductores", "isquiotibiales", "gemelos", "soleo", "gluteo-mayor", "gluteo-medio"]);
const CAJA = { tronco: "0 0 937 565", piernas: "0 425 937 565" };

/** Mitad del cuerpo donde caen más series. */
export function zonaDe(valores) {
  let abajo = 0, total = 0;
  for (const k in valores) { total += valores[k]; if (PIERNA.has(k)) abajo += valores[k]; }
  return abajo > total / 2 ? "piernas" : "tronco";
}

/**
 * @param {Object<string, number>} valores  series por músculo (core/musculos.js, seriesPorMusculo)
 * @param {{ etiqueta?: string }} op        con etiqueta es una imagen para el lector de pantalla; sin ella, decoración
 */
export function portada(valores, { etiqueta = null } = {}) {
  const zona = zonaDe(valores), max = Math.max(0, ...Object.values(valores));
  const el = h("div", { class: "portada " + zona, role: etiqueta ? "img" : null, "aria-label": etiqueta, "aria-hidden": etiqueta ? null : "true" });
  // Los que apenas ayudan (nivel 1) se quedan sin pintar: en pequeño solo ensucian
  const color = (id) => { const n = nivelDe(valores[id.replace(/-[id]-\d+$/, "")] || 0, max); return n > 1 ? colorNivel(n) : null; };
  cargarCuerpo().then((base) => {
    el.replaceChildren(pintarCuerpo(base, color, { caja: CAJA[zona], soloPiernas: zona === "piernas" }));
    el.classList.add("cargada");
  }).catch(() => {});
  return el;
}
