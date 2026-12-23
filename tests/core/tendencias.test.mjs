// Progreso: qué ejercicios suben y bajan, series de la semana por grupo y qué semana se enseña.
import test from "node:test";
import assert from "node:assert/strict";
import { analizar } from "../../src/core/analisis.js";
import { tendencias, marcasDiarias } from "../../src/core/tendencias.js";
import { gruposDeSemana, semanaInicial, primeraSemana } from "../../src/core/semanal.js";
import { seriesPorMusculo } from "../../src/core/musculos.js";
import { finPorDefecto } from "../../src/core/sesiones.js";

const ser = (...l) => l.map(([peso, reps]) => ({ peso, reps, tipo: "normal", hecha: true }));
const ses = (fecha, ejercicios) => ({ id: fecha, fecha, rutina: "A", ejercicios: Object.entries(ejercicios).map(([id, series]) => ({ ejercicioId: id, nombre: id, series })) });
const catalogo = [{ id: "remo", nombre: "remo", grupo: "Espalda" }, { id: "banca", nombre: "banca", grupo: "Pecho" }, { id: "dominada", nombre: "dominada", grupo: "Espalda" }, { id: "curl", nombre: "curl", grupo: "Bíceps" }];
const modelo = (sesiones, ajustes = {}) => ({ sesiones, catalogo, rutinas: [], pesajes: [], ajustes });

test("tendencia: del primer día al último de los 30, con tres días como mínimo", () => {
  const A = analizar(modelo([
    ses("2026-11-01", { remo: ser([200, 10]) }),   // fuera de los 30 días
    ses("2026-12-01", { remo: ser([60, 10], [50, 10]), banca: ser([100, 5]), dominada: ser([0, 8], [0, 10]), curl: ser([20, 10]) }),
    ses("2026-12-08", { remo: ser([60, 11]), banca: ser([100, 4]), dominada: ser([0, 11]) }),
    ses("2026-12-15", { remo: ser([66, 10]), banca: ser([95, 5]), dominada: ser([0, 12]), curl: ser([25, 10]) }),
  ]), "2026-12-23");
  const t = tendencias(A);
  assert.deepEqual(t.map((x) => [x.nombre, x.pct]), [["dominada", 20], ["remo", 10], ["banca", -5]], "curl solo tiene dos días");
  assert.deepEqual(t[0].valores, [10, 11, 12], "sin peso, las repeticiones de la mejor serie");
  assert.equal(marcasDiarias(A, "dominada").unidad, "reps");
  assert.equal(marcasDiarias(A, "remo").unidad, "kg");
  assert.equal(marcasDiarias(A, "remo").puntos.length, 4);
  assert.deepEqual(marcasDiarias(A, "no-existe"), { unidad: "reps", puntos: [] });
  assert.equal(tendencias(A, { minimo: 2 }).length, 4);
});

test("la descarga no cuenta como bajada", () => {
  const S = [ses("2026-12-01", { remo: ser([60, 10]) }), ses("2026-12-08", { remo: ser([62, 10]) }), ses("2026-12-15", { remo: ser([64, 10]) }), ses("2026-12-22", { remo: ser([40, 10]) })];
  const A = analizar(modelo(S, { bloques: [{ tipo: "deload", inicio: "2026-12-21", fin: "2026-12-27", grupos: [] }] }), "2026-12-23");
  assert.deepEqual(tendencias(A).map((x) => x.pct), [7]);
  assert.equal(tendencias(analizar(modelo(S), "2026-12-23"))[0].pct, -33);
});

test("series de una semana por grupo: primero los que tienen objetivo, y en descarga no falta nada", () => {
  const objetivos = { seriesSemana: [{ grupo: "Pecho", min: 3, max: 4 }, { grupo: "Espalda", min: 2, max: 3 }, { grupo: "Pierna", min: 6, max: 9 }] };
  const S = [ses("2026-12-08", { remo: ser([60, 10], [60, 9], [60, 8], [60, 8]), banca: ser([100, 5]), curl: ser([20, 10], [20, 9]) })];
  const g = (bloques, ref = "2026-12-10") => { const A = analizar(modelo(S, { objetivos, bloques }), "2026-12-23"); return gruposDeSemana(A.C, A.series, ref).map((x) => [x.grupo, x.n, x.falta, x.pasa, x.min]); };
  assert.deepEqual(g([]), [["Pecho", 1, true, false, 3], ["Espalda", 4, false, true, 2], ["Pierna", 0, true, false, 6], ["Bíceps", 2, false, false, null]]);
  assert.deepEqual(g([{ tipo: "deload", inicio: "2026-12-12", fin: "2026-12-18", grupos: ["Pecho"] }]).map((x) => x[2]), [false, false, true, false]);
  assert.deepEqual(g([], "2026-12-15").map((x) => x[1]), [0, 0, 0], "otra semana");
});

test("semana que se enseña: la última cerrada, la que termina si es domingo y nunca antes de la primera", () => {
  const S = [{ dia: "2026-12-15" }, { dia: "2026-12-02" }, { dia: null }];
  assert.equal(semanaInicial(S, "2026-12-23"), "2026-12-14");
  assert.equal(semanaInicial(S, "2026-12-21"), "2026-12-14", "el lunes, la anterior");
  assert.equal(semanaInicial(S, "2026-12-20"), "2026-12-14", "el domingo, la que acaba");
  assert.equal(primeraSemana(S, "2026-12-23"), "2026-11-30");
  assert.equal(semanaInicial([{ dia: "2026-12-22" }], "2026-12-23"), "2026-12-21", "primera semana de uso");
  assert.equal(semanaInicial([], "2026-12-23"), "2026-12-21");
});

test("series por músculo de una rutina: enteras los principales y una fracción los secundarios", () => {
  const cat = [{ id: "remo", musculos: { p: ["dorsal"], s: ["biceps"] } }, { id: "curl", musculos: { p: ["biceps"], s: [] } }, { id: "raro" }];
  const ej = [{ ejercicioId: "remo", series: 4 }, { ejercicioId: "curl", series: 3 }, { ejercicioId: "raro", series: 3 }, { ejercicioId: "borrado", series: 2 }];
  assert.deepEqual(seriesPorMusculo(ej, cat), { dorsal: 4, biceps: 5 });
  assert.deepEqual(seriesPorMusculo(ej, cat, 0.25), { dorsal: 4, biceps: 4 });
});

test("fin por defecto: ahora o, si la última serie fue hace más de diez minutos, esa serie", () => {
  const min = 60000, ahora = 1e12;
  assert.equal(finPorDefecto(ahora - 9 * min, ahora), ahora);
  assert.equal(finPorDefecto(ahora - 11 * min, ahora), ahora - 11 * min);
  assert.equal(finPorDefecto(null, ahora), ahora, "sin series hechas");
});
