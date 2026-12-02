// Resumen al terminar: un titular, los récords como protagonistas, fatiga solo si es alta y una línea
// por ejercicio. El detalle (series y comparación con la sesión anterior) queda plegado. Estilos en ui/resumen.css.
import { h, poner, reducirMovimiento } from "../../ui/dom.js";
import { record } from "../../ui/haptica.js";
import { icono } from "../../ui/iconos.js";
import { seccion, lista, celda, chip } from "../../ui/controles.js";
import { sparkline } from "../../ui/graficas.js";
import { kgTotal, minutos } from "../../ui/textos.js";
import { fmt, plural } from "../../core/formato.js";
import { epley, cargaTotal, pesoCorporalEn } from "../../core/sesiones.js";
import { E } from "./estado.js";
import { datosTarjeta } from "../../core/tarjeta.js";
import { compartirTarjeta } from "../../ui/tarjeta.js";
import { derivaEjercicio } from "../../core/deriva.js";
import { titularResumen, datosRecord, fatigaAlta } from "../../core/resumen.js";

const cuenta = (s) => s.hecha !== false && s.tipo !== "calentamiento";
/** Mejor e1RM de unas series; `carga` convierte el peso apuntado en carga del sistema (lastre, asistido). */
export function mejorRM(series, carga = (p) => p) { let m = 0; for (const s of series) { const w = carga(s.peso); if (cuenta(s) && w > 0 && s.reps > 0) m = Math.max(m, epley(w, s.reps)); } return m; }

/** Sube de 0 al valor final en ~600 ms (ease-out); con movimiento reducido pone el valor directamente. */
function contar(el, hasta, formato) {
  if (reducirMovimiento() || !(hasta > 0)) { el.textContent = formato(hasta); return; }
  const t0 = performance.now(), dur = 600;
  const paso = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = formato(hasta * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(paso);
  };
  el.textContent = formato(0); requestAnimationFrame(paso);
}

export async function mostrarResumen(ses) {
  const { store } = E.app;
  let prs = [], deriva = [];
  const histDe = new Map();   // ejercicioId → historial de mejor e1RM por sesión (para la sparkline)
  try {
    // Los récords salen del análisis CON esta sesión: se espera al Worker (como mucho 2 s)
    const A = await Promise.race([store.analisisFresco(), new Promise((ok) => setTimeout(() => ok(store.analisis()), 2000))]);
    for (const e of ses.ejercicios) {
      const ej = A.ejercicios.find((x) => x.k === e.ejercicioId || x.nombre === e.nombre);
      if (!ej || !ej.hist.length || ej.hist[ej.hist.length - 1].dia !== ses.fecha) continue;
      histDe.set(e.ejercicioId, ej.hist);
      const d = derivaEjercicio(ej.hist);
      if (d) deriva.push({ nombre: e.nombre, d });
    }
    prs = A.nuevosPR.filter((p) => (p.rm && p.e.rmMax && p.e.rmMax.ses && p.e.rmMax.ses.id === ses.id) || (p.peso && p.e.pesoMax && p.e.pesoMax.ses && p.e.pesoMax.ses.id === ses.id));
  } catch (e) { prs = []; }
  const records = prs.map((p) => datosRecord(p, ses.fecha)).filter(Boolean);
  const fatiga = fatigaAlta(deriva);
  const anteriorDe = (id) => {
    let mejor = null;
    for (const s of store.estado.sesiones) {
      if (s.id === ses.id || s.fecha > ses.fecha || (s.fecha === ses.fecha && s.id > ses.id)) continue;
      const e = s.ejercicios.find((x) => x.ejercicioId === id);
      if (e && (!mejor || s.fecha > mejor.s.fecha || (s.fecha === mejor.s.fecha && s.id > mejor.s.id))) mejor = { s, e };
    }
    return mejor;
  };
  const cargaDe = (id, dia) => { const c = store.estado.catalogo.find((x) => x.id === id), modo = (c && c.modoCarga) || "total", bw = modo === "total" ? null : pesoCorporalEn(store.estado.pesajes, dia); return (p) => cargaTotal(modo, p, bw); };
  const modoDe = (id) => { const c = store.estado.catalogo.find((x) => x.id === id); return (c && c.modoCarga) || "total"; };
  const pesoTxt = (peso, modo) => (peso > 0 ? (modo === "lastre" ? "+" : modo === "asistido" ? "−" : "") + fmt(peso, Number.isInteger(peso) ? 0 : 1) : modo === "total" ? "" : "PC");
  const serieTxt = (st, modo) => { const p = pesoTxt(st.peso, modo); return p ? p + " × " + st.reps : st.reps + " reps"; };

  let series = 0, vol = 0;
  const filas = ses.ejercicios.map((e) => {
    const carga = cargaDe(e.ejercicioId, ses.fecha), modo = modoDe(e.ejercicioId), hechas = e.series.filter(cuenta);
    for (const s of hechas) { series++; const w = carga(s.peso); if (w > 0) vol += w * (s.reps || 0); }
    const mejor = hechas.reduce((m, s) => (!m || epley(carga(s.peso), s.reps) > epley(carga(m.peso), m.reps) ? s : m), null);
    const ant = anteriorDe(e.ejercicioId);
    const a = ant ? mejorRM(ant.e.series, cargaDe(e.ejercicioId, ant.s.fecha)) : 0, b = mejorRM(e.series, carga);
    const dir = !ant || !a || !b ? null : b > a * 1.005 ? "sube" : b < a * 0.995 ? "baja" : "igual";
    const hist = histDe.get(e.ejercicioId) || [];
    return { e, modo, hechas, mejor, dir, pr: records.some((r) => r.nombre === e.nombre), tendencia: hist.slice(-8).map((x) => x.mejorRM).filter((v) => v > 0) };
  });
  const titular = titularResumen({ prs: records.length, mejoran: filas.filter((f) => f.dir === "sube").length });
  const nVol = h("span", { class: "resumen-vol" }), nSeries = h("span");
  if (records.length) record();

  const tarjetaRecord = (r, i) => {
    const valor = h("span", { class: "record-valor num" });
    contar(valor, r.valor, (v) => fmt(v, 1) + " kg");
    return h("div", { class: "record", style: { "--i": Math.min(i, 6) } },
      h("div", { class: "record-nombre" }, r.nombre),
      h("div", { class: "record-cifras" }, valor, h("span", { class: "record-tipo" }, r.tipo === "e1RM" ? "e1RM" : "peso")),
      h("div", { class: "record-mejora num" }, r.mejora != null ? "+" + fmt(r.mejora, 1) + " kg" : "Primera marca"));
  };

  E.app.abrirHoja({
    titulo: "", cancelar: null, alturas: ["grande"],
    accion: { texto: "Hecho", alPulsar: () => {} },
    render(c) {
      contar(nVol, vol, kgTotal);
      contar(nSeries, series, (v) => plural(Math.round(v), "serie", "series"));
      c.classList.add("resumen-hoja");
      poner(c, h("div", { class: "resumen" },
        h("header", { class: "resumen-cab" },
          h("div", { class: "resumen-cab-fila" },
            h("span", { class: "resumen-check" }, icono("check", { tam: 24, grosor: 2.6 })),
            h("div", { class: "resumen-cab-textos" },
              h("div", { class: "resumen-rutina" }, ses.rutina || "Entrenamiento"),
              h("h2", { class: "resumen-titular" }, titular))),
          h("div", { class: "resumen-totales num" }, ...[vol ? nVol : null, nSeries, ses.duracion ? minutos(ses.duracion) : null].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x])))),
        records.length ? h("div", { class: "resumen-records" }, records.map(tarjetaRecord)) : null,
        fatiga.length ? seccion({ cab: "Fatiga alta", clase: "resumen-fatiga" },
          lista(fatiga.map(({ nombre, d }) => celda({ titulo: nombre, valor: chip("−" + fmt(d.caida, 1) + " %", "warn") })))) : null,
        seccion({ cab: "Ejercicios", clase: "resumen-ejercicios" }, lista(filas.filter((f) => f.hechas.length).map((f) => celda({
          titulo: f.pr ? h("span", { class: "ej-pr" }, f.e.nombre, icono("trofeo", { tam: 14 })) : f.e.nombre,
          sub: f.mejor ? serieTxt(f.mejor, f.modo) : null,
          valor: f.tendencia.length >= 2 ? sparkline(f.tendencia, { ancho: 56, alto: 20 }) : null })))),
        h("details", { class: "resumen-detalle" },
          h("summary", null, "Ver detalle"),
          lista(filas.filter((f) => f.hechas.length).map((f) => celda({
            titulo: f.e.nombre, sub: f.hechas.map((st) => serieTxt(st, f.modo)).join(" · "),
            valor: f.dir ? chip(f.dir === "sube" ? "Mejor" : f.dir === "baja" ? "Peor" : "Igual", f.dir === "sube" ? "ok" : f.dir === "baja" ? "bad" : null, { icono: f.dir }) : null })))),
        h("button", { class: "resumen-compartir", onClick: () => compartirTarjeta(E.app, datosTarjeta(ses, records)) }, icono("compartir", { tam: 20 }), "Compartir")));
    },
  });
}
