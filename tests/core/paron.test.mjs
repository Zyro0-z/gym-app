// Volver de un parón: quién vuelve, con cuánto y qué pasa después con ese día más ligero.
import test from "node:test";
import assert from "node:assert/strict";
import { vuelvenDeParon, mitadDeSeries, seriesDeHoy, referenciaDe, objetivoSerie, repsCon, vezAnterior, llegaA, compararSesion } from "../../src/core/objetivo.js";
import { analizar } from "../../src/core/analisis.js";
import { tendencias, marcasDiarias } from "../../src/core/tendencias.js";
import { fatigaEjercicio } from "../../src/core/fatiga.js";

const ser = (...l) => l.map(([peso, reps, extra]) => ({ peso, reps, tipo: "normal", hecha: true, ...extra }));
/** Sesión con { ejercicio: series }; «press:vuelta» es press hecho más ligero al volver de un parón. */
const ses = (fecha, rutina, ejercicios) => ({ id: fecha, fecha, inicio: "20:00", rutina, ejercicios: Object.entries(ejercicios).map(([k, series]) => {
  const [id, vuelta] = k.split(":");
  return { ejercicioId: id, nombre: id, series, ...(vuelta ? { vuelta: true } : {}) };
}) });
const RANGO = { min: 8, max: 10 };
const catalogo = [{ id: "press", nombre: "press", grupo: "Pecho", rangoReps: RANGO }, { id: "fondos", nombre: "fondos", grupo: "pecho" }, { id: "remo", nombre: "remo", grupo: "Espalda" }, { id: "hack", nombre: "hack", grupo: "Pierna" }];
const estado = (...sesiones) => ({ sesiones, catalogo, rutinas: [], pesajes: [], ajustes: { entreno: { pasoPeso: 2.5 }, bloques: [] } });

test("vuelve el músculo que lleva más de 21 días sin trabajarse, no el ejercicio", () => {
  const est = estado(ses("2026-12-01", "A", { press: ser([80, 10]), suelto: ser([20, 10]) }), ses("2026-12-10", "B", { fondos: ser([0, 12]), remo: ser([60, 10]) }), ses("2026-12-20", "C", { remo: ser([60, 10]) }));
  const de = (hoy, antes) => { const v = vuelvenDeParon(est, hoy, antes); return ["press", "fondos", "remo", "suelto", "hack"].filter(v); };
  assert.deepEqual(de("2026-12-22"), []);
  assert.deepEqual(de("2026-12-31"), ["suelto"], "el pecho se trabajó hace 21 días justos; sin ficha, el ejercicio cuenta por sí solo");
  assert.deepEqual(de("2027-01-01"), ["press", "fondos", "suelto"]);
  assert.deepEqual(de("2027-01-11"), ["press", "fondos", "remo", "suelto"], "la pierna no vuelve: nunca se ha hecho");
  assert.deepEqual(vuelvenDeParon({ ...est, catalogo: [...catalogo, { id: "cruce", grupo: "Pecho" }] }, "2027-01-01")("cruce"), true, "uno nuevo de ese músculo, también");
  assert.equal(vuelvenDeParon(estado(est.sesiones[0], ses("2027-02-01", "A", { press: ser([80, 10]) })), "2027-01-01")("press"), true, "una sesión con fecha posterior no cuenta");
  assert.deepEqual(de("2027-01-01", est.sesiones[2]), ["press", "fondos", "remo", "suelto"], "ni la que se está haciendo");
});

test("cada ejercicio vuelve la primera vez, ese día o en los diez siguientes", () => {
  const est = estado(ses("2026-12-01", "A", { press: ser([80, 10]), fondos: ser([0, 12]) }), ses("2026-12-20", "C", { remo: ser([60, 10]) }), ses("2027-01-05", "B", { "fondos:vuelta": ser([0, 8]) }));
  est.catalogo = [...catalogo, { id: "cruce", grupo: "Pecho" }];
  const de = (hoy) => ["press", "fondos", "cruce"].filter(vuelvenDeParon(est, hoy));
  assert.deepEqual(de("2027-01-05"), ["press", "cruce"], "otra sesión el mismo día");
  assert.deepEqual(de("2027-01-08"), ["press"], "ni el que ya se ha retomado ni uno que nunca se hizo");
  assert.deepEqual(de("2027-01-15"), ["press"]);
  assert.deepEqual(de("2027-01-16"), [], "después solo se iguala");
  est.sesiones.push(ses("2027-01-08", "A", { "press:vuelta": ser([70, 10]) }));
  assert.deepEqual(de("2027-01-10"), []);
});

test("lo que no se hizo no cuenta como trabajar el músculo", () => {
  const vuelve = (series) => vuelvenDeParon(estado(ses("2026-12-01", "A", { press: ser([80, 10]) }), ses("2026-12-20", "A", { press: series })), "2026-12-28")("press");
  assert.equal(vuelve(ser([80, 10])), false);
  assert.equal(vuelve(ser([80, 10, { hecha: false }], [40, 12, { tipo: "calentamiento" }])), true);
  assert.equal(vuelve(ser([0, 0, { segundos: 45 }])), false, "por tiempo, sí");
});

test("series de hoy: la mitad, hacia arriba, solo en lo que vuelve", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(mitadDeSeries), [1, 1, 2, 2, 3]);
  const rutina = { nombre: "A", ejercicios: [{ ejercicioId: "press", series: 3, rpe: 8 }, { ejercicioId: "remo", series: 4 }, { ejercicioId: "hack" }] };
  const est = estado(ses("2026-12-01", "A", { press: ser([80, 10]) }), ses("2026-12-20", "B", { remo: ser([60, 10]) }));
  assert.deepEqual(seriesDeHoy(rutina, est, "2026-12-28").map((e) => [e.ejercicioId, e.series, e.objetivo, e.vuelta, e.rpe]),
    [["press", 2, 3, true, 8], ["remo", 4, 4, false, undefined], ["hack", 3, 3, false, undefined]]);
});

test("objetivo al volver: el peso que haya más cerca de un 10 % menos y nunca más repeticiones que antes", () => {
  const o = { rango: RANGO, vuelta: true, paso: 5, pesos: [70, 75, 80] };
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 10 }, o), { peso: 70, reps: 10, sube: false }, "72 queda más cerca de 70 que de 75");
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 14 }, o), { peso: 70, reps: 10, sube: false }, "sin pasar del tope del rango");
  assert.deepEqual(objetivoSerie({ peso: 80, reps: 6 }, o), { peso: 70, reps: 6, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 50, reps: 10 }, { ...o, pesos: [], paso: 10 }), { peso: 40, reps: 10, sube: false }, "a la misma distancia, el de abajo");
  assert.deepEqual(objetivoSerie({ peso: 100, reps: 10 }, { ...o, pesos: [], paso: 2.5 }), { peso: 90, reps: 10, sube: false }, "varios saltos");
  assert.deepEqual(objetivoSerie({ peso: 7.5, reps: 15 }, { ...o, rango: { min: 12, max: 15 }, pesos: [5, 7.5], paso: 2.5 }), { peso: 7.5, reps: 10, sube: false }, "de 7,5 a 5 es demasiado: menos repeticiones");
  assert.deepEqual(objetivoSerie({ peso: 100, reps: 1 }, { vuelta: true, paso: 5 }), { peso: 90, reps: 1, sube: false });
});

test("objetivo al volver sin peso o con lastre: las mismas condiciones y menos repeticiones", () => {
  assert.deepEqual(objetivoSerie({ peso: 0, reps: 20 }, { vuelta: true }), { peso: 0, reps: 15, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 10, reps: 12 }, { vuelta: true, modo: "lastre" }), { peso: 10, reps: 7, sube: false });
  assert.deepEqual(objetivoSerie({ peso: 0, reps: 3 }, { vuelta: true }), { peso: 0, reps: 1, sube: false }, "una como mínimo");
});

test("al volver nunca se pide más que antes, ni mucho menos de un 10 %", () => {
  for (const paso of [1, 2.5, 5]) for (let peso = 10; peso <= 160; peso += paso) for (let reps = 4; reps <= 12; reps++) {
    const o = objetivoSerie({ peso, reps }, { rango: { min: 4, max: 12 }, vuelta: true, paso }), donde = `${peso} × ${reps} (salto ${paso}) → ${o.peso} × ${o.reps}`;
    const baja = 1 - (o.peso * (1 + o.reps / 30)) / (peso * (1 + reps / 30));
    assert.ok(o.peso <= peso && o.reps <= reps && baja > 0.02, donde);
    assert.ok(baja <= 0.1 + Math.max(paso / peso / 2, 1 / 30) + 1e-9, donde + ": baja un " + Math.round(baja * 100) + " %");
  }
});

test("si cambias el peso, salen las repeticiones que tocan con él", () => {
  const ant = { peso: 80, reps: 10 };
  assert.deepEqual([80, 85, 70].map((kg) => repsCon(kg, ant)), [11, 7, 15]);
  assert.equal(repsCon(80, ant, { vieja: true }), 10, "si queda lejos, primero se iguala");
  assert.deepEqual([80, 75, 70, 60].map((kg) => repsCon(kg, ant, { rango: RANGO, vuelta: true })), [6, 8, 10, 10]);
});

test("el día más ligero no sirve para comparar mientras haya otro", () => {
  const S = [ses("2026-12-01", "A", { press: ser([80, 10]) }), ses("2027-01-08", "A", { "press:vuelta": ser([70, 10]) }), ses("2026-12-05", "B", { press: ser([60, 12]) })];
  assert.equal(vezAnterior(S, "press", "A").ses.fecha, "2026-12-01");
  assert.equal(vezAnterior(S, "press", "C").ses.fecha, "2026-12-05", "ni frente a otra rutina");
  assert.equal(vezAnterior([S[1]], "press", "A").ses.fecha, "2027-01-08", "salvo que no haya otro");
});

test("después de volver se iguala lo de antes del parón, y luego se sigue subiendo", () => {
  const S = [ses("2026-12-01", "A", { press: ser([80, 9]) }), ses("2027-01-08", "A", { "press:vuelta": ser([70, 9]) })];
  const meta = (hoy, ...mas) => { const r = referenciaDe(estado(...S, ...mas), "press", { rutina: "A", hoy }); return [r.vuelta, r.vieja, ...Object.values(objetivoSerie(r.ant.series[0], r))]; };
  assert.deepEqual(referenciaDe(estado(S[0]), "press", { rutina: "A", hoy: "2027-01-08" }).vuelta, true);
  assert.deepEqual(meta("2027-01-12"), [false, true, 80, 9, false]);
  assert.deepEqual(meta("2027-01-15", ses("2027-01-12", "A", { press: ser([80, 9]) })), [false, false, 80, 10, false]);
  assert.deepEqual(meta(undefined), [false, false, 80, 10, false], "sin fecha no se mira");
});

test("un ejercicio poco frecuente de un músculo que sigue entrenando: se iguala, sin bajar", () => {
  const est = estado(ses("2026-12-01", "A", { press: ser([80, 9]) }), ses("2026-12-20", "B", { fondos: ser([0, 12]) }));
  const r = referenciaDe(est, "press", { rutina: "A", hoy: "2026-12-26" });
  assert.deepEqual([r.vuelta, r.vieja, objetivoSerie(r.ant.series[0], r)], [false, true, { peso: 80, reps: 9, sube: false }]);
});

test("llegar a lo de antes: por 1RM estimado y, sin peso o a igualdad, por repeticiones", () => {
  const antes = ser([80, 10], [80, 8]);
  assert.deepEqual([[70, 10], [80, 9], [80, 10], [85, 9]].map((s) => llegaA(ser(s), antes)), [false, false, true, true]);
  assert.deepEqual([8, 12, 13].map((reps) => llegaA(ser([0, reps]), ser([0, 12]))), [false, true, true]);
  assert.equal(llegaA([], antes), false);
  assert.equal(llegaA(ser([80, 10]), []), true, "sin nada antes");
});

test("en el resumen, lo que se hizo más ligero va sin comparar", () => {
  const S = [ses("2026-12-01", "A", { press: ser([80, 10]), remo: ser([60, 10]) }), ses("2027-01-08", "A", { "press:vuelta": ser([70, 10]), remo: ser([63, 10]) })];
  assert.deepEqual(compararSesion(S[1], estado(...S)).map((x) => [x.mejor.peso, x.pct, x.record]), [[70, null, false], [63, 5, true]]);
});

test("Progreso no lo cuenta como bajada", () => {
  const S = [ses("2026-12-01", "A", { press: ser([80, 10]), fondos: ser([0, 12]) }), ses("2026-12-05", "A", { press: ser([82, 10]), fondos: ser([0, 13]) }), ses("2026-12-10", "A", { press: ser([84, 10]), fondos: ser([0, 14]) })];
  const A = analizar(estado(...S, ses("2027-01-02", "A", { "press:vuelta": ser([75, 10]), "fondos:vuelta": ser([0, 9]) })), "2027-01-02");
  assert.deepEqual(marcasDiarias(A, "press").puntos.map((p) => p.dia), ["2026-12-01", "2026-12-05", "2026-12-10"]);
  assert.deepEqual(marcasDiarias(A, "fondos").puntos.map((p) => p.valor), [12, 13, 14]);
  assert.deepEqual(tendencias(A, { minimo: 2 }).map((t) => t.pct > 0), [true, true]);
});

test("volver más flojo no es fatiga", () => {
  const dia = (d, peso, vuelta) => ({ dia: d, series: [{ peso, reps: 5 }], ...(vuelta ? { vuelta: true } : {}) });
  const antes = ["2026-11-20", "2026-11-24", "2026-11-28", "2026-12-02"].map((d) => dia(d, 100));
  assert.ok(fatigaEjercicio({ hist: [...antes, dia("2026-12-06", 92), dia("2026-12-10", 92)] }), "sin parón sí avisaría");
  assert.equal(fatigaEjercicio({ hist: [...antes, dia("2027-01-06", 92), dia("2027-01-10", 92)] }), null, "tras el parón se empieza a contar de nuevo");
  const despues = ["2027-01-10", "2027-01-14", "2027-01-18", "2027-01-22"].map((d) => dia(d, 100));
  assert.equal(fatigaEjercicio({ hist: [...antes, dia("2027-01-06", 80, true), ...despues, dia("2027-01-26", 100), dia("2027-01-30", 100)] }), null);
  assert.ok(fatigaEjercicio({ hist: [...antes, dia("2027-01-06", 80, true), ...despues, dia("2027-01-26", 95), dia("2027-01-30", 95)] }), "y después vuelve a avisar: el día más ligero no cuenta como variación normal");
});
