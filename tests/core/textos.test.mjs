// Comprobación de textos (regla 0.5 y 0.6): ni vocabulario de la versión anterior ni emojis en la app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../../", import.meta.url));
const ficheros = (d) => readdirSync(d).flatMap((n) => { const r = join(d, n); return statSync(r).isDirectory() ? ficheros(r) : /\.(js|css|html|webmanifest)$/.test(n) ? [r] : []; });
const todos = [...ficheros(join(RAIZ, "src")), join(RAIZ, "index.html"), join(RAIZ, "manifest.webmanifest"), join(RAIZ, "sw.js")];

test("sin vocabulario de Obsidian, LiftOff ni Dataview", () => {
  const malos = todos.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /obsidian|liftoff|\bdataview\b|\bvault\b|frontmatter/i.test(l.replace(/new DataView\(/g, "")));
  assert.deepEqual(malos.map(([f, n]) => f.slice(RAIZ.length) + ":" + n), []);
});

test("sin emojis", () => {
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u;
  const malos = todos.flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => [f, i + 1, l])).filter(([, , l]) => EMOJI.test(l));
  assert.deepEqual(malos.map(([f, n]) => f.slice(RAIZ.length) + ":" + n), []);
});

test("minutos redondea antes de partir en horas", async () => {
  const { minutos } = await import("../../src/ui/textos.js");
  assert.equal(minutos(119.6), "2 h 00 min");
  assert.equal(minutos(59.6), "1 h 00 min");
  assert.equal(minutos(75), "1 h 15 min");
  assert.equal(minutos(44.4), "44 min");
});

test("una serie: con peso, solo repeticiones, lastre, asistencia, tiempo y sin rellenar", async () => {
  const { serieTxt } = await import("../../src/ui/textos.js");
  assert.equal(serieTxt({ peso: 82.5, reps: 8 }), "82,5 × 8");
  assert.equal(serieTxt({ peso: "82,5", reps: "8" }), "82,5 × 8", "lo que se está escribiendo");
  assert.equal(serieTxt({ peso: 0, reps: 12 }), "12 reps");
  assert.equal(serieTxt({ peso: 0, reps: 12 }, { tipo: "reps" }), "12 reps");
  assert.equal(serieTxt({ peso: 5, reps: 8 }, null, "lastre"), "+5 × 8");
  assert.equal(serieTxt({ peso: 0, reps: 8 }, null, "lastre"), "+0 × 8");
  assert.equal(serieTxt({ peso: 20, reps: 8 }, null, "asistido"), "−20 × 8");
  assert.equal(serieTxt({ peso: "", reps: "10" }), "– × 10");
  assert.equal(serieTxt({ peso: "", reps: "" }), "– × –");
  assert.equal(serieTxt({ peso: 0, reps: 0, segundos: 75 }), "1:15");
});

test("fechas y cifras cortas", async () => {
  const { haceDias, diaYMes, diaYNumero, pctTxt, capital, durCorta } = await import("../../src/ui/textos.js");
  assert.deepEqual(["2026-12-23", "2026-12-22", "2026-12-17", "2026-12-25"].map((d) => haceDias(d, "2026-12-23")), ["Hoy", "Ayer", "Hace 6 días", "Hoy"]);
  assert.equal(diaYMes("2026-12-17", "2026-12-23"), "Jueves 17 dic");
  assert.equal(diaYMes("2025-12-17", "2026-12-23"), "Miércoles 17 dic 2025");
  assert.equal(diaYNumero("2026-12-17"), "Jueves 17");
  assert.deepEqual([5, -2, 0, null].map(pctTxt), ["+5 %", "−2 %", "=", "="]);
  assert.deepEqual([capital("pecho"), capital(""), capital(null)], ["Pecho", "", null]);
  assert.deepEqual([47, 60, 71, 119.6].map(durCorta), ["47 min", "1 h", "1 h 11", "2 h"]);
});

test("titulares de Progreso: qué sube, qué baja y qué grupos faltan", async () => {
  const { titularEjercicios, titularSemana } = await import("../../src/ui/textos.js");
  const t = (...p) => titularEjercicios(p.map((pct) => ({ pct })));
  assert.deepEqual([t(5, 3, -2), t(1), t(-1, -4), t(0, 0), t()], ["2 suben, 1 baja", "1 sube", "2 bajan", "Todo igual", "Progreso"]);
  const g = (grupo, n, min, falta = min != null && n < min) => ({ grupo, n, min, max: min == null ? null : min + 6, falta });
  assert.equal(titularSemana([g("Pecho", 12, 10), g("Espalda", 4, 12), g("Pierna", 0, 14), g("Bíceps", 1, 6)]), "Falta pierna y espalda");
  assert.equal(titularSemana([g("Espalda", 4, 12), g("Isquios", 0, 6)]), "Falta espalda e isquios");
  assert.equal(titularSemana([g("Espalda", 4, 12), g("Pecho", 10, 10)]), "Falta espalda");
  assert.equal(titularSemana([g("Pecho", 10, 10)]), "Semana completa");
  assert.equal(titularSemana([g("Pecho", 3, null), g("Espalda", 4, null)]), "7 series", "sin objetivos solo se cuentan");
  assert.equal(titularSemana([g("Pecho", 0, 10)]), "Sin entrenos");
});

test("periodos de una gráfica: solo los que recortan algo", async () => {
  const { periodosPara } = await import("../../src/views/comun.js");
  assert.deepEqual(periodosPara(60), []);
  assert.deepEqual(periodosPara(200).map((p) => p.texto), ["3 meses", "6 meses", "Todo"]);
  assert.deepEqual(periodosPara(800).map((p) => p.valor), [90, 180, 365, 0]);
});
