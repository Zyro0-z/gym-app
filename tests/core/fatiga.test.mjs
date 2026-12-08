import test from "node:test";
import assert from "node:assert/strict";
import { fatigaEjercicio, avisoDescarga } from "../../src/core/fatiga.js";

const ses = (dia, peso, rpe = 9) => ({ dia, series: [{ peso, reps: 4, rpe }] });
const dias = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"];
const ej = (pesos, extra = {}) => Object.assign({ k: "pb", nombre: "Press banca", grupo: "Pecho", hist: pesos.map((p, i) => ses(dias[i], p)) }, extra);

test("dos sesiones seguidas por debajo de lo habitual: fatiga", () => {
  const f = fatigaEjercicio(ej([115, 115, 115, 115, 110, 107.5]));
  assert.ok(f && f.caida > 4);
});

test("una mala sesión aislada, o pocas sesiones, no es fatiga", () => {
  assert.equal(fatigaEjercicio(ej([115, 115, 115, 115, 115, 107.5])), null);
  assert.equal(fatigaEjercicio(ej([115, 115, 110, 107.5])), null);
  assert.equal(fatigaEjercicio(ej([115, 115, 115, 115, 114, 114])), null, "dentro del margen");
});

const C = (bloques = [], top = true) => ({ bloques, bloqueProtector: () => null, objetivos: new Map([["pb", { top }]]) });

test("aviso: con serie top fatigada; no durante ni justo después de una descarga", () => {
  const e = ej([115, 115, 115, 115, 110, 107.5]);
  assert.ok(avisoDescarga(C(), [e], "2026-12-08"));
  assert.equal(avisoDescarga(C([], false), [e], "2026-12-08"), null, "un solo ejercicio sin serie top no basta");
  assert.equal(avisoDescarga(C([{ esDeload: true, inicio: "2026-11-20", fin: "2026-11-26" }]), [e], "2026-12-08"), null);
  assert.equal(avisoDescarga(C(), [e], "2026-12-30"), null, "ejercicio sin entrenar hace más de 14 días");
});
