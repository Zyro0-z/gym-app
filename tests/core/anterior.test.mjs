import test from "node:test";
import assert from "node:assert/strict";
import { alinearAnteriores } from "../../src/core/sesiones.js";

const S = (peso, reps, tipo = "normal") => ({ peso, reps, tipo });
const pasada = [S(45, 6, "calentamiento"), S(75, 6, "calentamiento"), S(97.5, 3, "calentamiento"), S(115, 3), S(110, 4), S(110, 4)];

test("las series de trabajo se comparan con las de trabajo, no con los calentamientos", () => {
  const r = alinearAnteriores([S("", ""), S("", ""), S("", "")], pasada);
  assert.deepEqual(r.map((x) => x.peso), [115, 110, 110]);
});

test("calentamientos con calentamientos y trabajo con trabajo, en orden", () => {
  const r = alinearAnteriores([S("", "", "calentamiento"), S("", ""), S("", "", "calentamiento"), S("", "")], pasada);
  assert.deepEqual(r.map((x) => x.peso), [45, 115, 75, 110]);
});

test("sin pareja queda null", () => {
  assert.deepEqual(alinearAnteriores([S("", "", "calentamiento"), S("", ""), S("", "")], [S(100, 5)]), [null, S(100, 5), null]);
  assert.deepEqual(alinearAnteriores([S("", "")], null), [null]);
});
