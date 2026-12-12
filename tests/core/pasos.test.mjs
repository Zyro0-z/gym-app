// Pasos de hoy (salud/pasos.json, lo escribe un Atajo de iOS): validación y lectura con el puente.
import test from "node:test";
import assert from "node:assert/strict";
import { leerNumeroPasos, validarPasos, pasosDe } from "../../src/core/pasos.js";
import { crearCliente } from "../../src/data/puente.js";

test("leerNumeroPasos: número o texto con o sin separador de miles", () => {
  for (const [v, n] of [[8432, 8432], [8432.6, 8433], ["8432", 8432], ["8.432", 8432], ["8 432", 8432], ["8432,0", 8432], ["1.234.567", null], ["", null], [-1, null], ["x", null], [null, null]])
    assert.equal(leerNumeroPasos(v), n, String(v));
});

test("validarPasos y pasosDe: solo cuenta el dato de hoy", () => {
  const d = validarPasos('{"fecha":"2026-12-12","pasos":"8.432"}');
  assert.deepEqual(d, { fecha: "2026-12-12", pasos: 8432 });
  assert.equal(pasosDe(d, "2026-12-12"), 8432);
  assert.equal(pasosDe(d, "2026-12-13"), null);
  assert.equal(validarPasos("{"), null);
  assert.equal(validarPasos({ fecha: "12/12/2026", pasos: 3 }), null);
});

test("cliente.leer: decodifica el contenido (UTF-8) y devuelve null con 404", async () => {
  const texto = '{"fecha":"2026-12-12","pasos":8432,"nota":"ñ"}';
  const b64 = Buffer.from(texto).toString("base64");
  let pedido = "";
  const c = crearCliente({ fetchFn: async (u) => { pedido = u; return { status: 200, ok: true, json: async () => ({ content: b64.slice(0, 20) + "\n" + b64.slice(20) }) }; } });
  assert.equal(await c.leer("tok_PRUEBA_123", "salud/pasos.json"), texto);
  assert.match(pedido, /dashboard-data\/contents\/salud\/pasos\.json$/);
  const c404 = crearCliente({ fetchFn: async () => ({ status: 404, ok: false, json: async () => ({}) }) });
  assert.equal(await c404.leer("tok_PRUEBA_123", "salud/pasos.json"), null);
});
