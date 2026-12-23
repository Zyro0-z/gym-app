// Descanso real: de la hora de cada serie a la de la siguiente, sin contar lo que dura la serie.
import test from "node:test";
import assert from "node:assert/strict";
import { descansosDe } from "../../src/core/sesiones.js";
import { segundosDelDia } from "../../src/core/fechas.js";

const CAT = [{ id: "press" }, { id: "curl", unilateral: true }, { id: "plancha" }];
/** Sesión con { ejercicio: [[repeticiones, hora]…] }; el ejercicio puede repetirse con «id:2». */
const ses = (o) => ({ ejercicios: Object.entries(o).map(([id, l]) => ({ ejercicioId: id.split(":")[0], series: l.map(([reps, hora, extra]) => ({ peso: 50, reps, ...(hora ? { hora } : {}), ...extra })) })) });
const de = (o) => descansosDe(ses(o), CAT);

test("segundos del día", () => {
  assert.deepEqual(["00:00:00", "18:07:42", "23:59:59", "18:07", "", null, undefined].map(segundosDelDia), [0, 65262, 86399, null, null, null, null]);
});

test("el descanso es lo que pasa entre dos series menos lo que dura la segunda", () => {
  const r = de({ press: [[10, "18:00:00"], [10, "18:03:00"], [8, "18:06:04"]] });
  assert.deepEqual(r.ejercicios[0].tras, [150, 160, null], "180 − 30 y 184 − 24");
  assert.equal(r.ejercicios[0].media, 155);
  assert.equal(r.media, 155);
  assert.equal(r.entre, null);
});

test("por lado dura el doble, y con segundos, esos segundos", () => {
  assert.deepEqual(de({ curl: [[10, "18:00:00"], [10, "18:03:00"]] }).ejercicios[0].tras, [120, null]);
  assert.deepEqual(de({ plancha: [[0, "18:00:00", { segundos: 60 }], [0, "18:03:00", { segundos: 45 }]] }).ejercicios[0].tras, [135, null]);
});

test("pasar de un ejercicio a otro va aparte", () => {
  const r = de({ press: [[10, "18:00:00"], [10, "18:03:00"]], curl: [[10, "18:08:00"], [10, "18:10:30"]] });
  assert.deepEqual([r.media, r.entre], [120, 240], "(150 + 90) / 2 y 300 − 60");
  assert.deepEqual(r.ejercicios.map((x) => x.media), [150, 90]);
});

test("si alternas dos ejercicios, el hueco es de cambio, no de descanso", () => {
  const r = de({ press: [[10, "18:00:00"], [10, "18:04:00"]], curl: [[10, "18:02:00"], [10, "18:06:00"]] });
  assert.deepEqual([r.media, r.ejercicios.map((x) => x.media)], [null, [null, null]]);
  assert.equal(r.entre, 70, "60, 90 y 60 segundos");
});

test("de varias series marcadas seguidas solo vale la hora de la última", () => {
  const olvido = de({ press: [[10, "18:00:00"], [10, "18:06:00"], [10, "18:06:03"]] });
  assert.deepEqual(olvido.ejercicios[0], { media: 151.5, tras: [null, null, null] }, "363 − 60 en dos descansos, sin saber cuánto duró cada uno");
  const primera = de({ press: [[10, "18:03:00"], [10, "18:03:04"], [10, "18:06:04"]] });
  assert.deepEqual(primera.ejercicios[0], { media: 150, tras: [null, 150, null] });
  const todas = de({ press: [[10, "18:03:00"], [10, "18:03:02"], [10, "18:03:04"]] });
  assert.deepEqual([todas.media, todas.ejercicios[0].media], [null, null], "apuntarlo todo al final no dice nada");
  const cambio = de({ press: [[10, "18:00:00"], [10, "18:08:00"]], curl: [[10, "18:08:05"]] });
  assert.deepEqual([cambio.media, cambio.entre], [null, null], "no se sabe cuánto fue descanso y cuánto cambio");
});

test("más de diez minutos no es descanso", () => {
  const r = de({ press: [[10, "18:00:00"], [10, "18:03:00"], [10, "18:14:00"]], curl: [[10, "18:30:00"]] });
  assert.deepEqual([r.ejercicios[0].tras, r.media, r.entre], [[150, null, null], 150, null]);
  assert.equal(de({ press: [[10, "18:00:00"], [10, "18:10:30"]] }).media, 600, "diez justos, sí");
});

test("una sesión que cruza la medianoche", () => {
  const r = de({ press: [[10, "23:55:00"], [10, "23:58:00"], [10, "00:01:00"]], curl: [[10, "00:06:00"]] });
  assert.deepEqual([r.ejercicios[0].tras, r.entre], [[150, 150, null], 240]);
});

test("series sin hora, sesiones antiguas y series marcadas en otro orden", () => {
  const nada = de({ press: [[10], [10]], curl: [[10]] });
  assert.deepEqual(nada, { media: null, entre: null, ejercicios: [{ media: null, tras: [null, null] }, { media: null, tras: [null] }] });
  assert.deepEqual(descansosDe({ ejercicios: [] }, CAT), { media: null, entre: null, ejercicios: [] });
  const anadida = de({ press: [[10, "18:00:00"], [10], [10, "18:03:00"]] });
  assert.deepEqual(anadida.ejercicios[0], { media: 150, tras: [null, null, null] }, "la del medio se añadió al editar");
  const otroOrden = de({ press: [[10, "18:03:00"], [10, "18:00:00"]] });
  assert.deepEqual(otroOrden.ejercicios[0], { media: 150, tras: [null, null] });
  assert.equal(descansosDe(ses({ borrado: [[10, "18:00:00"], [10, "18:03:00"]] }), CAT).media, 150, "ejercicio que ya no está en el catálogo");
});

test("un descanso se escribe de 5 en 5 segundos", async () => {
  const { descansoTxt } = await import("../../src/ui/textos.js");
  assert.deepEqual([152, 153, 60, 12, 600].map(descansoTxt), ["2:30", "2:35", "1:00", "0:10", "10:00"]);
});
