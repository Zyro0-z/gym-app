// Bloques de ejercicio: referencias (anterior, próxima vez), menú, añadir, historia y nota.
import { proximaVezPara } from "../../core/sugerencia.js";
import { alinearAnteriores } from "../../core/sesiones.js";
import { h, poner, reducirMovimiento } from "../../ui/dom.js";
import { icono } from "../../ui/iconos.js";
import { seccion, lista, celda, stepper } from "../../ui/controles.js";
import { seleccion } from "../../ui/haptica.js";
import { fechaCorta, capital } from "../../ui/textos.js";
import { fmt } from "../../core/formato.js";
import { esRpe, rpeTxt, CHIPS_RPE } from "../../core/rpe.js";
import { e1rmReciente, cargaParaRpe } from "../../core/prescripcion.js";
import { elegirEjercicio } from "../selector.js";
import { vacia, nombreDe, aTexto, tipoDeCatalogo } from "./estado.js";
import { guardarPronto, guardarYa } from "./pantalla.js";
import { filaSerie, resaltarActual, resumenDe } from "./serie.js";
import { descartar, notaSesion } from "./revision.js";
import { chipAutorregulacion } from "./ayudas.js";
import { E } from "./estado.js";
import { sugerenciaDe, enDescarga, aplicarSugerencia, repetirUltima, posicionSuperserie, unirConSiguiente, separarDeSuperserie, limpiarGrupos, calculadoraDiscos, anadirCalentamiento, anadirBackoffs } from "./herramientas.js";

export function sesionAnterior(ejercicioId) {
  const fechaTope = E.M.modo === "edicion" ? E.M.d.fecha : "9999";
  let mejor = null;
  for (const s of E.app.store.estado.sesiones) {
    if (E.M.modo === "edicion" && s.id === E.M.id) continue;
    if (s.fecha > fechaTope || (E.M.modo === "edicion" && s.fecha === fechaTope && s.id > E.M.id)) continue;
    const e = s.ejercicios.find((x) => x.ejercicioId === ejercicioId);
    if (!e || !e.series.length) continue;
    if (!mejor || s.fecha > mejor.s.fecha || (s.fecha === mejor.s.fecha && s.id > mejor.s.id)) mejor = { s, e };
  }
  return mejor;
}

export const infoEjercicio = (id) => infoPartes(id).join(" · ");

export function infoPartes(id) {
  const c = E.app.store.estado.catalogo.find((x) => x.id === id);
  const partes = [];
  if (c && c.rangoReps) partes.push(c.rangoReps.min + "–" + c.rangoReps.max + " reps" + (c.unilateral ? " por lado" : ""));
  else if (c && c.unilateral) partes.push("reps por lado");
  if (E.M.modo === "entreno") {
    try {
      const A = E.app.store.analisis(), p = A.progresionDe(id);
      if (p && !enDescarga(A, id)) { const o = E.M.d.ejercicios.find((x) => x.ejercicioId === id); const t = proximaVezPara(A, id, o && esRpe(o.rpeObjetivo) ? o.rpeObjetivo : null); if (t) partes.push("Próxima vez: " + t); }
      const ej = A.ejercicios.find((x) => x.k === id), r = ej && e1rmReciente(ej);
      if (r) {
        const obj = E.M.d.ejercicios.find((x) => x.ejercicioId === id);
        const reps = p && p.work[0] ? p.work[0].reps : c && c.rangoReps ? c.rangoReps.min : 0;
        if (obj && esRpe(obj.rpeObjetivo) && reps > 0) {
          const paso = (c && c.incremento > 0 ? c.incremento : 0) || E.app.store.estado.ajustes.entreno.pasoPeso || 2.5;
          const w = cargaParaRpe(r.e1rm, reps, obj.rpeObjetivo, paso);
          if (w > 0) partes.push(reps + " reps @" + rpeTxt(obj.rpeObjetivo) + " ≈ " + aTexto(w) + " kg");
        }
      }
    } catch (e) { /* sin análisis */ }
  }
  return partes;
}

export function pintarCuerpo() {
  const d = E.M.d, cont = E.M.cuerpo;
  const scroll = cont.scrollTop;
  const bloques = [];
  if (E.M.modo === "edicion") bloques.push(detallesEdicion());
  d.ejercicios.forEach((e, i) => bloques.push(bloqueEjercicio(e, i)));
  bloques.push(h("div", { class: "seccion pila", style: { gap: "10px" } },
    h("button", { class: "btn gris", onClick: anadirEjercicio }, icono("mas"), h("span", null, "Añadir ejercicio")),
    E.M.modo === "entreno" ? h("button", { class: "btn texto", style: { color: "var(--bad-ink)" }, onClick: descartar }, "Descartar entrenamiento") : null));
  poner(cont, bloques);
  cont.scrollTop = scroll;
  resaltarActual();
}

/** Repinta solo el bloque de un ejercicio (el resto de la pantalla y el scroll no se tocan). */
export function pintarEjercicio(e) {
  const i = E.M.d.ejercicios.indexOf(e), viejo = i < 0 ? null : E.M.cuerpo.querySelector('.ej[data-ej="' + i + '"]');
  if (!viejo) { pintarCuerpo(); return; }
  viejo.replaceWith(bloqueEjercicio(e, i));
  resaltarActual();
}

export function detallesEdicion() {
  const d = E.M.d;
  const campo = (tipo, valor, alCambiar, etiqueta) => h("input", { type: tipo, class: "campo-fila", value: valor, "aria-label": etiqueta, onChange: (e) => alCambiar(e.target.value) });
  return seccion({ cab: "Detalles" }, lista([
    celda({ titulo: "Fecha", control: campo("date", d.fecha, (v) => { if (v) d.fecha = v; }, "Fecha") }),
    celda({ titulo: "Inicio", control: campo("time", d.inicioTxt, (v) => { d.inicioTxt = v; }, "Hora de inicio") }),
    celda({ titulo: "Fin", control: campo("time", d.finTxt, (v) => { d.finTxt = v; }, "Hora de fin") }),
  ]), h("div", { class: "celda-area", style: { marginTop: "12px" } }, notaSesion(d)));
}

export function bloqueEjercicio(e, i) {
  const ant = sesionAnterior(e.ejercicioId);
  const cat = E.app.store.estado.catalogo.find((x) => x.id === e.ejercicioId);
  const paso = (cat && cat.incremento > 0 ? cat.incremento : 0) || E.app.store.estado.ajustes.entreno.pasoPeso || 2.5;
  const info = infoPartes(e.ejercicioId);
  const notaFija = cat && cat.notaFija;
  const ultimaNota = E.M.modo === "entreno" && ant && ant.e.nota ? ant.e.nota : "";
  const resumen = resumenDe(e);
  const previas = alinearAnteriores(e.series, ant ? ant.e.series : []);
  const filas = e.series.map((s, j) => filaSerie(e, i, s, j, previas[j], paso, previas));
  const aut = chipAutorregulacion(e, paso, (a) => { aplicarSugerencia(e, a); seleccion(); guardarPronto(); pintarEjercicio(e); });
  const empezado = e.series.some((s) => s.hecha && s.tipo !== "calentamiento");   // con una serie de trabajo hecha, la sugerencia previa ya no aplica
  const sug = aut || empezado ? null : sugerenciaDe(e.ejercicioId, e.rpeObjetivo);
  const pos = posicionSuperserie(E.M.d.ejercicios, i);
  return h("section", { class: ["ej", pos && "superserie", pos && "ss-" + pos], dataset: { ej: String(i) } },
    pos === "inicio" ? h("div", { class: "ss-etiqueta" }, "Superserie") : null,
    h("div", { class: "ej-cab" },
      h("button", { class: "ej-nombre", onClick: () => menuEjercicio(i) }, e.nombre || nombreDe(e.ejercicioId)),
      h("button", { class: "btn-icono", "aria-label": "Opciones de " + (e.nombre || ""), onClick: () => menuEjercicio(i) }, icono("opciones"))),
    info.length ? h("div", { class: "ej-info" }, info.map((t, k) => (k === 0 && /reps/.test(t) ? h("span", { class: "ej-tag" }, t) : h("span", { class: "ej-dato" }, t)))) : null,
    aut,
    sug ? h("button", { class: "chip-sugerencia", "aria-label": "Sugerencia: " + aTexto(sug.peso) + " kilos por " + sug.reps + " repeticiones. " + sug.motivo + ". Toca para ponerla en las series vacías.",
      onClick: () => { const n = aplicarSugerencia(e, sug); seleccion(); guardarPronto(); pintarEjercicio(e); if (!n) E.app.toast("Las series ya tienen peso"); } },
      h("span", { class: "t" }, "Sugerido"), h("span", { class: "num" }, aTexto(sug.peso) + " kg × " + sug.reps), h("span", { class: "m" }, sug.motivo)) : null,
    h("button", { class: "ej-resumen", "aria-label": "Ejercicio terminado, " + resumen + ". Toca para desplegar", onClick: () => { E.M.abiertos.add(e); resaltarActual(); } },
      icono("check", { tam: 16, grosor: 2.6 }), h("span", null, resumen), icono("chevron-abajo", { tam: 16 })),
    notaFija ? h("div", { class: "ej-nota fija" }, h("b", null, "Fija · "), notaFija) : null,
    ultimaNota ? h("div", { class: "ej-nota" }, h("b", null, "Última vez · "), ultimaNota) : null,
    e.nota ? h("div", { class: "ej-nota" }, e.nota) : null,
    h("div", { class: "series" },
      h("div", { class: ["fila-cab", e.tipo === "reps" && "solo-reps"], "aria-hidden": "true" }, h("span", null, "Serie"), h("span", null, "Anterior"), e.tipo === "reps" ? null : h("span", null, "kg"), h("span", null, "Reps"), h("span", null, "RPE"), h("span", { class: "c-check" }, icono("check", { tam: 16, grosor: 2.4 }))),
      filas),
    h("div", { class: "fila-botones-serie" },
      h("button", { class: "btn-anadir-serie", onClick: () => { const ult = e.series[e.series.length - 1]; e.series.push(Object.assign(vacia(), ult ? { peso: ult.peso, tipo: ult.tipo === "calentamiento" ? "normal" : ult.tipo } : {})); seleccion(); guardarPronto(); pintarEjercicio(e); } },
        icono("mas", { tam: 18 }), h("span", null, "Añadir serie")),
      h("button", { class: "btn-anadir-serie", onClick: () => {
        if (!repetirUltima(e)) { E.app.toast("Marca antes una serie como hecha"); return; }
        seleccion(); guardarPronto(); pintarEjercicio(e);
      } }, icono("repetir", { tam: 18 }), h("span", null, "Repetir última"))));
}

/** Sustituye el ejercicio por otro (equivalentes del mismo músculo arriba). Devuelve true si cambió. */
async function cambiarEjercicio(i) {
  const e = E.M.d.ejercicios[i];
  const x = await elegirEjercicio(E.app, { titulo: "Cambiar ejercicio", parecidosA: e.ejercicioId });
  if (!x || !E.M) return false;
  e.ejercicioId = x.ejercicioId; e.nombre = x.nombre; delete e.tipo; Object.assign(e, tipoDeCatalogo(x.ejercicioId));
  return true;
}

/** Cambia series, repeticiones y RPE objetivo del ejercicio: vale para esta sesión y se guarda en la rutina (las repeticiones, en el ejercicio). */
function editarObjetivo(e) {
  const store = E.app.store, cat = store.estado.catalogo.find((x) => x.id === e.ejercicioId);
  let series = Number(e.objetivo) || e.series.length, rpe = esRpe(e.rpeObjetivo) ? e.rpeObjetivo : null;
  const rango = { min: cat && cat.rangoReps ? cat.rangoReps.min : 8, max: cat && cat.rangoReps ? cat.rangoReps.max : 12 };
  let repsTocadas = false;
  const chips = CHIPS_RPE.map((v) => h("button", { class: ["chip-rpe", v === rpe && "activo"], role: "radio", "aria-checked": String(v === rpe), "aria-label": "RPE " + rpeTxt(v),
    onClick: () => { rpe = rpe === v ? null : v; seleccion(); for (const b of chips) { const act = rpe !== null && b.textContent === rpeTxt(rpe); b.classList.toggle("activo", act); b.setAttribute("aria-checked", String(act)); } } }, rpeTxt(v)));
  E.app.abrirHoja({ titulo: e.nombre, alturas: ["media"], accion: { texto: "Guardar", alPulsar: async () => {
    while (e.series.length < series) { const ult = e.series[e.series.length - 1]; e.series.push(Object.assign(vacia(), ult ? { peso: ult.peso, tipo: ult.tipo === "calentamiento" ? "normal" : ult.tipo } : {})); }
    while (e.series.length > series) { const u = e.series[e.series.length - 1]; if (u.hecha || u.peso || u.reps) break; e.series.pop(); }
    e.objetivo = series; if (rpe === null) delete e.rpeObjetivo; else e.rpeObjetivo = rpe;
    const rutinas = JSON.parse(JSON.stringify(store.estado.rutinas)), r = rutinas.find((x) => x.nombre === E.M.d.rutina), re = r && r.ejercicios.find((x) => x.ejercicioId === e.ejercicioId);
    if (re) { re.series = series; if (rpe === null) delete re.rpe; else re.rpe = rpe; await store.guardarRutinas(rutinas); }
    if (repsTocadas && cat) { const c = JSON.parse(JSON.stringify(store.estado.catalogo)); c.find((x) => x.id === e.ejercicioId).rangoReps = { min: Math.min(rango.min, rango.max), max: Math.max(rango.min, rango.max) }; await store.guardarCatalogo(c); }
    guardarYa(); if (E.M) pintarEjercicio(e);
  } }, render: (c) => poner(c,
    seccion({}, lista([
      celda({ titulo: "Series", control: stepper({ valor: series, min: 1, max: 12, etiqueta: "series", alCambiar: (v) => { series = v; } }) }),
      celda({ titulo: "Repeticiones mínimo", control: stepper({ valor: rango.min, min: 1, max: 50, etiqueta: "mínimo", alCambiar: (v) => { rango.min = v; repsTocadas = true; } }) }),
      celda({ titulo: "Repeticiones máximo", control: stepper({ valor: rango.max, min: 1, max: 50, etiqueta: "máximo", alCambiar: (v) => { rango.max = v; repsTocadas = true; } }) }),
    ])),
    seccion({ cab: "RPE objetivo" }, h("div", { class: "tira-rpe", role: "radiogroup", "aria-label": "RPE objetivo" }, chips))) });
}

export async function menuEjercicio(i) {
  const e = E.M.d.ejercicios[i];
  const op = [{ texto: "Cambiar ejercicio", valor: "cambiar" }, { texto: "Ver historia", valor: "historia" }, { texto: e.nota ? "Editar nota" : "Añadir nota", valor: "nota" }];
  if (E.app.store.estado.catalogo.some((x) => x.id === e.ejercicioId)) op.push({ texto: "Nota fija del ejercicio", valor: "notafija" });
  const ejs = E.M.d.ejercicios;
  if (i < ejs.length - 1 && !(e.grupoId && ejs[i + 1].grupoId === e.grupoId)) op.push({ texto: "Unir con el siguiente", valor: "unir" });
  if (posicionSuperserie(ejs, i)) op.push({ texto: "Separar de la superserie", valor: "separar" });
  if (!e.tipo || e.tipo === "peso") op.push({ texto: "Calculadora de discos", valor: "discos" });
  if (E.M.modo === "entreno" && E.M.d.rutina) op.push({ texto: "Editar objetivo", valor: "objetivo" });
  if (E.M.modo === "entreno" && (!e.tipo || e.tipo === "peso") && !e.series.some((s) => s.tipo === "calentamiento")) op.push({ texto: "Generar calentamiento", valor: "calentar" });
  if (E.M.modo === "entreno" && (!e.tipo || e.tipo === "peso") && e.series.some((s) => s.hecha && s.tipo !== "calentamiento")) op.push({ texto: "Añadir back-offs", valor: "backoffs" });
  if (i > 0) op.push({ texto: "Subir", valor: "subir" });
  if (i < E.M.d.ejercicios.length - 1) op.push({ texto: "Bajar", valor: "bajar" });
  op.push({ texto: "Quitar ejercicio", valor: "quitar", peligro: true });
  const r = await E.app.hojaAcciones({ mensaje: e.nombre, opciones: op });
  if (!E.M || !r) return;
  if (r === "cambiar") await cambiarEjercicio(i);
  else if (r === "historia") return verHistoria(e);
  else if (r === "nota") return editarNota(e);
  else if (r === "notafija") return editarNotaFija(e);
  else if (r === "discos") return calculadoraDiscos(e);
  else if (r === "objetivo") return editarObjetivo(e);
  else if (r === "backoffs") { const b = anadirBackoffs(e); if (!b) { E.app.toast("Marca antes una serie con peso y repeticiones", { icono: null }); return; } E.app.toast("Back-offs: " + aTexto(b[0].peso) + " kg × " + b[0].reps + " a RPE " + rpeTxt(b[0].rpe), { icono: null }); }
  else if (r === "calentar") { if (!anadirCalentamiento(e)) { E.app.toast("Pon antes el peso de la primera serie de trabajo", { icono: null }); return; } }
  else if (r === "unir") unirConSiguiente(E.M.d.ejercicios, i);
  else if (r === "separar") separarDeSuperserie(E.M.d.ejercicios, i);
  else if (r === "subir" || r === "bajar") { const k = r === "subir" ? i - 1 : i + 1; [E.M.d.ejercicios[i], E.M.d.ejercicios[k]] = [E.M.d.ejercicios[k], E.M.d.ejercicios[i]]; }
  else if (r === "quitar") {
    if (e.series.some((s) => s.hecha) && !(await E.app.confirmar("¿Quitar " + e.nombre + "?", "Tiene series hechas que se perderán.", "Quitar", true))) return;
    E.M.d.ejercicios.splice(i, 1);
  }
  limpiarGrupos(E.M.d.ejercicios);
  guardarYa(); pintarCuerpo();
}

export async function anadirEjercicio() {
  const x = await elegirEjercicio(E.app, { excluir: E.M.d.ejercicios.map((e) => e.ejercicioId) });
  if (!x || !E.M) return;
  const ant = sesionAnterior(x.ejercicioId);
  const n = ant ? Math.min(6, ant.e.series.length) : 3;
  E.M.d.ejercicios.push(Object.assign({ ejercicioId: x.ejercicioId, nombre: x.nombre, objetivo: n, series: Array.from({ length: n }, vacia) }, tipoDeCatalogo(x.ejercicioId)));
  guardarYa(); pintarCuerpo();
  requestAnimationFrame(() => { const u = E.M && E.M.cuerpo.querySelector(".ej:last-of-type"); if (u) u.scrollIntoView({ behavior: reducirMovimiento() ? "auto" : "smooth", block: "start" }); });
}

export function verHistoria(e) {
  const ses = E.app.store.estado.sesiones.filter((s) => s.ejercicios.some((x) => x.ejercicioId === e.ejercicioId))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : a.id < b.id ? 1 : -1)).slice(0, 8);
  E.app.abrirHoja({
    titulo: e.nombre, alturas: ["media", "grande"], cancelar: "Cerrar",
    render(c) {
      if (!ses.length) { poner(c, h("p", { class: "seccion-pie", style: { textAlign: "center", padding: "24px" } }, "Aún no hay sesiones con este ejercicio.")); return; }
      poner(c, seccion({}, lista(ses.map((s) => {
        const x = s.ejercicios.find((y) => y.ejercicioId === e.ejercicioId);
        return celda({ titulo: capital(fechaCorta(s.fecha, E.app.store.hoy())), sub: x.series.map((st) => (st.peso > 0 ? fmt(st.peso, Number.isInteger(st.peso) ? 0 : 1) + "×" : "") + st.reps).join(" · ") });
      }))));
    },
  });
}

export function editarNota(e) {
  const ta = h("textarea", { class: "area-nota", rows: 4, placeholder: "Nota del ejercicio", "aria-label": "Nota" });
  ta.value = e.nota || "";
  E.app.abrirHoja({
    titulo: "Nota", alturas: ["media"],
    accion: { texto: "Guardar", alPulsar: () => { e.nota = ta.value.trim() || undefined; guardarYa(); pintarCuerpo(); } },
    sucio: () => ta.value.trim() !== (e.nota || ""),
    render(c) { poner(c, h("div", { class: "seccion" }, ta)); setTimeout(() => ta.focus(), 350); },
  });
}

/** Recordatorio permanente del ejercicio (ajuste de máquina, cues): vive en el catálogo y sale en todas las sesiones. */
export function editarNotaFija(e) {
  const cat = E.app.store.estado.catalogo.find((x) => x.id === e.ejercicioId);
  if (!cat) return;
  const ta = h("textarea", { class: "area-nota", rows: 4, placeholder: "Ajuste de la máquina, cues, agarre…", "aria-label": "Nota fija" });
  ta.value = cat.notaFija || "";
  E.app.abrirHoja({
    titulo: "Nota fija", alturas: ["media"],
    accion: { texto: "Guardar", alPulsar: async () => {
      const v = ta.value.trim();
      await E.app.store.guardarCatalogo(E.app.store.estado.catalogo.map((x) => (x.id === cat.id ? Object.assign({}, x, v ? { notaFija: v } : { notaFija: undefined }) : x)));
      if (E.M) pintarCuerpo();
    } },
    sucio: () => ta.value.trim() !== (cat.notaFija || ""),
    render(c) { poner(c, h("div", { class: "seccion" }, ta)); setTimeout(() => ta.focus(), 350); },
  });
}
