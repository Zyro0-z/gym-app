// Objetivo de cada serie, rutina que toca y récords de verdad.
import test from "node:test";
import assert from "node:assert/strict";
import { rutinaQueToca, rotacion, ultimaDeRutina, vezAnterior, pesosUsados, pasoDe, pesoVecino, objetivoSerie, enDescarga, referenciaDe, mejorSerie, marcasDe, superaMarcas, recordsDeSesion, compararSesion } from "../../src/core/objetivo.js";
import { rangoDe } from "../../src/core/musculos.js";
import { prsDelDia, cargaTotal } from "../../src/core/sesiones.js";

const ser = (...l) => l.map(([peso, reps, extra]) => ({ peso, reps, tipo: "normal", hecha: true, ...extra }));
const ses = (fecha, rutina, ejercicios, inicio = "20:00") => ({ id: fecha + inicio, fecha, inicio, rutina, ejercicios: Object.entries(ejercicios).map(([ejercicioId, series]) => ({ ejercicioId, nombre: ejercicioId, series })) });
const rut = (nombre, n = 1) => ({ id: nombre, nombre, ejercicios: Array.from({ length: n }, () => ({ ejercicioId: "x", series: 3 })) });

test("la rutina que toca es la siguiente a la última hecha, en el orden de la lista y dando la vuelta", () => {
  const R = [rut("A"), rut("Vacía", 0), rut("B"), rut("C")];
  assert.equal(rutinaQueToca(R, []).nombre, "A");
  assert.equal(rutinaQueToca(R, [ses("2026-12-01", "A", {})]).nombre, "B");
  assert.equal(rutinaQueToca(R, [ses("2026-12-03", "c", {}), ses("2026-12-01", "A", {})]).nombre, "A");
  assert.equal(rutinaQueToca(R, [ses("2026-12-04", "Borrada", {}), ses("2026-12-05", null, {}), ses("2026-12-03", "B", {})]).nombre, "C");
  assert.equal(rutinaQueToca(R, [ses("2026-12-03", "A", {}, "09:00"), ses("2026-12-03", "B", {}, "19:00")]).nombre, "C");
  assert.equal(rutinaQueToca([rut("Vacía", 0)], []), null);
  assert.deepEqual(rotacion(R, [ses("2026-12-01", "A", {})]).map((r) => r.nombre), ["B", "C", "A"]);
  assert.deepEqual(rotacion([], []), []);
});

test("un ejercicio se compara con la misma rutina antes que con otra más reciente", () => {
  const S = [ses("2026-12-10", "B", { remo: ser([40, 15]) }), ses("2026-12-01", "A", { remo: ser([60, 8]) }), ses("2026-12-05", "A", { remo: ser([0, 0]) })];
  assert.equal(vezAnterior(S, "remo", "A").ses.fecha, "2026-12-01");
  assert.equal(vezAnterior(S, "remo", "C").ses.fecha, "2026-12-10");
  assert.equal(vezAnterior(S, "remo", "B", S[0]).ses.fecha, "2026-12-01", "sin contar la propia sesión ni las posteriores");
  assert.equal(vezAnterior(S, "curl", "A"), null);
  assert.equal(ultimaDeRutina(S, "a").fecha, "2026-12-05");
});

test("si después lo hiciste igual o mejor en otra rutina, se parte de ahí", () => {
  const jalon = [ses("2026-12-12", "B", { jalon: ser([80, 10], [80, 10], [75, 11]) }), ses("2026-12-22", "A", { jalon: ser([80, 12], [80, 12], [80, 11]) })];
  assert.equal(vezAnterior(jalon, "jalon", "B").ses.fecha, "2026-12-22");
  assert.equal(vezAnterior(jalon, "jalon", "A").ses.fecha, "2026-12-22");
  assert.equal(vezAnterior([jalon[0], ses("2026-12-22", "A", { jalon: ser([80, 10]) })], "jalon", "B").ses.fecha, "2026-12-22", "a igual marca, la reciente");
  const mejorAntes = [ses("2026-12-01", "A", { jalon: ser([90, 12]) }), jalon[0]];
  assert.equal(vezAnterior(mejorAntes, "jalon", "B").ses.fecha, "2026-12-12", "una más antigua no cuenta, aunque fuera mejor");
  const est = { catalogo: [{ id: "dom", nombre: "Dominada", modoCarga: "asistido" }], ajustes: { entreno: {}, bloques: [] }, pesajes: [] };
  const con = (kg) => referenciaDe({ ...est, sesiones: [ses("2026-12-12", "B", { dom: ser([20, 8]) }), ses("2026-12-22", "A", { dom: ser([kg, 8]) })] }, "dom", { rutina: "B" }).ant.ses.fecha;
  assert.equal(con(10), "2026-12-22", "menos ayuda es mejor");
  assert.equal(con(30), "2026-12-12", "más ayuda es peor");
});

test("el salto sale de los pesos usados, y − y + van al vecino", () => {
  const S = [ses("2026-12-01", "A", { press: ser([32, 10], [35, 9], [37.5, 8], [20, 12, { tipo: "calentamiento" }], [50, 1, { hecha: false }]) })];
  const p = pesosUsados(S, "press");
  assert.deepEqual(p, [32, 35, 37.5]);
  assert.equal(pasoDe(null, p, 1), 2.5);
  assert.equal(pasoDe({ incremento: 4 }, p, 1), 4);
  assert.equal(pasoDe(null, [7.5], 2.5), 2.5);
  assert.equal(pesoVecino(32, 1, p, 2.5), 35, "32 → 35: no existe 34,5");
  assert.equal(pesoVecino(37.5, 1, p, 2.5), 40);
  assert.equal(pesoVecino(37.5, -1, p, 2.5), 35);
  assert.equal(pesoVecino(20, 1, [20, 60], 2.5), 22.5, "un peso lejano no es el vecino");
  assert.equal(pesoVecino(1, -1, [], 2.5), 0);
});

test("objetivo: una repetición más; el peso sube solo si las repeticiones siguen dentro del rango", () => {
  const o = { rango: { min: 10, max: 12 }, pesos: [75, 80], paso: 5 };
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 11 }, o), { peso: 80, reps: 12, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 12 }, o), { peso: 80, reps: 13, sube: false }, "a 85 kg saldrían 9");
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 14 }, o), { peso: 85, reps: 11, sube: true });
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 30 }, o), { peso: 85, reps: 12, sube: true }, "sin pasar del tope");
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 14 }, { pesos: [75, 80], paso: 5 }), { peso: 80, reps: 15, sube: false }, "sin rango no sube");
  assert.deepEqual(objetivoSerie({ peso: 0, reps: 20 }, o), { peso: 0, reps: 21, sube: false });
  assert.equal(objetivoSerie(null, o), null);
  assert.equal(objetivoSerie({ peso: 80, reps: 0 }, o), null);
});

test("pasado el tope en 5 repeticiones se sube aunque salgan menos del mínimo, si el salto es razonable", () => {
  const o = { rango: { min: 15, max: 15 }, pesos: [7.5], paso: 2.5 };
  assert.deepEqual(objetivoSerie({ peso: 7.5, reps: 19 }, o), { peso: 7.5, reps: 20, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 7.5, reps: 20 }, o), { peso: 10, reps: 7, sube: true });
  assert.deepEqual(objetivoSerie({ peso: 5, reps: 20 }, { ...o, paso: 5 }), { peso: 5, reps: 21, sube: false }, "de 5 a 10 kg no sale ni una");
});

test("rango automático según el ejercicio; el propio manda", () => {
  const r = (nombre, x = {}) => { const g = rangoDe({ nombre, ...x }); return g && g.min + "-" + g.max; };
  for (const n of ["Press inclinado en máquina", "Remo en T", "Jalón a un brazo en polea", "Peso muerto rumano", "Sentadilla hack"]) assert.equal(r(n), "8-12", n);
  for (const n of ["Pec deck", "Pullover polea", "Extensión de tríceps sobre la cabeza", "Curl martillo con cuerda", "Curl femoral sentado", "Press francés", "Ejercicio inventado"]) assert.equal(r(n), "10-15", n);
  for (const n of ["Pájaros en polea", "Aducción de cadera en máquina", "Gemelos en prensa", "Elevaciones laterales en polea"]) assert.equal(r(n), "12-20", n);
  assert.equal(r("Pec deck", { rangoReps: { min: 6, max: 9 } }), "6-9");
  assert.equal(r("Plancha", { tipoAncla: "duracion" }), null);
  assert.equal(rangoDe(null), null);
});

test("objetivo con lastre, con asistencia y en descarga", () => {
  const o = { rango: { min: 6, max: 10 }, paso: 2.5 };
  assert.deepEqual(objetivoSerie({ peso: 0, reps: 10 }, { ...o, modo: "lastre" }), { peso: 2.5, reps: 6, sube: true });
  assert.deepEqual(objetivoSerie({ peso: 20, reps: 10 }, { ...o, modo: "asistido" }), { peso: 17.5, reps: 6, sube: true });
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 10 }, { ...o, descarga: true }), { peso: 80, reps: 6, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 5 }, { ...o, descarga: true }), { peso: 80, reps: 5, sube: false });
});

test("récords: hay que superar la marca, no igualarla, y la primera vez no cuenta", () => {
  const h = (dia, mejorRM, ...pesos) => ({ dia, mejorRM, mejorRMReps: 8, series: pesos.map((peso) => ({ peso })) });
  const E = [
    { k: "empate", hist: [h("2026-12-01", 100, 80), h("2026-12-08", 100, 80)] },
    { k: "nuevo", hist: [h("2026-12-08", 100, 80)] },
    { k: "peso", hist: [h("2026-12-01", 100, 80), h("2026-12-08", 99, 85)] },
    { k: "rm", hist: [h("2026-12-01", 100, 80), h("2026-12-08", 104, 80), h("2026-12-15", 110, 90)] },
    { k: "otro-dia", hist: [h("2026-12-01", 100, 80)] },
  ];
  assert.deepEqual(prsDelDia(E, "2026-12-08").map((x) => [x.e.k, x.peso, x.rm]), [["peso", 85, null], ["rm", null, 104]]);
});

test("descarga: por fechas y por grupo; sin grupos, afecta a todos", () => {
  const B = [{ tipo: "deload", inicio: "2026-12-07", fin: "2026-12-13", grupos: ["Espalda"] }, { tipo: "Deload", inicio: "2026-12-21", fin: "2026-12-27", grupos: [] }, { tipo: "foco", inicio: "2026-12-01", fin: "2026-12-31", grupos: [] }];
  assert.equal(enDescarga(B, "espalda", "2026-12-07"), true);
  assert.equal(enDescarga(B, "Pecho", "2026-12-07"), false);
  assert.equal(enDescarga(B, "Espalda", "2026-12-14"), false);
  assert.equal(enDescarga(B, null, "2026-12-27"), true);
  assert.equal(enDescarga(undefined, "Pecho", "2026-12-27"), false);
});

test("referencia de un ejercicio: misma rutina, pesos, salto, rango y descarga", () => {
  const est = { sesiones: [ses("2026-12-01", "A", { remo: ser([60, 8], [55, 10]) }), ses("2026-12-05", "B", { remo: ser([40, 15]) })],
    catalogo: [{ id: "remo", nombre: "Remo", grupo: "Espalda", rangoReps: { min: 8, max: 12 } }],
    ajustes: { entreno: { pasoPeso: 1 }, bloques: [{ tipo: "deload", inicio: "2026-12-21", fin: "2026-12-27", grupos: [] }] } };
  const r = referenciaDe(est, "remo", { rutina: "A", hoy: "2026-12-15" });
  assert.equal(r.ant.ses.fecha, "2026-12-01"); assert.deepEqual(r.pesos, [40, 55, 60]); assert.equal(r.paso, 5);
  assert.deepEqual(r.rango, { min: 8, max: 12 }); assert.equal(r.modo, "total"); assert.equal(r.descarga, false);
  assert.equal(referenciaDe(est, "remo", { rutina: "A", hoy: "2026-12-22" }).descarga, true);
  assert.equal(referenciaDe(est, "remo", { rutina: "A" }).descarga, false, "sin fecha no se mira la descarga");
  const nuevo = referenciaDe(est, "curl", { rutina: "A" });
  assert.deepEqual([nuevo.cat, nuevo.ant, nuevo.paso, nuevo.rango], [null, null, 1, null]);
});

test("mejor serie y marcas: por 1RM estimado y sin calentamientos ni series sin hacer", () => {
  const s = ser([60, 10], [70, 6], [100, 5, { tipo: "calentamiento" }], [120, 5, { hecha: false }]);
  assert.equal(mejorSerie(s).serie.peso, 70, "70 × 6 = 84 frente a 60 × 10 = 80");
  assert.equal(mejorSerie(ser([80, 0])), null, "sin repeticiones no cuenta");
  assert.equal(mejorSerie([]), null);
  const S = [ses("2026-12-01", "A", { remo: s }), ses("2026-12-08", "A", { remo: ser([75, 1]) })], m = marcasDe(S, "remo");
  assert.equal(m.rm, 84); assert.equal(m.peso, 75);
  assert.deepEqual(marcasDe(S, "remo", undefined, (x) => x.fecha < "2026-12-01"), { rm: 0, peso: 0 });
  assert.equal(superaMarcas(m, 75, 1), false, "igualar no es superar");
  assert.equal(superaMarcas(m, 76, 1), true, "más peso");
  assert.equal(superaMarcas(m, 70, 7), true, "más 1RM");
  assert.equal(superaMarcas({ rm: 0, peso: 0 }, 100, 5), false, "la primera vez no hay marca que batir");
});

test("una sesión frente a la vez anterior: mejor serie, tanto por ciento y récord", () => {
  const antes = ses("2026-12-01", "A", { remo: ser([60, 10]), curl: ser([20, 10]), dominada: ser([0, 8]) }), otra = ses("2026-11-28", "B", { remo: ser([70, 10]) });
  const hoy = ses("2026-12-08", "A", { remo: ser([60, 12], [60, 11]), curl: ser([20, 10]), dominada: ser([5, 8]), nuevo: ser([30, 10]) });
  const est = { sesiones: [antes, otra, hoy], catalogo: [{ id: "dominada", nombre: "Dominada", modoCarga: "lastre" }], pesajes: [{ fecha: "2026-11-30", kg: 80 }] };
  const r = Object.fromEntries(compararSesion(hoy, est).map((x) => [x.e.ejercicioId, x]));
  assert.deepEqual([r.remo.pct, r.remo.record, r.remo.mejor.reps, r.remo.ant.ses.fecha], [5, false, 12, "2026-12-01"], "se compara con A, pero el récord mira todas");
  assert.deepEqual([r.curl.pct, r.curl.record], [0, false]);
  assert.deepEqual([r.dominada.modo, r.dominada.pct, r.dominada.record], ["lastre", 6, true], "80 → 85 kg contando el cuerpo");
  assert.deepEqual([r.nuevo.pct, r.nuevo.record, r.nuevo.ant], [null, false, null]);
  assert.deepEqual(recordsDeSesion(hoy, est.sesiones, (id) => (kg) => (id === "dominada" ? cargaTotal("lastre", kg, 80) : kg)), ["dominada"]);
  assert.deepEqual(recordsDeSesion(antes, est.sesiones), [], "las sesiones posteriores no cuentan");
});
