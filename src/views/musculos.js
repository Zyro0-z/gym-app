// Progreso › Por músculo: series efectivas de cada músculo por semana. Las del principal cuentan enteras y las de un
// secundario, una fracción (Ajustes › Objetivos).
import { h, poner, reducirMovimiento } from "../ui/dom.js";
import { seccion, lista, celda, vacio } from "../ui/controles.js";
import { fmt, plural } from "../core/formato.js";
import { diagramaCuerpo } from "../ui/cuerpo.js";
import { lunesDe, numDia } from "../core/fechas.js";
import { asignarMusculos } from "../core/musculos.js";
import { semanaInicial } from "../core/semanal.js";
import { cabSemana, filaSeries } from "./progreso.js";

const n1 = (x) => fmt(x, Number.isInteger(Math.round(x * 100) / 100) ? 0 : x * 10 === Math.round(x * 10) ? 1 : 2);

/**
 * Ejercicios sin músculos: los que el catálogo base conoce se rellenan con un toque y el resto se listan para asignarlos a
 * mano. null si no falta ninguno.
 */
export function seccionAsignarMusculos(app, repintar) {
  const { store } = app, r = asignarMusculos(store.estado.catalogo), sin = r.sinCoincidencia;
  if (!r.cambiados && !sin.length) return null;
  const celdas = sin.map((ej) => celda({ titulo: ej.nombre, chevron: true, alPulsar: () => app.nav.ir("ejercicioCat/" + encodeURIComponent(ej.id)) }));
  if (r.cambiados) celdas.unshift(celda({ titulo: "Asignar músculos automáticamente", valor: String(r.cambiados), estilo: "accion", alPulsar: async () => {
    const x = asignarMusculos(store.estado.catalogo);
    await store.guardarCatalogo(x.catalogo);
    app.toast(plural(x.cambiados, "ejercicio actualizado", "ejercicios actualizados")); repintar();
  } }));
  return seccion({ cab: "Músculos por asignar" }, lista(celdas));
}

export function vistaMusculos(_p, app) {
  const { store } = app;
  let lunes = null;
  return {
    titulo: "Por músculo", grande: false,
    render(c) {
      const A = store.analisis(), repintar = () => this.render(c);
      if (!A.sesiones.length) { poner(c, vacio({ icono: "pesa", titulo: "Sin series todavía", texto: "Cuando entrenes aparecerán aquí las series de cada músculo por semana." })); return; }
      const ver = lunes || semanaInicial(A.sesiones, A.hoy), atras = (numDia(lunesDe(A.hoy)) - numDia(ver)) / 7, V = A.volumenMusculos({ semanas: atras + 1 });
      const filas = V.filas.map((f) => ({ ...f, n: f.porSemana[0] })).filter((f) => f.n > 0).sort((a, b) => b.n - a.n), tope = Math.max(1, ...filas.map((f) => f.n)), els = new Map();
      const marcar = (nombre) => { for (const [n, el] of els) el.classList.toggle("marcada", n === nombre); };
      poner(c, h("div", { class: "pagina" }, h("section", { class: "bloque primero" },
        cabSemana(A, ver, filas.length ? plural(filas.length, "músculo", "músculos") : "Sin entrenos", (l) => { lunes = l; repintar(); }),
        diagramaCuerpo(filas.map((f) => ({ nombre: f.nombre, tokens: [f.id + "-*"], valor: f.n })), { etiqueta: "Series efectivas por músculo", unidad: (v) => n1(v) + (v === 1 ? " serie" : " series"),
          alTocar: (g) => { marcar(g.nombre); els.get(g.nombre).scrollIntoView({ block: "center", behavior: reducirMovimiento() ? "auto" : "smooth" }); } }),
        h("div", { class: "series-grupos" }, filas.map((f) => { const el = filaSeries({ nombre: f.nombre, n: f.n, texto: n1(f.n), tope, rango: "neutro", alPulsar: () => app.nav.ir("grupo/" + encodeURIComponent(f.grupo)) }); els.set(f.nombre, el); return el; })))),
        seccionAsignarMusculos(app, repintar));
    },
  };
}
vistaMusculos.pestana = "progreso";
