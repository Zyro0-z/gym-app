// Aro de «Esta semana»: cada grupo cuenta hasta su mínimo.
import test from "node:test";
import assert from "node:assert/strict";
import { avanceSemana } from "../../src/core/semanal.js";

const L = [{ grupo: "Pecho", hechas: 12, min: 10 }, { grupo: "Espalda", hechas: 9, min: 12 }, { grupo: "Pierna", hechas: 0, min: 10 }];

test("lo que sobra en un grupo no tapa lo que falta en otro", () => {
  assert.deepEqual(avanceSemana(L), { hechas: 19, objetivo: 32, suma: 0 });
});

test("la sesión de hoy suma solo lo que acerca a algún objetivo", () => {
  assert.equal(avanceSemana(L, [{ grupo: "espalda", series: 8 }, { grupo: "Pecho", series: 3 }, { grupo: "Cardio", series: 5 }]).suma, 3);
  assert.equal(avanceSemana(L, [{ grupo: "Pierna", series: 6 }, { grupo: "Pierna", series: 6 }]).suma, 10, "varios ejercicios del mismo grupo se juntan antes del tope");
  assert.deepEqual(avanceSemana([]), { hechas: 0, objetivo: 0, suma: 0 });
});
