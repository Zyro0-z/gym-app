// Imágenes de los ejercicios: cada una tiene sus dos ficheros, no sobra ninguno y no pesan de más.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { conImagen, tieneImagen } from "../../src/core/imagenes.js";

const carpeta = new URL("../../assets/ejercicios/", import.meta.url);

test("los ficheros de assets/ejercicios/ son los de la lista, ni más ni menos", () => {
  assert.deepEqual(readdirSync(carpeta).sort(), conImagen().flatMap((id) => [id + "-mini.webp", id + ".webp"]).sort());
});

test("ninguna pesa más de 150 KB", () => {
  for (const f of readdirSync(carpeta)) assert.ok(statSync(new URL(f, carpeta)).size < 150 * 1024, f);
});

test("un ejercicio sin imagen no la tiene", () => {
  for (const id of ["prensadepiernasunilateral", "constructor", "", undefined]) assert.equal(tieneImagen(id), false);
});
