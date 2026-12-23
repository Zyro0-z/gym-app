// Exportación a CSV para hojas de cálculo en español: UTF-8 con BOM (Excel reconoce las tildes),
// separador «;» y coma decimal (configurables en ajustes.csv). Una fila por serie.
import { epley, totalesSesion } from "./sesiones.js";
import { e1rmAjustado, esRpe } from "./rpe.js";

const BOM = "﻿";
const r1 = (x) => Math.round(x * 10) / 10;

function celda(v, { separador, decimal }) {
  if (v == null || v === "") return "";
  let t = typeof v === "number" ? (Number.isFinite(v) ? String(v).replace(".", decimal) : "") : String(v);
  if (t.includes(separador) || /["\r\n]/.test(t) || (typeof v !== "number" && t.includes(decimal) && decimal === separador)) t = '"' + t.replace(/"/g, '""') + '"';
  return t;
}
export function aCsv(cabecera, filas, opciones = {}) {
  const o = Object.assign({ separador: ";", decimal: "," }, opciones);
  const linea = (l) => l.map((v) => celda(v, o)).join(o.separador);
  return BOM + [linea(cabecera), ...filas.map(linea)].join("\r\n") + "\r\n";
}

const TIPO = { normal: "normal", calentamiento: "calentamiento", fallo: "al fallo", descendente: "descendente" };

/** Una fila por serie hecha, de la sesión más antigua a la más reciente. `volumen_kg` sigue el criterio de la app (dos mancuernas, por lado, lastre). */
export function csvSeries(sesiones, catalogo, ajustes = {}, opciones = {}, pesajes = []) {
  const cat = new Map((catalogo || []).map((c) => [c.id, c]));
  const grupoDe = (id) => (cat.get(id) || {}).grupo || "";
  const orden = [...sesiones].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id < b.id ? -1 : 1));
  const filas = [];
  for (const s of orden) s.ejercicios.forEach((e, i) => {
    let n = 0;
    e.series.forEach((st, j) => {
      const vol = st.hecha === false ? 0 : totalesSesion({ fecha: s.fecha, ejercicios: [{ ejercicioId: e.ejercicioId, nombre: e.nombre, series: [st] }] }, cat, pesajes).volumen;
      if (st.hecha === false) return;
      const cuenta = st.tipo !== "calentamiento" && st.tipo !== "descendente";
      if (st.tipo !== "calentamiento") n++;
      const rm = cuenta && st.peso > 0 && st.reps > 0 ? r1(epley(st.peso, st.reps)) : null;
      const rmRpe = cuenta && esRpe(st.rpe) && st.peso > 0 && st.reps > 0 ? r1(e1rmAjustado(st.peso, st.reps, st.rpe)) : null;
      filas.push([s.fecha, s.inicio || "", s.rutina || "", e.nombre || e.ejercicioId, grupoDe(e.ejercicioId), j + 1, st.tipo === "calentamiento" ? "" : n,
        TIPO[st.tipo] || st.tipo || "normal", st.peso, st.reps, st.segundos ?? null, esRpe(st.rpe) ? st.rpe : null, rm, rmRpe, vol ? r1(vol) : null,
        e.grupoId ? "sí" : "", j === 0 ? e.nota || "" : "", j === 0 && i === 0 ? s.nota || "" : "", st.hora || ""]);
    });
  });
  return aCsv(["fecha", "hora", "rutina", "ejercicio", "grupo", "orden", "serie", "tipo", "peso_kg", "reps", "segundos", "rpe", "e1rm_kg", "e1rm_rpe_kg", "volumen_kg", "superserie", "nota_ejercicio", "nota_sesion", "hora_serie"],
    filas, Object.assign({}, ajustes.csv || {}, opciones));
}

export function csvPesajes(pesajes, ajustes = {}) {
  return aCsv(["fecha", "peso_kg"], [...pesajes].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map((p) => [p.fecha, p.kg]), ajustes.csv || {});
}
