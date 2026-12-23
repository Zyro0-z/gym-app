// Piezas compartidas por varias vistas.
import { h } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { totalesSesion as totalesDeCore } from "../core/sesiones.js";

/** Totales de una sesión del modelo: series que cuentan y volumen (`est`: estado del store, por el catálogo y los pesajes). */
export function totalesSesion(s, est) {
  const t = totalesDeCore(s, est.catalogo, est.pesajes);
  return { series: t.series, vol: t.volumen };
}

export const sesionesOrdenadas = (est) => est.sesiones.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? 1 : -1));

/** Abre una sesión; si hay varias el mismo día (`sesiones`), pregunta cuál en una hoja de acciones. */
export async function abrirSesionDelDia(app, sesiones, titulo) {
  let s = sesiones[0];
  if (!s) return;
  if (sesiones.length > 1) {
    const id = await app.hojaAcciones({ mensaje: titulo + ": " + sesiones.length + " sesiones",
      opciones: sesiones.map((x) => ({ texto: (x.rutina || "Entrenamiento libre") + (x.inicio ? " · " + x.inicio : ""), valor: x.id })) });
    s = id && sesiones.find((x) => x.id === id);
    if (!s) return;
  }
  app.nav.ir("sesion/" + encodeURIComponent(s.id));
}

const PERIODOS = [{ valor: 90, texto: "3 meses" }, { valor: 180, texto: "6 meses" }, { valor: 365, texto: "1 año" }];
/** Periodos que recortan algo en un historial de `dias` días, y «Todo» (0) al final. Vacío si no hay nada que recortar. */
export function periodosPara(dias) {
  const r = PERIODOS.filter((p) => p.valor < dias);
  return r.length ? r.concat([{ valor: 0, texto: "Todo" }]) : [];
}

/** Flechas ‹ › para pasar de una semana o un mes a otro: `ir(-1 | 1)`. */
export const flechas = (que, antes, despues, ir) => h("span", { class: "flechas" }, [[-1, "anterior", "chevron-izq", antes], [1, "siguiente", "chevron", despues]].map(([d, cual, ic, puede]) =>
  h("button", { "aria-label": que + " " + cual, disabled: !puede, onClick: () => ir(d) }, icono(ic, { tam: 22, grosor: 2.2 }))));
