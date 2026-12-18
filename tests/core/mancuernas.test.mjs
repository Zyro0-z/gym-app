import test from "node:test";
import assert from "node:assert/strict";
import { crearContexto } from "../../src/core/contexto.js";
import { leerSesiones, totalesSesion, epley } from "../../src/core/sesiones.js";
import { implementosDe } from "../../src/core/musculos.js";
import { canon } from "../../src/core/nombres.js";
import { datosTarjeta } from "../../src/core/tarjeta.js";
import { csvSeries } from "../../src/core/csv.js";

const ej = (nombre, extra = {}) => ({ id: canon(nombre), nombre, grupo: null, unilateral: false, tipoAncla: "peso", tipoMaterial: null, incremento: null, rangoReps: null, top: false, ...extra });
const CAT = [
  ej("Press Inclinado (Manc)"),
  ej("Extensión sobre la cabeza con mancuerna"),
  ej("Pec deck"),
  ej("Remo con mancuerna", { unilateral: true }),
  ej("Curl raro con mancuernas"),
];
const serie = (peso, reps, tipo = "normal") => ({ peso, reps, tipo, hecha: true });
const SES = { id: "s", fecha: "2026-12-15", rutina: "Pecho", ejercicios: [
  { ejercicioId: canon("Press Inclinado (Manc)"), nombre: "Press Inclinado (Manc)", series: [serie(10, 5, "calentamiento"), serie(37.5, 11), serie(37.5, 10)] },
  { ejercicioId: canon("Extensión sobre la cabeza con mancuerna"), nombre: "Extensión sobre la cabeza con mancuerna", series: [serie(17.5, 12)] },
  { ejercicioId: canon("Pec deck"), nombre: "Pec deck", series: [serie(70, 15)] },
  { ejercicioId: canon("Remo con mancuerna"), nombre: "Remo con mancuerna", series: [serie(30, 10)] },
] };

test("implementosDe: dos mancuernas por nombre o catálogo base; una con mancuerna sostenida a dos manos o por lado; lo elegido manda", () => {
  assert.equal(implementosDe(CAT[0]), 2, "alias de Sergio → Press inclinado con mancuernas");
  assert.equal(implementosDe(CAT[1]), 1);
  assert.equal(implementosDe(CAT[2]), 1);
  assert.equal(implementosDe(CAT[3]), 1);
  assert.equal(implementosDe(CAT[4]), 2, "fuera del catálogo base: «mancuernas» en plural");
  assert.equal(implementosDe({ ...CAT[0], implementos: 1 }), 1);
  assert.equal(implementosDe({ ...CAT[1], implementos: 2 }), 2);
});

test("volumen de la sesión: ×2 con dos mancuernas, ×2 por lado, sin calentamientos", () => {
  const t = totalesSesion(SES, CAT);
  const esperado = 37.5 * 21 * 2 + 17.5 * 12 + 70 * 15 + 30 * 10 * 2;
  assert.equal(t.series, 5);
  assert.equal(t.volumen, esperado);
});

test("el análisis cuenta el mismo volumen y el e1RM sigue por mancuerna", () => {
  const m = { sesiones: [SES], catalogo: CAT, rutinas: [], pesajes: [], ajustes: {} };
  const [s] = leerSesiones(crearContexto(m, "2026-12-20"));
  assert.equal(s.volumen, totalesSesion(SES, CAT).volumen);
  const inc = s.ejercicios[0].sets.find((x) => x.paraPR);
  assert.equal(inc.peso, 37.5);
  assert.equal(inc.oneRM, epley(37.5, 11));
});

test("tarjeta y CSV usan el mismo volumen", () => {
  assert.equal(datosTarjeta(SES, [], CAT).volumen, Math.round(totalesSesion(SES, CAT).volumen));
  const filas = csvSeries([SES], CAT, {}).trim().split("\r\n");
  const col = filas[0].replace(/^﻿/, "").split(";").indexOf("volumen_kg");
  assert.ok(col > 0);
  assert.equal(filas[1].split(";")[col], "", "calentamiento sin volumen");
  assert.equal(filas[2].split(";")[col], "825");
});

test("volumenBorrador: suma kg×reps de las series hechas del entreno en curso, ×2 con dos mancuernas", async () => {
  const { volumenBorrador } = await import("../../src/core/sesiones.js");
  const d = { ejercicios: [
    { ejercicioId: canon("Pec deck"), series: [{ peso: "80", reps: "10", tipo: "normal", hecha: true }, { peso: "80", reps: "9", tipo: "normal", hecha: false }] },
    { ejercicioId: canon("Press Inclinado (Manc)"), series: [{ peso: "22,5", reps: "10", tipo: "normal", hecha: true }, { peso: "10", reps: "5", tipo: "calentamiento", hecha: true }] },
  ] };
  assert.equal(volumenBorrador(d, CAT), 800 + 22.5 * 10 * 2);
  d.ejercicios[0].series[0].hecha = false;
  assert.equal(volumenBorrador(d, CAT), 450, "al desmarcar se resta");
  assert.equal(volumenBorrador({ ejercicios: [] }, CAT), 0);
});
