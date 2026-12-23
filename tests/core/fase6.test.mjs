// Lógica pura de la tarjeta de instalación, la escala del mapa corporal y las gráficas.
import test from "node:test";
import assert from "node:assert/strict";
import { debeMostrarse, esIOS } from "../../src/ui/instalar.js";
import { nivelDe } from "../../src/ui/cuerpo.js";
import { describirSerie, rotulos } from "../../src/ui/graficas.js";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const base = { ua: IPHONE, plataforma: "iPhone", toques: 5, standalone: false, modoStandalone: false, visto: false };

test("instalar: solo en Safari de iOS, sin instalar y sin haberla cerrado", () => {
  assert.equal(debeMostrarse(base), true);
  assert.equal(debeMostrarse({ ...base, standalone: true }), false, "instalada (navigator.standalone)");
  assert.equal(debeMostrarse({ ...base, modoStandalone: true }), false, "instalada (display-mode)");
  assert.equal(debeMostrarse({ ...base, visto: true }), false, "ya cerrada");
  assert.equal(debeMostrarse({ ...base, ua: IPHONE.replace("Version/18.1", "CriOS/130.0") }), false, "Chrome en iOS");
  assert.equal(debeMostrarse({ ...base, ua: "Mozilla/5.0 (X11; Linux x86_64) Chrome/130", plataforma: "Linux x86_64", toques: 0 }), false, "escritorio");
  assert.equal(esIOS({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", plataforma: "MacIntel", toques: 5 }), true, "iPad que se presenta como Mac");
  assert.equal(esIOS({ ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605", plataforma: "MacIntel", toques: 0 }), false, "Mac de verdad");
});

test("mapa corporal: niveles 0-4 según el mayor", () => {
  assert.equal(nivelDe(0, 40), 0); assert.equal(nivelDe(null, 40), 0); assert.equal(nivelDe(5, 0), 0);
  assert.equal(nivelDe(1, 40), 1); assert.equal(nivelDe(10, 40), 1); assert.equal(nivelDe(11, 40), 2); assert.equal(nivelDe(40, 40), 4);
});

test("gráficas: las cifras que no caben no se pisan y manda la prioridad", () => {
  assert.deepEqual([...rotulos([0, 20, 40, 60, 80], [4, 2, 0, 3, 1], 40)], [4, 2, 0]);
  assert.deepEqual([...rotulos([0, 100, 200], [2, 1, 0], 46)], [2, 1, 0], "si caben, todas");
  assert.deepEqual([...rotulos([], [], 46)], []);
});

test("gráficas: resumen textual con extremos, último y tendencia", () => {
  const f = (v) => v + " kg", n = (i) => "S" + (i + 1);
  assert.equal(describirSerie([], f), "Sin datos.");
  assert.equal(describirSerie([null, 5], f, n), "Un dato: 5 kg (S2).");
  assert.equal(describirSerie([10, 12, 20, 22], f, n), "Mínimo 10 kg (S1); máximo 22 kg (S4); último 22 kg (S4). Tendencia al alza.");
  assert.match(describirSerie([20, 20, 20.1, 20], f), /Tendencia estable\.$/);
  assert.match(describirSerie([30, 28, 10, 9], f), /Tendencia a la baja\.$/);
  assert.doesNotMatch(describirSerie([0, 0, 5, 6], f), /NaN|Infinity|Tendencia/);
});
