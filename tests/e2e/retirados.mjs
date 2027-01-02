// Ejercicios retirados: desaparecen una sola vez del catálogo guardado, sin tocar los que tienen historial. Uso: node e2e/retirados.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir } from "../serve.mjs";

const PUERTO = 8847, motor = process.argv[2] || "chromium";
const srv = await servir(PUERTO);
const nav = await { chromium, webkit }[motor].launch();
const p = await nav.newPage();
const abrir = async () => { await p.goto(`http://127.0.0.1:${PUERTO}/`); await p.waitForFunction(() => window.__gym && window.__gym.store.estado); };
const ids = () => p.evaluate(() => window.__gym.store.estado.catalogo.map((c) => c.id).sort().join());
await abrir();
await p.evaluate(async () => {
  const s = window.__gym.store, ej = (id, nombre) => ({ id, nombre, grupo: "Espalda", unilateral: false, tipoAncla: "peso", musculos: { p: ["dorsal"], s: [] } });
  await s.guardarCatalogo([ej("pressjm", "Press JM"), ej("remopendlay", "Remo Pendlay"), ej("remoconbarra", "Remo con barra")]);
  await s.guardarSesion({ id: "s1", rutina: null, fecha: "2026-12-01", ejercicios: [{ ejercicioId: "remopendlay", nombre: "Remo Pendlay", tipo: "peso", series: [{ peso: 60, reps: 8, tipo: "normal", hecha: true }] }] });
  await s.guardarAjustes((a) => { delete a.retirados; });      // como el iPhone antes de actualizar
});
const sesiones = await p.evaluate(() => JSON.stringify(window.__gym.store.estado.sesiones));
await abrir();
assert.equal(await ids(), "remoconbarra,remopendlay", "se va el que no se usa y se queda el que tiene historial");
assert.equal(await p.evaluate(() => JSON.stringify(window.__gym.store.estado.sesiones)), sesiones, "el historial no cambia");
await p.evaluate(async () => { const s = window.__gym.store; await s.guardarCatalogo([...s.estado.catalogo, { id: "pressjm", nombre: "Press JM", grupo: "Tríceps" }]); });
await abrir();
assert.equal(await ids(), "pressjm,remoconbarra,remopendlay", "creado después a mano, se queda");
console.log("  ✓ retirados");
await nav.close(); srv.close();
