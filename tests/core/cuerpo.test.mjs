// Mapa corporal: cada músculo del catálogo tiene región, la portada recorta la mitad que trabaja y las regiones antiguas se migran.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MUSCULOS } from "../../src/core/musculos.js";
import { encaja } from "../../src/ui/cuerpo.js";
import { zonaDe } from "../../src/ui/portada.js";
import { migrarRegiones, REGIONES_BASE, completarAjustes } from "../../src/data/modelo.js";

const svg = readFileSync(new URL("../../assets/cuerpo-muscular.svg", import.meta.url), "utf8");
const regiones = [...svg.matchAll(/<path id="m-([a-z-]+?)-([icd])-(\d+)" data-v="([fe])"/g)].map((m) => ({ musculo: m[1], lado: m[2], v: m[4], id: m[1] + "-" + m[2] + "-" + m[3] }));

test("ids de región únicos y todos los músculos tienen alguna", () => {
  assert.equal(new Set(regiones.map((r) => r.id)).size, regiones.length);
  const con = new Set(regiones.map((r) => r.musculo));
  for (const m of MUSCULOS) assert.ok(con.has(m.id), "sin región: " + m.id);
  for (const m of con) assert.ok(MUSCULOS.some((x) => x.id === m), "región de un músculo desconocido: " + m);
});

test("la portada enseña la mitad del cuerpo con más series", () => {
  assert.equal(zonaDe({ dorsal: 7, biceps: 6, erectores: 2 }), "tronco");
  assert.equal(zonaDe({ "recto-femoral": 4, vastos: 4, "gluteo-mayor": 2, "recto-abdominal": 3 }), "piernas");
  assert.equal(zonaDe({ dorsal: 5, vastos: 5 }), "tronco", "a partes iguales, el tronco");
  assert.equal(zonaDe({}), "tronco");
});

test("el mapa trae las dos figuras y el recorte de las piernas que usa la portada", () => {
  assert.equal((svg.match(/<image /g) || []).length, 2);
  assert.match(svg, /id="solo-piernas"/);
  for (const [, ruta] of svg.matchAll(/<image [^>]*href="([^"]+)"/g)) assert.ok(readFileSync(new URL("../../" + ruta, import.meta.url)).length > 1000, ruta);
});

test("los grupos base y el patrón «músculo-*» encajan con las regiones, sin cruces entre músculos", () => {
  const ids = regiones.map((r) => r.id);
  for (const [g, tokens] of Object.entries(REGIONES_BASE)) assert.ok(ids.some((id) => tokens.some((t) => encaja(id, t))), "grupo sin regiones: " + g);
  for (const m of MUSCULOS) assert.ok(ids.filter((id) => encaja(id, m.id + "-*")).every((id) => regiones.find((r) => r.id === id).musculo === m.id), m.id);
});

test("migrarRegiones: diagrama antiguo → músculos; lo nuevo no cambia", () => {
  assert.deepEqual(migrarRegiones(["chest-*"]), ["pecho-*"]);
  assert.deepEqual(migrarRegiones(["lats-*", "traps-*"]), ["dorsal-*", "redondo-*", "trapecio-*", "romboides-*"]);
  assert.deepEqual(migrarRegiones(["quads-*", "hip-flexor-*", "knee-*"]), ["recto-femoral-*", "vastos-*"]);
  assert.deepEqual(migrarRegiones(["biceps-*"]), ["biceps-*", "braquial-*"]);
  assert.deepEqual(migrarRegiones(["triceps-long-left", "triceps-lateral-right"]), ["triceps-largo-*", "triceps-lateral-medial-*"]);
  assert.deepEqual(migrarRegiones(["triceps-largo-*", "pecho-clavicular-*"]), ["triceps-largo-*", "pecho-clavicular-*"]);
  assert.deepEqual(migrarRegiones([]), []);
  const a = completarAjustes({ grupos: [{ nombre: "Pecho", color: null, regiones: ["chest-*"] }] });
  assert.deepEqual(a.grupos[0].regiones, ["pecho-*"]);
  assert.deepEqual(completarAjustes(completarAjustes({ grupos: a.grupos })).grupos, a.grupos);
});

test("el mapa es simétrico: cada músculo de cada cara tiene región a la izquierda y a la derecha", () => {
  const lados = new Map();
  for (const r of regiones) { const k = r.musculo + "|" + r.v; lados.set(k, (lados.get(k) || new Set()).add(r.lado)); }
  for (const [k, l] of lados) assert.deepEqual([...l].sort(), ["d", "i"], k);
});
