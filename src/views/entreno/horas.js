// Día, inicio y fin de una sesión: el texto corto y el panel para cambiarlos. Lo usan el resumen al terminar y la edición.
import { h, poner } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { abrirPanel } from "../../ui/panel.js";
import { alTocar, campoNativo } from "../../ui/teclado.js";
import { seleccion } from "../../ui/haptica.js";
import { durCorta, diaYMes, diaYNumero, fechaCorta } from "../../ui/textos.js";
import { minutosDelDia } from "../../core/fechas.js";

const PASO = 5, DIA = 1440;
const hm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

/** Minutos de inicio a fin (cruzando la medianoche si hace falta) o null si falta alguna hora. */
export function minutosEntre(inicio, fin) {
  const a = minutosDelDia(inicio), b = minutosDelDia(fin);
  return a == null || b == null ? null : (b - a + DIA) % DIA;
}
/** «Jueves 17 · 21:27 – 22:38»; de otro mes, «17 nov · …». */
export const horasTxt = ({ fecha, inicio, fin }, hoy) => (fecha.slice(0, 7) === hoy.slice(0, 7) ? diaYNumero(fecha) : fechaCorta(fecha, hoy)) + (inicio || fin ? " · " + (inicio || "–") + " – " + (fin || "–") : "");

/**
 * Botón con las horas y la duración de una sesión guardada: al tocarlo se cambian el día, el inicio y el fin.
 * @param {() => object} leer            la sesión tal como está ahora
 * @param {(ses: object) => Promise<void>} guardar
 */
export function pildoraHoras(leer, guardar) {
  const el = h("button", { class: "pildora-horas num", onClick: () => abrirHoras(leer(), async ({ fecha, inicio, fin }) => {
    const ses = leer();
    await guardar(Object.assign({}, ses, { fecha, inicio: inicio || null, fin: fin || null, duracion: minutosEntre(inicio, fin) ?? ses.duracion ?? null }));
    pintar();
  }) });
  function pintar() {
    const { inicio, fin, duracion } = leer(), t = inicio && fin ? inicio + " – " + fin : "", d = duracion ? durCorta(duracion) : "";
    poner(el, icono("cronometro", { tam: 20, grosor: 2 }), t || null, d ? h("span", { class: "d" }, d) : null, icono("lapiz", { tam: 17, grosor: 2 }));
    el.setAttribute("aria-label", "Cambiar día, inicio y fin: " + [t, d].filter(Boolean).join(", "));
  }
  pintar();
  return el;
}

export function abrirHoras({ fecha, inicio, fin, duracion = null }, alGuardar) {
  const v = { fecha, inicio: inicio || "", fin: fin || "" };
  abrirPanel({ etiqueta: "Día, inicio y fin", render: (c, p) => {
    const dia = h("span", { class: "etq" }), dur = h("span", { class: "etq fuerte num" }), inFecha = campoNativo("date", "Día", v.fecha, (x) => { v.fecha = x; pintar(); });
    const campos = [["inicio", "Inicio"], ["fin", "Fin"]].map(([k, etiqueta]) => {
      const n = h("span", { class: "n num" }), inHora = campoNativo("time", "Hora de " + etiqueta.toLowerCase(), v[k], (x) => { v[k] = x; pintar(); });
      const paso = (d) => alTocar(h("button", { class: "paso", "aria-label": etiqueta + ", " + PASO + " minutos " + (d > 0 ? "más" : "menos") }, icono(d > 0 ? "mas" : "menos", { tam: 24, grosor: 2.4 })), () => {
        const x = minutosDelDia(v[k]) ?? minutosDelDia(v[k === "fin" ? "inicio" : "fin"]) ?? 720;
        v[k] = hm((((d > 0 ? Math.floor(x / PASO) + 1 : Math.ceil(x / PASO) - 1) * PASO) + DIA) % DIA); seleccion(); pintar();
      }, true);
      return { k, n, inHora, el: h("div", { class: "campo-num hora" }, h("div", { class: "valor" }, h("span", { class: "u" }, etiqueta), n, inHora), h("div", { class: "pasos" }, paso(-1), paso(1))) };
    });
    function pintar() {
      const m = minutosEntre(v.inicio, v.fin);
      dia.textContent = diaYMes(v.fecha); inFecha.value = v.fecha;
      dur.textContent = m != null ? durCorta(m) : duracion ? durCorta(duracion) : "";
      for (const x of campos) { x.n.textContent = v[x.k] || "–"; x.inHora.value = v[x.k]; }
    }
    pintar();
    c.append(h("div", { class: "cab" }, h("span", { class: "dia" }, dia, icono("lapiz", { tam: 16, grosor: 2 }), inFecha), dur),
      h("div", { class: "campos-num dos" }, campos.map((x) => x.el)),
      h("button", { class: "btn principal", onClick: async () => { await alGuardar(v); p.cerrar(); } }, "Guardar"));
  } });
}
