// El ejercicio a la vista (sus series y lo que queda) y su menú: cambiar, ordenar, historial, discos y quitar.
import { h, poner, animar, reducirMovimiento } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { seccion, lista, celda, reordenable, deslizable } from "../../ui/controles.js";
import { abrirPanel, abrirMenu } from "../../ui/panel.js";
import { movimiento, miniatura } from "../../ui/movimiento.js";
import { camposNumericos } from "../../ui/teclado.js";
import { seleccion } from "../../ui/haptica.js";
import { fechaCorta, capital, haceDias, serieTxt } from "../../ui/textos.js";
import { canon } from "../../core/nombres.js";
import { nombreMusculo } from "../../core/musculos.js";
import { mitadDeSeries } from "../../core/objetivo.js";
import { rpeTxt } from "../../core/rpe.js";
import { elegirEjercicio } from "../selector.js";
import { E, vacia, nombreDe, tipoDeCatalogo, deCatalogo, contarHechas } from "./estado.js";
import { guardarYa, pintarTodo } from "./pantalla.js";
import { ejActual, serieActual, pendiente, siguienteEjercicio, diaDe, refDe, anteriores, prefijar, irA } from "./serie.js";
import { descartar } from "./revision.js";
import { calculadoraDiscos } from "./herramientas.js";

const nombre = (e) => e.nombre || nombreDe(e.ejercicioId);

export function pintarCuerpo({ animado = false } = {}) {
  const M = E.M, e = ejActual(), viva = M.modo === "entreno";
  const vista = h("div", { class: "en-ejercicio" });
  M.filas = [];
  if (e) {
    const prev = anteriores(e), { ant, vieja } = refDe(e), mini = miniatura(e.ejercicioId, { alFallar: () => { mini.parentNode.parentNode.classList.remove("con-mov"); mini.parentNode.remove(); } });
    M.filas = e.series.map((s, j) => fila(e, s, j, prev[j]));
    vista.append(
      h("div", { class: ["en-nombre", mini && "con-mov"] }, mini && h("button", { class: "en-mov", "aria-label": "Ver el movimiento de " + nombre(e), onClick: () => verMovimiento(e) }, mini), h("h1", { class: nombre(e).length > 20 && "largo" }, nombre(e)),
        h("button", { class: "btn-barra", "aria-label": "Opciones de " + nombre(e), onClick: (ev) => menuEjercicio(ev.currentTarget) }, icono("opciones", { tam: 24 }))),
      h("div", { class: "en-meta" }, metaRango(e), prev.some(Boolean) ? h("span", { class: "num" }, vieja ? haceDias(ant.ses.fecha, diaDe()) : "Antes") : null),
      h("div", { class: "en-series" }, M.filas.map((f) => f.el)),
      h("button", { class: "en-mas", onClick: anadirSerie }, icono("mas", { tam: 20, grosor: 2.4 }), "Serie"));
  }
  M.luego = h("div", { class: "en-luego" });
  vista.append(M.luego, h("div", { class: "en-pie" },
    h("button", { class: "en-mas", onClick: anadirEjercicio }, icono("mas", { tam: 20, grosor: 2.4 }), "Ejercicio"),
    viva ? h("button", { class: "en-descartar", onClick: descartar }, "Descartar") : null));
  poner(M.cuerpo, vista);
  M.cuerpo.scrollTop = 0;
  if (animado && !reducirMovimiento()) animar(vista, [{ opacity: 0, transform: "translateY(26px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 420, easing: "cubic-bezier(.32,.72,0,1)", fill: "none" });
}

/** Pone al día las filas, los ejercicios que quedan y el desplazamiento, sin rehacer la pantalla. */
export function refrescarCuerpo() {
  const M = E.M, a = serieActual(), viva = M.modo === "entreno";
  for (const f of M.filas) f.pintar(a);
  poner(M.luego, M.d.ejercicios.map((e, i) => {
    if (i === M.i || (viva && pendiente(e) < 0)) return null;
    const s = e.series[Math.max(0, pendiente(e))];
    return h("button", { onClick: () => { M.num.cerrar(); irA(i); } }, h("span", null, nombre(e)), h("span", { class: "num" }, s && s.peso !== "" ? serieTxt(s, e, refDe(e).modo) : ""));
  }));
  // La fila de la serie que estás tocando no queda debajo del panel
  if (a && M.filas[a.j] && !M.panel.hidden) {
    const f = M.filas[a.j].el.getBoundingClientRect(), tope = M.panel.getBoundingClientRect().top - 8;
    if (f.bottom > tope) M.cuerpo.scrollBy({ top: f.bottom - tope, behavior: reducirMovimiento() ? "auto" : "smooth" });
  }
}

function fila(e, s, j, ant) {
  const modo = refDe(e).modo, antes = ant ? serieTxt(ant, e, modo) : "";
  const n = h("span", { class: "en-n" }), v = h("span", { class: "en-v num" }), r = h("span", { class: "en-r num" });
  const b = h("button", { class: "en-serie", onClick: () => {
    E.M.num.cerrar();
    if (s.hecha) E.M.sel = E.M.sel === j ? null : j; else E.M.sel = pendiente(e) === j ? null : j;
    seleccion(); pintarTodo();
  } }, n, h("span", null, v, r), h("span", { class: "en-a num" }, antes));
  let marca = null;
  return {
    el: deslizable(b, () => quitarSerie(e, j)),
    pintar(a) {
      const act = !!a && a.e === e && a.j === j, m = s.hecha ? "ok" : s.tipo === "calentamiento" ? "C" : String(j + 1);
      b.classList.toggle("hecha", !!s.hecha);
      b.classList.toggle("actual", act);
      if (act) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
      if (m !== marca) { marca = m; poner(n, m === "ok" ? icono("check", { tam: 16, grosor: 3.2 }) : m); }
      v.textContent = serieTxt(s, e, modo); r.textContent = s.rpe ? "@" + rpeTxt(s.rpe) : "";
      b.setAttribute("aria-label", "Serie " + (j + 1) + ": " + v.textContent + (s.rpe ? ", RPE " + rpeTxt(s.rpe) : "") + (s.hecha ? ", hecha" : ", sin hacer") + (antes ? ". Antes " + antes : ""));
    },
  };
}

function anadirSerie() {
  const e = ejActual(), u = e.series[e.series.length - 1];
  E.M.num.cerrar();
  e.series.push(Object.assign(vacia(), u ? { peso: u.peso, reps: u.reps, meta: u.meta } : {}));
  prefijar(e);
  E.M.sel = null; seleccion(); guardarYa(); pintarTodo({ estructura: true });
}

function quitarSerie(e, j) {
  const quitada = e.series.splice(j, 1)[0];
  E.M.sel = null; guardarYa(); pintarTodo({ estructura: true });
  E.app.toast("Serie " + (j + 1) + " eliminada", { icono: "papelera", accion: { texto: "Deshacer", alPulsar: () => {
    if (!E.M || !E.M.d.ejercicios.includes(e)) return;
    e.series.splice(Math.min(j, e.series.length), 0, quitada); guardarYa(); pintarTodo({ estructura: true });
  } } });
}

/** El ejercicio en movimiento, en grande, y lo que trabaja. */
function verMovimiento(e) {
  const m = (deCatalogo(e.ejercicioId) || {}).musculos || {}, p = m.p || [], s = (m.s || []).filter((x) => !p.includes(x)), lista = (l) => l.map(nombreMusculo).join(" · ");
  E.M.num.cerrar();
  abrirPanel({ etiqueta: "Movimiento de " + nombre(e), clase: "panel-mov", render: (c, panel) => {
    c.append(h("h2", null, nombre(e)), h("div", { class: "lienzo" }, movimiento(e.ejercicioId, { alFallar: () => panel.cerrar() })),
      p.length ? h("p", null, lista(p)) : "", s.length ? h("p", { class: "c-2" }, lista(s)) : "");
  } });
}

/* ---------- Rango de repeticiones ---------- */

function metaRango(e) {
  const r = refDe(e), g = r.rango, reps = g ? (g.min === g.max ? g.min : g.min + "–" + g.max) + " reps" : "Sin rango";
  const texto = [reps + (r.cat && r.cat.unilateral ? " por lado" : ""), e.rpeObjetivo ? "RPE " + rpeTxt(e.rpeObjetivo) : null, r.descarga ? "Descarga" : null].filter(Boolean).join(" · ");
  return r.cat ? h("button", { class: "num", "aria-label": "Cambiar el rango: " + texto, onClick: () => editarRango(e) }, texto) : h("span", { class: "num" }, texto);
}

function editarRango(e) {
  const g = refDe(e).rango || { min: 8, max: 12 }, v = { min: g.min, max: g.max }, limite = (n) => Math.max(1, Math.min(100, Math.round(n)));
  E.M.num.cerrar();
  abrirPanel({ etiqueta: "Rango de repeticiones", render: (c, p) => {
    const campo = (k, etiqueta) => ({ etiqueta, unidad: "", corto: etiqueta, decimal: false, valor: () => v[k], poner: (n) => { v[k] = limite(n); }, salto: (d, n) => n + d });
    const guardar = async () => {
      num.guardar();
      const rangoReps = { min: Math.min(v.min, v.max), max: Math.max(v.min, v.max) };
      await E.app.store.guardarCatalogo(E.app.store.estado.catalogo.map((x) => (x.id === e.ejercicioId ? Object.assign({}, x, { rangoReps }) : x)));
      p.cerrar();
      if (!E.M) return;
      E.M.refs.delete(e.ejercicioId);
      if (E.M.modo === "entreno") { for (const s of e.series) if (!s.hecha && s.peso === s.meta) { s.peso = ""; s.reps = ""; } prefijar(e); guardarYa(); }
      pintarTodo({ estructura: true });
    };
    const boton = h("button", { class: "btn principal", onClick: guardar }, "Guardar");
    const num = camposNumericos({ campos: [campo("min", "Mínimo"), campo("max", "Máximo")], aceptar: { etiqueta: "Guardar", alPulsar: guardar }, alCambiar: () => { boton.hidden = num.abierto; } });
    c.append(h("div", { class: "cab" }, h("span", { class: "etq" }, "Mínimo"), h("span", { class: "etq" }, "Máximo")), num.campos, boton, num.teclado);
  } });
}

/* ---------- Menú ---------- */

async function menuEjercicio(ancla) {
  const e = ejActual(), M = E.M;
  M.num.cerrar();
  const op = [{ texto: "Cambiar ejercicio", valor: "cambiar", icono: "repetir" }];
  if (M.d.ejercicios.length > 1) op.push({ texto: "Ordenar", valor: "ordenar", icono: "arrastrar" });
  op.push({ texto: "Historial", valor: "historial", icono: "progreso" });
  if (canon((deCatalogo(e.ejercicioId) || {}).tipoMaterial || "") === "barra") op.push({ texto: "Discos", valor: "discos", icono: "pesa" });
  op.push({ texto: "Quitar", valor: "quitar", icono: "papelera", peligro: true });
  const r = await abrirMenu(ancla, op, "Opciones de " + nombre(e));
  if (!r || E.M !== M) return;
  if (r === "ordenar") ordenar();
  else if (r === "historial") verHistoria(e);
  else if (r === "discos") calculadoraDiscos(e);
  else if (r === "cambiar") cambiarEjercicio(e);
  else quitarEjercicio(e);
}

/** Sustituye el ejercicio por otro (equivalentes del mismo músculo arriba); las series sin hacer pasan a su objetivo. */
async function cambiarEjercicio(e) {
  const x = await elegirEjercicio(E.app, { titulo: "Cambiar ejercicio", parecidosA: e.ejercicioId });
  if (!x || !E.M) return;
  e.ejercicioId = x.ejercicioId; e.nombre = x.nombre; delete e.tipo; Object.assign(e, tipoDeCatalogo(x.ejercicioId));
  if (E.M.modo === "entreno") { if (refDe(e).vuelta) e.vuelta = true; else delete e.vuelta; for (const s of e.series) if (!s.hecha) { s.peso = ""; s.reps = ""; } prefijar(e); }
  guardarYa(); pintarTodo({ animado: true });
}

async function quitarEjercicio(e) {
  const M = E.M;
  if (e.series.some((s) => s.hecha) && !(await E.app.confirmar("¿Quitar " + nombre(e) + "?", "Tiene series hechas que se perderán.", "Quitar", true))) return;
  if (E.M !== M) return;
  const i = M.d.ejercicios.indexOf(e);
  M.d.ejercicios.splice(i, 1);
  let k = Math.min(i, M.d.ejercicios.length - 1);
  if (k >= 0 && pendiente(M.d.ejercicios[k]) < 0 && siguienteEjercicio(k) >= 0) k = siguienteEjercicio(k);
  irA(Math.max(0, k));
}

function ordenar() {
  const d = E.M.d;
  abrirPanel({ etiqueta: "Ordenar ejercicios", clase: "panel-lista", render: (c, p) => {
    const mover = (desde, hasta) => {
      if (!E.M || hasta < 0 || hasta >= d.ejercicios.length) return;
      const act = ejActual(), [x] = d.ejercicios.splice(desde, 1);
      d.ejercicios.splice(hasta, 0, x);
      E.M.i = d.ejercicios.indexOf(act);
      guardarYa(); pintarTodo({ estructura: true }); p.repintar();
    };
    const l = h("div", { class: "en-orden" }, d.ejercicios.map((e, i) => h("div", { class: "fila-orden" }, h("span", null, nombre(e)),
      h("button", { class: "asa", "aria-label": "Mover " + nombre(e) + ": arrastra o usa las flechas", onKeydown: (ev) => {
        const s = ev.key === "ArrowUp" ? -1 : ev.key === "ArrowDown" ? 1 : 0;
        if (!s) return;
        ev.preventDefault(); mover(i, i + s);
        const asas = p.el.querySelectorAll(".asa"); asas[Math.max(0, Math.min(asas.length - 1, i + s))].focus();
      } }, icono("arrastrar", { tam: 22 })))));
    reordenable(l, mover);
    c.append(l);
  } });
}

async function anadirEjercicio() {
  const M = E.M;
  M.num.cerrar();
  const x = await elegirEjercicio(E.app, { excluir: M.d.ejercicios.map((e) => e.ejercicioId) });
  if (!x || E.M !== M) return;
  const e = Object.assign({ ejercicioId: x.ejercicioId, nombre: x.nombre, series: [] }, tipoDeCatalogo(x.ejercicioId)), { ant, vuelta } = refDe(e);
  e.objetivo = ant ? Math.min(6, ant.series.length) : 3;
  if (vuelta) e.vuelta = true;
  e.series = Array.from({ length: vuelta ? mitadDeSeries(e.objetivo) : e.objetivo }, vacia);
  prefijar(e);
  M.d.ejercicios.push(e);
  // Con otro ejercicio a medias, el nuevo espera en la lista; si no, pasa a la vista
  const act = ejActual();
  if (act === e || !act || pendiente(act) < 0 || !contarHechas({ ejercicios: [act] })) irA(M.d.ejercicios.length - 1);
  else { guardarYa(); pintarTodo({ estructura: true }); }
}

function verHistoria(e) {
  const ses = E.app.store.estado.sesiones.filter((s) => s.ejercicios.some((x) => x.ejercicioId === e.ejercicioId))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? 1 : -1)).slice(0, 12), modo = refDe(e).modo;
  E.app.abrirHoja({
    titulo: nombre(e), alturas: ["media", "grande"], cancelar: "Cerrar",
    render(c) {
      if (!ses.length) { poner(c, h("p", { class: "seccion-pie", style: { textAlign: "center", padding: "24px" } }, "Aún no hay sesiones con este ejercicio.")); return; }
      poner(c, seccion({}, lista(ses.map((s) => celda({ titulo: capital(fechaCorta(s.fecha, E.app.store.hoy())),
        sub: s.ejercicios.filter((y) => y.ejercicioId === e.ejercicioId).flatMap((y) => y.series.map((st) => serieTxt(st, e, modo))).join(" · ") })))));
    },
  });
}
