import test from "node:test";
import assert from "node:assert/strict";
import { ajustarPorRpe } from "../../src/core/prescripcion.js";
import { sugerenciaPara } from "../../src/core/sugerencia.js";

// Press banca de Sergio: top set 4–4 y dos back-offs
const top = (rpe, b = 8.5) => ({ clave: "sube", pesoMax: 115, obj: { min: 4, max: 4, top: true },
  work: [{ peso: 115, reps: 4, rpe }, { peso: 110, reps: 4, rpe: b }, { peso: 110, reps: 4, rpe: b }] });
const inc = { kg: 2.5 };
const sug = { peso: 117.5, reps: 4, motivo: "Llegaste al tope del rango" };

test("serie top: manda su RPE, los back-offs no lo diluyen", () => {
  const a = ajustarPorRpe(sug, top(10), 9, inc);
  assert.equal(a.consolida, true, "115×4 @10 con back-offs @8,5 no pide subir");
  assert.equal(a.peso, 115);
});

test("serie top: la carga sale del e1RM y del RPE objetivo, con tope en el incremento", () => {
  assert.equal(ajustarPorRpe(sug, top(9), 9, inc).peso, 115, "@9 con objetivo 9: repite");
  assert.equal(ajustarPorRpe(sug, top(9), 9, inc).consolida, true);
  assert.equal(ajustarPorRpe(sug, top(8), 9, inc).peso, 117.5, "@8: sobra una rep, sube");
  assert.equal(ajustarPorRpe(sug, top(6), 9, inc).peso, 117.5, "nunca más que el incremento");
  assert.equal(ajustarPorRpe(sug, top(8), null, inc).peso, 117.5, "sin objetivo en la rutina se usa RPE 9");
});

test("serie top sin RPE: progresión de siempre", () => {
  const p = top(8); p.work.forEach((s) => delete s.rpe);
  assert.equal(ajustarPorRpe(sug, p, 9, inc), sug);
});

test("Hoy y la Sala usan la misma sugerencia, también en descarga", () => {
  const p = top(10);
  const A = (deload) => ({ hoy: "2026-12-07", progresionDe: () => p, incrementoDe: () => inc,
    C: { grupoDe: () => "Pecho", bloqueProtector: () => (deload ? { esDeload: true } : null) } });
  assert.equal(sugerenciaPara(A(false), "pb", 9).consolida, true);
  const d = sugerenciaPara(A(true), "pb", 9);
  assert.deepEqual([d.peso, d.descarga, d.top], [115, true, true]);
});

import { caidaSesion } from "../../src/core/deriva.js";

test("fatiga intra-sesión con serie top: solo cuenta la caída entre back-offs", () => {
  const ses = [{ peso: 115, reps: 4 }, { peso: 105, reps: 4 }, { peso: 105, reps: 4 }];
  assert.ok(caidaSesion(ses) > 8, "sin modo top, el back-off parece una caída fuerte");
  assert.equal(caidaSesion(ses, true), 0);
  assert.ok(caidaSesion([{ peso: 115, reps: 4 }, { peso: 105, reps: 4 }, { peso: 105, reps: 3 }], true) > 0);
});

import { datosTarjeta } from "../../src/core/tarjeta.js";

test("la tarjeta no cuenta series con 0 repeticiones", () => {
  const t = datosTarjeta({ fecha: "2026-12-07", ejercicios: [{ nombre: "Press", series: [{ peso: 100, reps: 5 }, { peso: 100, reps: 0 }] }] });
  assert.equal(t.series, 1);
});
