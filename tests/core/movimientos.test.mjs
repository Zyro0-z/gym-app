// Animaciones de los ejercicios: cada una del mapa existe (con su primer cuadro), no sobra ninguna y es de un ejercicio de verdad.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { movimientoDe } from "../../src/core/movimientos.js";
import { matrizColor } from "../../src/ui/movimiento.js";

const raiz = new URL("../../", import.meta.url);
const ids = readFileSync(new URL("tools/movimientos/ejercicios.txt", raiz), "utf8").trim().split("\n").map((l) => l.split(" ")[0]);

test("los ficheros de assets/mov/ son los del mapa, ni más ni menos", () => {
  const usados = new Set(ids.map((id) => { const m = movimientoDe(id); assert.ok(m, id); return m.fichero; }));
  assert.deepEqual(readdirSync(new URL("assets/mov/", raiz)).sort(), [...usados].flatMap((f) => [f + "-0.webp", f + ".webp"]).sort());
});

test("un ejercicio sin animación, o con nombre de propiedad de objeto, no tiene", () => {
  for (const id of ["prensadepiernasunilateral", "constructor", "", undefined]) assert.equal(movimientoDe(id), null);
});

test("el filtro lleva el rojo al color principal, el naranja al secundario y no toca los grises", () => {
  const p = [.14, .41, .88], q = [.31, .64, 1], m = matrizColor(p, q).split(" ").map(Number);
  const pasa = (c) => [0, 1, 2].map((i) => c.reduce((t, x, j) => t + x * m[i * 5 + j], 0));
  const cerca = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < .01, a + " ≠ " + b));
  cerca(pasa([.596, .616, .635]), [.596, .616, .635]);
  cerca(pasa([.69, .275, .243]), p.map((x) => x * .69 / .86));
  cerca(pasa([.655, .463, .337]), q.map((x) => x * .655 / .86));
});
