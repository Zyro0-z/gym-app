import test from "node:test";
import assert from "node:assert/strict";
import { ruidoE1rm, prPorRango, rangoDe } from "../../src/core/prescripcion.js";

test("ruido del e1RM: necesita 5 sesiones y mide la dispersión sobre la tendencia", () => {
  assert.equal(ruidoE1rm([{ mejorRM: 100 }, { mejorRM: 101 }]), null);
  const lineal = ruidoE1rm([100, 102, 104, 106, 108].map((v) => ({ mejorRM: v })));
  assert.equal(lineal.sd, 0);
  const ruidoso = ruidoE1rm([100, 106, 99, 107, 100, 108].map((v) => ({ mejorRM: v })));
  assert.ok(ruidoso.sd > 2 && ruidoso.pct > 2);
});

test("mejor serie de cada rango de repeticiones", () => {
  const sesion = (dia, series) => ({ dia, series, mejorRM: 0 });
  const e = { hist: [sesion("2026-11-01", [{ peso: 100, reps: 5 }, { peso: 90, reps: 8 }]), sesion("2026-11-08", [{ peso: 102.5, reps: 4 }, { peso: 90, reps: 9 }])] };
  assert.deepEqual(prPorRango(e).map((x) => [x.rango.id, x.peso, x.dia]), [["4-5", 102.5, "2026-11-08"], ["6-8", 90, "2026-11-01"], ["9-12", 90, "2026-11-08"]]);
  assert.equal(rangoDe(5).id, "4-5");
  assert.equal(rangoDe(30).id, "13+");
  assert.deepEqual(prPorRango({ hist: [] }), []);
});

test("epley no da saltos entre 1 y 2 repeticiones", async () => {
  const { epley } = await import("../../src/core/sesiones.js");
  assert.equal(epley(100, 1), 100);
  assert.ok(Math.abs(epley(100, 1.5) - 103.333333) < 1e-4);
  assert.ok(Math.abs(epley(100, 2) - 106.666667) < 1e-4);
  assert.ok(epley(100, 1.999) < epley(100, 2) && epley(100, 1.001) > 100);
});
