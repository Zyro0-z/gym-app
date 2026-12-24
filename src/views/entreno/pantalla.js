// Entrenamiento a pantalla completa: abrir, minimizar, cabecera, tramos de progreso, Wake Lock y guardado del borrador.
import { h, poner, animar, reducirMovimiento } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { atraparFoco } from "../../ui/capas.js";
import { reanudarSonido } from "../../ui/sonido.js";
import { reloj, kgTotal } from "../../ui/textos.js";
import { colorRuta } from "../../ui/tema.js";
import { volumenBorrador } from "../../core/sesiones.js";
import { seriesDeHoy } from "../../core/objetivo.js";
import { E, copiar, aTexto, vacia, leerMin, marcarMin, nombreDe, tipoDeCatalogo, fechaLocal, contarHechas } from "./estado.js";
import { pintarCuerpo, refrescarCuerpo } from "./ejercicios.js";
import { prefijar, pendiente, siguienteEjercicio, irA } from "./serie.js";
import { crearPanel, pintarPanel } from "./panel.js";
import { pausaTxt, alDia } from "./descanso.js";
import { terminar, cancelarEdicion, guardarEdicion } from "./revision.js";
import { abrirHoras, horasTxt } from "./horas.js";

const CURVA = "cubic-bezier(.32,.72,0,1)";

export function iniciarEntreno(a) {
  E.app = a;
  E.barraMin = h("button", { class: "barra-entreno", hidden: true, "aria-label": "Volver al entrenamiento", onClick: () => abrirEntreno() },
    h("span", { class: "textos" }, h("span", { class: "t1" }), h("span", { class: "t2 num" })), h("span", { class: "flecha" }, icono("chevron-arriba")));
  document.body.appendChild(E.barraMin);
  E.app.store.suscribir((t) => { if (t === "borrador" || t === "todo") pintarBarraMin(); });
  // Al volver (pantalla desbloqueada, app en primer plano o restaurada de la caché del navegador)
  // se recalcula todo con la hora real y se vuelve a pedir que la pantalla no se apague
  const volver = () => { if (E.M && E.M.modo === "entreno") pedirWake(); reanudarSonido(); alDia(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") guardarEntrenoYa(); else volver(); });
  window.addEventListener("pageshow", volver);
  // iOS cierra la app sin aviso: pagehide y freeze llegan donde visibilitychange a veces no. guardarYa escribe
  // el espejo de localStorage de forma SÍNCRONA antes de lanzar la escritura a IndexedDB, que puede no terminar.
  window.addEventListener("pagehide", () => guardarEntrenoYa());
  document.addEventListener("freeze", () => guardarEntrenoYa());
  pintarBarraMin();
  // Al volver a abrir la app se respeta cómo se dejó: a pantalla completa o minimizado
  if (E.app.store.estado.borrador && !leerMin()) abrirEntreno({ alArrancar: true });
}

export const hayEntreno = () => !!(E.app && E.app.store.estado.borrador);
export const modalAbierto = () => !!E.M;
export const minimizarSiAbierto = () => { if (!E.M) return; guardarEntrenoYa(); cerrarModal(); };
/** Guarda ya el entrenamiento en curso, con el número a medio escribir incluido: la app puede no volver. */
export const guardarEntrenoYa = () => { if (E.M) E.M.num.anotar(); return Promise.resolve(guardarYa()); };

export function pintarBarraMin() {
  if (!E.barraMin) return;
  const ver = !!E.app.store.estado.borrador && !(E.M && E.M.modo === "entreno");
  E.barraMin.hidden = !ver;
  document.body.classList.toggle("con-barra-entreno", ver);
  clearInterval(E.tickMin);
  if (!ver) return;
  const pintar = () => {
    alDia();
    const d = E.app.store.estado.borrador; if (!d) return;
    E.barraMin.querySelector(".t1").textContent = d.rutina || "Entrenamiento";
    E.barraMin.querySelector(".t2").textContent = reloj((Date.now() - d.inicio) / 1000) + (d.descanso ? " · Descanso " + pausaTxt(d) : "");
  };
  pintar();
  E.tickMin = setInterval(pintar, 1000);
}

/** `vuelta`: el músculo vuelve de un parón, así que va con menos series y peso, y sin el RPE de la rutina. */
function borradorDeRutina(nombre) {
  const est = E.app.store.estado, fecha = E.app.store.hoy(), r = nombre ? est.rutinas.find((x) => x.nombre === nombre) : null;
  return {
    rutina: r ? r.nombre : null, fecha, inicio: Date.now(), descanso: null,
    ejercicios: r ? seriesDeHoy(r, est, fecha).map((e) => Object.assign({ ejercicioId: e.ejercicioId, nombre: nombreDe(e.ejercicioId), objetivo: e.objetivo,
      series: Array.from({ length: e.series }, vacia) }, tipoDeCatalogo(e.ejercicioId), e.vuelta ? { vuelta: true } : e.rpe ? { rpeObjetivo: e.rpe } : {})) : [],
  };
}

/** Empieza un entrenamiento (con la rutina `nombre` o libre). Si ya hay uno, pregunta. */
export async function empezarEntreno(nombre) {
  if (E.app.store.estado.borrador) {
    const r = await E.app.hojaAcciones({ mensaje: "Ya hay un entrenamiento en curso.", opciones: [
      { texto: "Continuar el actual", valor: "seguir" }, { texto: "Descartarlo y empezar otro", valor: "nuevo", peligro: true }] });
    if (r === "seguir") return abrirEntreno();
    if (r !== "nuevo") return;
  }
  await E.app.store.guardarBorrador(borradorDeRutina(nombre));
  abrirEntreno();
}

/** `alArrancar`: iOS cerró la app con el entreno delante, así que vuelve igual: mismo ejercicio, serie elegida y desplazamiento. */
export function abrirEntreno({ alArrancar = false } = {}) {
  const b = E.app.store.estado.borrador;
  if (!b) return;
  if (E.M) { if (E.M.modo === "entreno") return; cerrarModal(true); }
  marcarMin(false);
  const d = copiar(b), v = d.vista || {}, e = d.ejercicios[v.i], igual = alArrancar && !!e;
  if (!d.inicio) d.inicio = Date.now();
  E.M = { modo: "entreno", d, i: e ? v.i : 0, sel: igual && e.series[v.sel] ? v.sel : null, refs: new Map() };
  d.ejercicios.forEach(prefijar);
  if (!igual && d.ejercicios.length && pendiente(d.ejercicios[E.M.i]) < 0) { const k = siguienteEjercicio(E.M.i); if (k >= 0) E.M.i = k; }
  mostrarModal(alArrancar);
  if (igual) { E.M.cuerpo.scrollTop = v.y; refrescarCuerpo(); }
  guardarYa();
  pintarBarraMin();
}

/** Edita una sesión guardada con la misma pantalla (en memoria; se guarda al pulsar Guardar). */
export function editarSesion(s) {
  if (E.M) cerrarModal(true);
  E.M = {
    modo: "edicion", id: s.id, original: s, i: 0, sel: null, refs: new Map(),
    d: { rutina: s.rutina, fecha: s.fecha, inicioTxt: s.inicio || "", finTxt: s.fin || "", descanso: null, nota: s.nota || "",
      ejercicios: s.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, nombre: e.nombre || nombreDe(e.ejercicioId), tipo: e.tipo, nota: e.nota, grupoId: e.grupoId, vuelta: e.vuelta,
        series: e.series.map((x) => Object.assign({}, x, { peso: aTexto(x.peso), reps: aTexto(x.reps), hecha: x.hecha !== false })) })) },
  };
  E.M.inicial = JSON.stringify(E.M.d);
  mostrarModal(false);
}

function mostrarModal(sinAnimar) {
  const M = E.M, viva = M.modo === "entreno";
  const capa = h("div", { class: "modal-completo entreno", role: "dialog", "aria-modal": "true", "aria-label": viva ? "Entrenamiento" : "Editar sesión", style: { "--ruta": colorRuta(E.app.store.estado.rutinas, M.d.rutina) } });
  M.capa = capa;
  M.cab = h("header", { class: ["en-cab", !viva && "edicion"] });
  M.tramos = h("div", { class: "en-tramos", role: "group" });
  M.cuerpo = h("div", { class: "en-cuerpo" });
  M.anuncio = h("div", { class: "solo-lectores", "aria-live": "polite", dataset: { anuncioDescanso: "1" } });
  capa.append(M.cab, M.tramos, M.cuerpo, crearPanel(), M.anuncio);
  document.body.appendChild(capa);
  document.body.classList.add("sin-tabbar", "con-modal");
  montarCab(); pintarTodo({ estructura: true });
  if (viva) { M.tick = setInterval(tick, 1000); pedirWake(); }
  // Teclado: el foco no sale de la pantalla; Escape cierra el teclado propio, minimiza (entreno) o cancela (edición)
  M.soltarFoco = atraparFoco(capa, () => { if (E.M.num.abierto) E.M.num.cerrar(); else M.cab.querySelector(".salir").click(); });
  if (!sinAnimar && !reducirMovimiento()) animar(capa, [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], { duration: 380, easing: CURVA, fill: "none" });
}

export function cerrarModal(inmediato) {
  if (!E.M) return;
  const m = E.M; E.M = null;
  if (m.modo === "entreno") marcarMin(!!E.app.store.estado.borrador);
  clearInterval(m.tick);
  if (m.soltarFoco) m.soltarFoco();
  if (document.activeElement && m.capa.contains(document.activeElement)) document.activeElement.blur();
  soltarWake();
  document.body.classList.remove("sin-tabbar", "con-modal");
  document.body.style.removeProperty("--alto-panel");
  if (E.app.nav) E.app.nav.refrescar();
  pintarBarraMin();
  const fin = () => m.capa.remove();
  if (inmediato || reducirMovimiento()) fin();
  else animar(m.capa, [{ transform: "translateY(0)" }, { transform: "translateY(100%)" }], { duration: 320, easing: CURVA }).then(fin);
}

async function pedirWake() {
  try { if (E.app.store.estado.ajustes.entreno.pantallaEncendida && navigator.wakeLock && !E.wake) { const lock = await navigator.wakeLock.request("screen"); if (!E.M || E.M.modo !== "entreno") { lock.release().catch(() => {}); return; } E.wake = lock; lock.addEventListener("release", () => { if (E.wake === lock) E.wake = null; }); } } catch (e) { E.wake = null; }
}
function soltarWake() { try { if (E.wake) E.wake.release(); } catch (e) {} E.wake = null; }

export function guardarPronto() { if (!E.M || E.M.modo !== "entreno") return; clearTimeout(E.guardarT); E.guardarT = setTimeout(guardarYa, 400); }
export function guardarYa() {
  clearTimeout(E.guardarT);
  // Sin borrador en el almacén es que se descartó o se terminó: guardar aquí lo resucitaría (p. ej. un pagehide entre guardar la sesión y cerrar)
  const M = E.M;
  if (!M || M.modo !== "entreno" || !E.app.store.estado.borrador) return;
  M.d.vista = { i: M.i, sel: M.sel, y: M.cuerpo.scrollTop };
  return E.app.store.guardarBorrador(M.d);
}

/** Pone al día la pantalla. `estructura`: han cambiado el ejercicio o el número de series, y el cuerpo se rehace. */
export function pintarTodo({ animado = false, estructura = animado } = {}) {
  if (!E.M) return;
  pintarCab(); pintarTramos();
  if (estructura) pintarCuerpo({ animado });
  pintarPanel();
  refrescarCuerpo();
}

function montarCab() {
  const M = E.M, d = M.d;
  if (M.modo === "entreno") {
    poner(M.cab,
      h("button", { class: "btn-barra salir", "aria-label": "Minimizar", onClick: () => { M.num.guardar(); guardarYa(); cerrarModal(); } }, icono("chevron-abajo", { tam: 26 })),
      h("div", { class: "centro" }, h("div", { class: "titulo" }, d.rutina || "Entrenamiento"), h("div", { class: "sub num" })),
      h("button", { class: "btn-barra fuerte terminar", onClick: () => { M.num.cerrar(); terminar(); } }, "Terminar"));
  } else {
    poner(M.cab,
      h("button", { class: "btn-barra salir", onClick: () => { M.num.cerrar(); cancelarEdicion(); } }, "Cancelar"),
      h("button", { class: "centro", "aria-label": "Cambiar día, inicio y fin", onClick: () => abrirHoras({ fecha: d.fecha, inicio: d.inicioTxt, fin: d.finTxt, duracion: M.original.duracion },
        (v) => { d.fecha = v.fecha; d.inicioTxt = v.inicio; d.finTxt = v.fin; M.refs.clear(); pintarTodo({ estructura: true }); }) },
        h("span", { class: "titulo" }, d.rutina || "Entrenamiento"), h("span", { class: "sub num" })),
      h("button", { class: "btn-barra fuerte terminar", onClick: () => { M.num.cerrar(); guardarEdicion(); } }, "Guardar"));
  }
}

function pintarCab() {
  const M = E.M, d = M.d, sub = M.cab.querySelector(".sub"), est = E.app.store.estado;
  if (M.modo === "entreno") {
    M.vol = contarHechas(d) ? volumenBorrador(d, est.catalogo, est.pesajes, fechaLocal(d.inicio)) : 0;
    sub.textContent = relojCab();
  } else poner(sub, horasTxt({ fecha: d.fecha, inicio: d.inicioTxt, fin: d.finTxt }, E.app.store.hoy()), icono("lapiz", { tam: 13, grosor: 2 }));
}
const relojCab = () => reloj((Date.now() - E.M.d.inicio) / 1000) + (E.M.vol > 0 ? " · " + kgTotal(E.M.vol) : "");

/** Un tramo por serie, agrupados por ejercicio: lo hecho en el color de la rutina. Tocar un grupo lleva a ese ejercicio. */
function pintarTramos() {
  const M = E.M, ejs = M.d.ejercicios, el = M.tramos;
  while (el.children.length > ejs.length) el.lastChild.remove();
  while (el.children.length < ejs.length) { const i = el.children.length; el.append(h("button", { onClick: () => { M.num.cerrar(); if (i !== M.i) irA(i); } })); }
  let hechas = 0, total = 0;
  ejs.forEach((e, i) => {
    const b = el.children[i], n = e.series.filter((s) => s.hecha).length, act = i === M.i;
    hechas += n; total += e.series.length;
    b.className = act ? "actual" : "";
    b.setAttribute("aria-label", (e.nombre || nombreDe(e.ejercicioId)) + ", " + n + " de " + e.series.length + " series");
    if (act) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current");
    while (b.children.length > e.series.length) b.lastChild.remove();
    while (b.children.length < e.series.length) b.append(h("span"));
    e.series.forEach((s, j) => { b.children[j].className = s.hecha ? "hecha" : ""; });
  });
  el.hidden = !ejs.length;
  el.setAttribute("aria-label", hechas + " de " + total + " series hechas");
}

function tick() {
  if (!E.M) return;
  E.M.cab.querySelector(".sub").textContent = relojCab();
  alDia();
}
