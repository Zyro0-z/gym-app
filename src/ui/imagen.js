// La imagen de cada ejercicio (assets/ejercicios/): figura gris con los músculos principales en azul, sin fondo. Va entera y sin caja.
import { h } from "./dom.js";
import { tieneImagen } from "../core/imagenes.js";

const CARPETA = "assets/ejercicios/", CACHE = "img-1";   // la misma caché que sw.js

/**
 * La imagen, o null si el ejercicio no tiene.
 * @param {{ mini?: boolean, alt?: string, alFallar?: () => void }} op  `alFallar`: no se ha podido cargar (sin conexión y sin guardar)
 */
export function imagenDe(id, { mini = false, alt = "", alFallar = null } = {}) {
  return tieneImagen(id) ? h("img", { class: "imagen", alt, draggable: false, decoding: "async", onError: alFallar, src: CARPETA + id + (mini ? "-mini" : "") + ".webp" }) : null;
}

/** Guarda para usarlas sin conexión las de estos ejercicios que falten, de una en una. */
export async function guardarImagenes(ids) {
  if (!("caches" in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) return;
  const hay = new Set((await (await caches.open(CACHE)).keys()).map((r) => new URL(r.url).pathname));
  for (const id of new Set(ids.filter(tieneImagen))) for (const f of [CARPETA + id + "-mini.webp", CARPETA + id + ".webp"])
    if (!hay.has(new URL(f, document.baseURI).pathname)) await fetch(f);   // las guarda el service worker
}
