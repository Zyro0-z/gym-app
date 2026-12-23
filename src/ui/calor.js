// Calendario mensual (rejilla L-D), sin caja: los días entrenados son un botón del color de su rutina.
import { h } from "./dom.js";
import { numDia, deNum, diaSemana, finDeMes } from "../core/fechas.js";

/**
 * mes «AAAA-MM»; color(iso) → color CSS del día entrenado o null; deload(iso) → en descarga; etiquetaDia(iso) → lo que dice el
 * lector de pantalla; alPulsar(iso) para los días entrenados.
 */
export function mapaCalor({ mes, hoy, color, deload = () => false, etiquetaDia = String, alPulsar }) {
  const primero = mes + "-01", celdas = ["L", "M", "X", "J", "V", "S", "D"].map((d) => h("span", { class: "dsem", "aria-hidden": "true" }, d));
  for (let n = numDia(primero), fin = numDia(finDeMes(primero)); n <= fin; n++) {
    const iso = deNum(n), ruta = color(iso), dia = String(+iso.slice(8)), clase = ["casilla num", ruta && "con", iso === hoy && "hoy", deload(iso) && "deload"];
    const style = Object.assign(ruta ? { "--ruta": ruta } : {}, iso === primero ? { gridColumnStart: diaSemana(iso) } : null);
    celdas.push(ruta ? h("button", { class: clase, style, "aria-label": etiquetaDia(iso), onClick: () => alPulsar(iso) }, dia) : h("span", { class: clase, style }, dia));
  }
  return h("div", { class: "calor" }, celdas);
}
