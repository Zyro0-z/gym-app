// Resumen de una sesión: lo trabajado, récords, totales, día y horas (editables) y cada ejercicio frente a la vez anterior.
import { h, animar, reducirMovimiento } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { record } from "../../ui/haptica.js";
import { atraparFoco, contarCapa } from "../../ui/capas.js";
import { portada } from "../../ui/portada.js";
import { compartirTarjeta } from "../../ui/tarjeta.js";
import { descansoTxt, kgTotal, pctTxt, serieTxt } from "../../ui/textos.js";
import { plural } from "../../core/formato.js";
import { totalesSesion, cuentaSerie, descansosDe } from "../../core/sesiones.js";
import { compararSesion } from "../../core/objetivo.js";
import { seriesPorMusculo } from "../../core/musculos.js";
import { datosTarjeta } from "../../core/tarjeta.js";
import { pildoraHoras } from "./horas.js";
import { abrirEntreno } from "./pantalla.js";
import { E } from "./estado.js";

const CURVA = "cubic-bezier(.32,.72,0,1)";

/**
 * @param {object} ses0 sesión guardada
 * @param {{ seguir?: (() => Promise<void>)|null, cambio?: { textos:string[], guardar:() => Promise<void> }|null }} op
 *   seguir: deja otra vez el entreno en curso (se terminó con series por hacer) · cambio: la rutina hecha no es la guardada
 * @returns {{ records:number }}
 */
export function mostrarResumen(ses0, { seguir = null, cambio = null } = {}) {
  const { store } = E.app, est = store.estado;
  let ses = ses0, cerrada = false;
  const comparada = compararSesion(ses, est), records = comparada.filter((x) => x.record), { series, volumen } = totalesSesion(ses, est.catalogo, est.pesajes);
  const descansos = descansosDe(ses, est.catalogo).ejercicios.map((x) => x.media);
  const nombre = ses.rutina || "Entrenamiento", kilos = volumen > 0 ? kgTotal(volumen) : null, nSeries = plural(series, "serie", "series");

  const el = h("div", { class: "modal-completo fin", role: "dialog", "aria-modal": "true", "aria-label": "Resumen de " + nombre });
  const soltarCapa = contarCapa(), soltarFoco = atraparFoco(el, () => cerrar());
  function cerrar(inmediato = false) {
    if (cerrada) return;
    cerrada = true;
    soltarFoco(); soltarCapa(); document.body.classList.remove("sin-tabbar", "con-modal");
    if (E.app.nav) E.app.nav.refrescar();
    if (inmediato || reducirMovimiento()) el.remove();
    else animar(el, [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }], { duration: 320, easing: CURVA }).then(() => el.remove());
  }

  const horas = pildoraHoras(() => ses, async (x) => { await store.guardarSesion(x); ses = x; });
  const filas = comparada.map(({ e, modo, mejor, pct, record: esRecord }, i) => h("li", { class: "fila-fin" },
    h("span", { class: "n" }, h("span", null, e.nombre), esRecord ? h("span", { class: "c-ok", role: "img", "aria-label": "Récord" }, icono("trofeo", { tam: 16, grosor: 2 })) : null),
    h("span", { class: "v num" }, mejor ? serieTxt(mejor, e, modo) : plural(e.series.length, "serie", "series"),
      descansos[i] ? h("small", null, h("span", { role: "img", "aria-label": "Descanso" }, icono("cronometro", { tam: 14, grosor: 2 })), descansoTxt(descansos[i])) : null),
    h("span", { class: ["d num", pct > 0 && "sube"] }, pct == null ? "" : pctTxt(pct))));

  const filaRutina = cambio ? h("div", { class: "fila-rutina" }, h("span", null, cambio.textos.join(" · ")), h("button", { class: "btn peq suave", onClick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true;
    try { await cambio.guardar(); } finally { b.disabled = false; }
    filaRutina.remove(); E.app.toast("Rutina actualizada");
  } }, "Actualizar rutina")) : null;

  const valores = seriesPorMusculo(ses.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, series: e.series.filter(cuentaSerie).length })), est.catalogo);
  el.append(
    h("div", { class: "fin-cuerpo" },
      h("header", { class: "fin-cab" },
        seguir ? h("button", { class: "btn-barra atras", "aria-label": "Seguir entrenando", onClick: async () => { await seguir(); cerrar(true); abrirEntreno(); } }, icono("atras", { tam: 24, grosor: 2.2 })) : null,
        h("span", { class: "t" }, nombre),
        h("button", { class: "btn-barra", "aria-label": "Compartir", onClick: () => compartirTarjeta(E.app, datosTarjeta(ses, records.map((x) => x.e.nombre), est.catalogo, est.pesajes)) }, icono("compartir", { tam: 24 }))),
      portada(valores, { etiqueta: "Músculos trabajados" }),
      h("h1", { class: "num" }, records.length ? plural(records.length, "récord", "récords") : kilos || nSeries),
      h("p", { class: "tot num" }, [records.length || kilos ? nSeries : null, records.length ? kilos : null].filter(Boolean).join(" · ")),
      horas, h("ul", { class: comparada.every((x) => x.pct == null) && "sin-pct" }, filas), filaRutina),
    h("div", { class: "fin-pie" }, h("button", { class: "btn principal", onClick: () => cerrar() }, "Listo")));
  document.body.append(el);
  document.body.classList.add("sin-tabbar", "con-modal");
  if (records.length) record();
  if (!reducirMovimiento()) animar(el.firstChild, [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 420, easing: CURVA, fill: "none" });
  return { records: records.length };
}
