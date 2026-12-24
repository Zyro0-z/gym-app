// Paneles que se abren desde Hoy: cambiar de rutina y ver los ejercicios de la que toca con la carga de hoy.
import { h } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { abrirPanel } from "../ui/panel.js";
import { colorRuta } from "../ui/tema.js";
import { haceDias, serieTxt } from "../ui/textos.js";
import { plural } from "../core/formato.js";
import { rotacion, ultimaDeRutina, seriesDeHoy, referenciaDe, objetivoSerie } from "../core/objetivo.js";

/**
 * Lista de rutinas, empezando por la que toca, y «Libre» al final.
 * @param {{ marcada?: string|null, alElegir: (nombre: string|null) => void }} op  null: entreno libre
 */
export function elegirRutina(app, { marcada = null, alElegir }) {
  const { store } = app, { rutinas, sesiones } = store.estado, hoy = store.hoy();
  abrirPanel({ etiqueta: "Rutinas", clase: "panel-lista", render: (c, panel) => {
    const elegir = (nombre) => { panel.cerrar(); alElegir(nombre); };
    c.append(...rotacion(rutinas, sesiones).map((r) => {
      const ult = ultimaDeRutina(sesiones, r.nombre), suya = r.nombre === marcada;
      return h("button", { class: ["fila-panel", suya && "suya"], "aria-current": suya ? "true" : null, onClick: () => elegir(r.nombre) },
        h("i", { class: "punto-ruta", style: { background: colorRuta(rutinas, r.nombre) } }), h("span", { class: "n" }, r.nombre),
        h("span", { class: "d num" }, ult ? haceDias(ult.fecha, hoy).replace("Hace ", "") : ""));
    }), h("button", { class: "fila-panel", onClick: () => elegir(null) }, icono("mas", { tam: 18, grosor: 2.6 }), h("span", { class: "n" }, "Libre")));
  } });
}

/** Ejercicios de una rutina con el objetivo de su primera serie (o las series de hoy, si nunca se ha hecho). */
export function verEjercicios(app, rutina, empezar) {
  const { store } = app, hoy = store.hoy();
  abrirPanel({ etiqueta: "Ejercicios de " + rutina.nombre, clase: "panel-ejercicios", render: (c, panel) => {
    c.append(h("h2", null, rutina.nombre), h("ul", null, seriesDeHoy(rutina, store.estado, hoy).map((e) => {
      const r = referenciaDe(store.estado, e.ejercicioId, { rutina: rutina.nombre, hoy }), o = r.ant && objetivoSerie(r.ant.series[0], r);
      return h("li", null, h("span", { class: "n" }, r.cat ? r.cat.nombre : e.ejercicioId),
        h("span", { class: "d num" }, o ? serieTxt(o, { tipo: r.cat && r.cat.tipoAncla }, r.modo) : plural(e.series, "serie", "series")));
    })), h("button", { class: "btn principal", onClick: () => { panel.cerrar(); empezar(); } }, "Empezar"));
  } });
}
