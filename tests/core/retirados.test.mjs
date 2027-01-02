import test from "node:test";
import assert from "node:assert/strict";
import { RETIRADOS, catalogoSinRetirados } from "../../src/core/retirados.js";
import { CATALOGO_BASE } from "../../src/core/musculos.js";
import { canon } from "../../src/core/nombres.js";

const ej = (nombre) => ({ id: canon(nombre), nombre });
const estado = (x) => ({ sesiones: [], rutinas: [], molestias: [], borrador: null, catalogo: [...RETIRADOS, "Press banca", "Mío"].map(ej), ...x });

test("los 34 retirados ya no están en el catálogo base", () => {
  assert.equal(new Set(RETIRADOS.map(canon)).size, 34);
  assert.deepEqual(CATALOGO_BASE.filter((c) => RETIRADOS.some((n) => canon(n) === c.id)), []);
});

test("sin uso se van todos y el resto se queda", () => {
  assert.deepEqual(catalogoSinRetirados(estado()).map((c) => c.nombre), ["Press banca", "Mío"]);
});

test("se quedan los que tienen sesión, rutina, molestia o entreno en curso", () => {
  const r = catalogoSinRetirados(estado({
    sesiones: [{ ejercicios: [{ ejercicioId: "otro", nombre: "Remo Pendlay" }] }], rutinas: [{ ejercicios: [{ ejercicioId: "pressjm" }] }],
    molestias: [{ ejercicioId: "buenosdias" }, { ejercicioId: null }], borrador: { ejercicios: [{ ejercicioId: "stepup", nombre: "Step-up" }] },
  }));
  assert.deepEqual(r.map((c) => c.id).sort(), ["buenosdias", "mio", "pressbanca", "pressjm", "remopendlay", "stepup"]);
});
