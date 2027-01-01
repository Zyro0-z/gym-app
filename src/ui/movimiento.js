// La figura que hace el ejercicio (assets/mov/): animada o, con `quieta`, su primer cuadro. Va sin caja, sobre el fondo que haya.
// Los ficheros traen los músculos en rojo (principales) y naranja (secundarios), que ya es la escala térmica; con las otras, un
// filtro de color los pasa a los tonos del mapa corporal y deja los grises como están.
import { h, s, reducirMovimiento } from "./dom.js";
import { movimientoDe } from "../core/movimientos.js";

const CARPETA = "assets/mov/", CACHE = "mov-1";   // la misma caché que sw.js
/** Gris, rojo y naranja de los ficheros (medianas, sRGB) y el brillo máximo del rojo, que es el que toma el color entero. */
const GRIS = [.596, .616, .635], ROJO = [.69, .275, .243], NARANJA = [.655, .463, .337], BRILLO = .86;

const inversa = ([[a, b, c], [d, e, f], [g, i, j]]) => {
  const A = e * j - f * i, B = f * g - d * j, C = d * i - e * g, det = a * A + b * B + c * C;
  return [[A, c * i - b * j, b * f - c * e], [B, a * j - c * g, c * d - a * f], [C, b * g - a * i, a * e - b * d]].map((r) => r.map((x) => x / det));
};
/** Matriz de feColorMatrix que lleva el rojo a `p` y el naranja a `q` ([r, g, b] de 0 a 1) sin tocar los grises. */
export function matrizColor(p, q) {
  const columnas = (x, y, z) => [0, 1, 2].map((i) => [x[i], y[i], z[i]]), por = (c, k) => c.map((x) => x * k);
  const desde = inversa(columnas(GRIS, ROJO, NARANJA)), hasta = columnas(GRIS, por(p, ROJO[0] / BRILLO), por(q, NARANJA[0] / BRILLO));
  return hasta.map((f) => [...[0, 1, 2].map((j) => +f.reduce((t, x, i) => t + x * desde[i][j], 0).toFixed(4)), 0, 0].join(" ")).join(" ") + " 0 0 0 1 0";
}

let filtro = null, ultimo = "";
/** Pone al día el filtro con la escala elegida en Ajustes › Apariencia. */
function colorear() {
  const r = document.documentElement;
  if (!filtro) {
    filtro = s("feColorMatrix", { type: "matrix" });
    document.body.append(s("svg", { class: "filtros", "aria-hidden": "true" }, s("filter", { id: "mov-color", "color-interpolation-filters": "sRGB" }, filtro)));
  }
  const sonda = h("i", { hidden: true }), lee = (n) => { sonda.style.color = `var(--mapa-${n})`; const t = getComputedStyle(sonda).color, v = t.match(/[\d.]+(?:e-?\d+)?/g).map(Number); return (t.startsWith("rgb") ? v.map((x) => x / 255) : v).slice(0, 3); };
  document.body.append(sonda);
  const m = matrizColor(lee(3), lee(2));
  sonda.remove();
  r.classList.toggle("mapa-termico", r.style.getPropertyValue("--mapa-4").toUpperCase() === "#FF3D2E");
  if (m !== ultimo) { ultimo = m; filtro.setAttribute("values", m); }
}

/**
 * La imagen, o null si el ejercicio no tiene.
 * @param {{ quieta?: boolean, alt?: string, alFallar?: () => void }} op  `alFallar`: no se ha podido cargar (sin conexión y sin guardar)
 */
export function movimiento(id, { quieta = false, alt = "", alFallar = null } = {}) {
  const m = movimientoDe(id);
  if (!m) return null;
  colorear();
  return h("img", { class: "mov", alt, draggable: false, decoding: "async", onError: alFallar, src: CARPETA + m.fichero + (quieta || reducirMovimiento() ? "-0" : "") + ".webp" });
}
/** El primer cuadro en un cuadrado, encuadrado en los músculos. */
export function miniatura(id, op = {}) {
  const img = movimiento(id, { ...op, quieta: true }), m = img && movimientoDe(id);
  if (img && m.x != null) { img.style.objectFit = "cover"; img.style.objectPosition = m.x + "% 50%"; }
  return img;
}

/** Guarda para usarlas sin conexión las de estos ejercicios que falten, de una en una. */
export async function guardarMovimientos(ids) {
  if (!("caches" in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  const c = await caches.open(CACHE), hay = new Set((await c.keys()).map((r) => new URL(r.url).pathname));
  const faltan = new Set(ids.map(movimientoDe).filter(Boolean).flatMap((m) => [CARPETA + m.fichero + "-0.webp", CARPETA + m.fichero + ".webp"]));
  for (const f of faltan) if (!hay.has(new URL(f, document.baseURI).pathname)) await fetch(f);   // las guarda el service worker
}
