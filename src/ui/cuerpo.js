// Diagrama corporal: assets/cuerpo-muscular.svg (dos imágenes transparentes, frente y espalda, con una región por trozo de
// músculo, ids «m-<músculo>-<lado>-<n>»; lo genera tools/cuerpo/generar.py) en línea y sin caja, sobre el fondo de la pantalla.
// La figura va apagada en oscuro; lo que trabaja se ve entero y teñido, multiplicado sobre la imagen para conservar las fibras.
// El SVG se parsea una vez y cada diagrama es una copia. La alternativa textual es la etiqueta, que nombra los grupos de más
// a menos, y la lista que acompaña al diagrama.
import { h, s as sv } from "./dom.js";
import { seleccion } from "./haptica.js";

let pedida = null, plantilla = null, serie = 0;
/** Pide la plantilla del SVG y sus imágenes (una vez). La app lo hace al abrirse, para que la portada salga con la primera pantalla. */
export const cargarCuerpo = () => (pedida ||= fetch("assets/cuerpo-muscular.svg").then((r) => { if (!r.ok) throw new Error("sin diagrama"); return r.text(); }).then((txt) => {
  const t = document.createElement("template");
  t.innerHTML = txt.replace(/<!--[\s\S]*?-->/g, "");
  plantilla = t.content.firstElementChild;
  for (const i of plantilla.querySelectorAll("image")) new Image().src = i.getAttribute("href");
}));
/** Llama a `fn` con la plantilla, que tiene que clonar: al momento si ya está o cuando llegue. */
export function conCuerpo(fn) { if (plantilla) fn(plantilla); else cargarCuerpo().then(() => fn(plantilla)).catch(() => {}); }

/** ¿La región `id` (sin «m-») encaja con el patrón (admite «*» final como prefijo)? */
export const encaja = (id, patron) => (patron.endsWith("*") ? id.startsWith(patron.slice(0, -1)) : id === patron);

export const NIVELES = 4;
/** Nivel 0..4 de un valor respecto al máximo (0 = sin datos). */
export const nivelDe = (v, max) => (!(v > 0) || !(max > 0) ? 0 : Math.max(1, Math.min(NIVELES, Math.ceil((v / max) * NIVELES))));
/** Color de un nivel en la escala del mapa (Ajustes › Apariencia). */
export const colorNivel = (n) => (n ? `var(--mapa-${n})` : null);

/**
 * La figura pintada.
 * @param {(id: string) => string|null} colorDe  color de cada región («dorsal-i-1») o null si no trabaja
 * @param {{ caja?: string, soloPiernas?: boolean }} op  recorte del dibujo y si se quita lo que no es pierna
 */
export function pintarCuerpo(base, colorDe, { caja = base.getAttribute("viewBox"), soloPiernas = false } = {}) {
  const orig = base.cloneNode(true), id = ++serie, copia = (x) => x.cloneNode(false), imagenes = [...orig.querySelectorAll("image")], activos = [];
  for (const p of orig.querySelectorAll(".musculos path")) {
    const color = colorDe(p.id.slice(2));
    p.removeAttribute("id");
    if (color) { p.style.fill = color; activos.push(p); }
  }
  return sv("svg", { viewBox: caja, "aria-hidden": "true" },
    sv("defs", null, soloPiernas ? sv("clipPath", { id: "piernas-" + id }, copia(orig.querySelector("#solo-piernas path"))) : null, sv("clipPath", { id: "activos-" + id }, activos.map(copia))),
    sv("g", { "clip-path": soloPiernas ? `url(#piernas-${id})` : null },
      sv("g", { class: "base" }, imagenes.map(copia)),
      sv("g", { "clip-path": `url(#activos-${id})` }, imagenes.map(copia)),
      sv("g", { class: "tinte" }, activos)));
}

const DIST_CERCA = [0, 7, 14];   // px alrededor del dedo donde se busca una zona si se toca justo al lado

/**
 * Mapa de grupos o músculos: [{ nombre, tokens: ["pecho-*", …], valor }].
 * Opciones: `etiqueta` y `unidad(v)` para el texto alternativo; `color(g)` → color de su zona (si no, según su nivel
 * respecto al mayor); `alTocar(g)` al tocar una zona o justo al lado.
 */
export function diagramaCuerpo(grupos, { etiqueta = "Diagrama muscular", unidad = String, color = null, alTocar = null } = {}) {
  const max = Math.max(0, ...grupos.map((g) => g.valor || 0)), orden = grupos.filter((g) => g.valor > 0).sort((a, b) => b.valor - a.valor);
  const el = h("div", { class: "figura", role: "img",
    "aria-label": etiqueta + (orden.length ? ". De más a menos: " + orden.map((g) => g.nombre + ", " + unidad(g.valor)).join("; ") + "." : ". Sin datos.") });
  const grupoDe = (id) => grupos.find((g) => g.tokens.some((t) => encaja(id, t)));
  conCuerpo((base) => {
    el.replaceChildren(pintarCuerpo(base, (id) => { const g = grupoDe(id); return g ? (color ? color(g) : colorNivel(nivelDe(g.valor, max))) : null; }));
    el.classList.add("cargada");
    if (alTocar) tocable(base);
  });

  /** Capa transparente con todas las regiones que pertenecen a algún grupo. */
  function tocable(base) {
    const zonas = new Map();
    for (const p of base.querySelectorAll(".musculos path")) { const g = grupoDe(p.id.slice(2)); if (g) zonas.set(sv("path", { d: p.getAttribute("d") }), g); }
    el.firstElementChild.append(sv("g", { class: "toque" }, [...zonas.keys()]));
    el.addEventListener("click", (ev) => {
      for (const r of DIST_CERCA) for (let k = 0; k < (r ? 8 : 1); k++) {
        const a = (k * Math.PI) / 4, q = document.elementsFromPoint(ev.clientX + r * Math.cos(a), ev.clientY + r * Math.sin(a)).find((x) => zonas.has(x));
        if (q) { seleccion(); alTocar(zonas.get(q)); return; }
      }
    });
  }
  return el;
}
