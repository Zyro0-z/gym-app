// Entrenamiento completo de principio a fin, con recarga a mitad, y edición y borrado de la sesión.
// Uso: node e2e/entreno.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { servir, recargar } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const srv = await servir(8768);
const b = await nav.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" });
const p = await ctx.newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
const paso = (t) => console.log("·", t);
const espera = (ms = 450) => p.waitForTimeout(ms);
const estado = () => p.evaluate(() => JSON.parse(JSON.stringify(window.__gym.store.estado)));
const textoMalo = async () => { const t = await p.evaluate(() => document.body.innerText); for (const m of ["NaN", "undefined", "[object"]) assert.ok(!t.includes(m), "texto con «" + m + "»"); };
const descanso = (seg) => p.evaluate((s) => window.__gym.store.guardarAjustes((a) => { a.entreno.descanso = s; }, { analitico: false }), seg);
const pausa = () => en.capa.locator(".pausa");

await p.goto("http://127.0.0.1:8768/");
await p.waitForFunction(() => window.__gym);
await espera();

paso("instalación vacía: Hoy invita a crear una rutina");
await p.getByRole("button", { name: "Crear rutina" }).click();
await espera(600);
await p.locator(".hoja .campo-texto").fill("Torso");
await p.locator(".hoja .btn-barra.fuerte").click();
await espera(900);
assert.equal((await estado()).rutinas.length, 1);
await p.waitForFunction(() => /rutina\/torso/.test(location.hash), null, { timeout: 5000 }).catch(() => {});
assert.match(await p.evaluate(() => location.hash), /rutina\/torso/);

paso("añadir dos ejercicios nuevos a la rutina");
for (const [n, g] of [["Press banca", "Pecho"], ["Remo con barra", "Espalda"]]) {
  await p.getByText("Añadir ejercicio").click(); await espera(600);
  await p.locator(".hoja input[type=search]").fill(n); await espera(200);
  await p.getByText("Crear «" + n + "»").click(); await espera(500);
  await p.locator(".acciones-grupo button", { hasText: g }).click(); await espera(700);
}
let e = await estado();
assert.deepEqual(e.rutinas[0].ejercicios.map((x) => x.ejercicioId), ["pressbanca", "remoconbarra"]);
assert.equal(e.catalogo.find((c) => c.id === "remoconbarra").grupo, "Espalda");

paso("Hoy propone la rutina y «Empezar» abre el entreno");
await p.locator(".tabbar [data-tab=hoy]").click(); await espera();
await p.locator(".tabbar [data-tab=hoy]").click(); await espera();
assert.match(await p.locator(".hoy-portada .nombre").innerText(), /Torso/);
await p.getByRole("button", { name: "Empezar", exact: true }).click(); await espera(700);
assert.equal(await en.capa.count(), 1);
assert.equal(await en.titulo(), "Press banca");

paso("apuntar series: teclado propio con coma, marcar y cuenta atrás");
const total = await en.capa.locator(".en-serie").count();
await en.serie("60,5", "8"); await espera();
assert.match(await pausa().innerText(), /^1:(30|2\d)$/, "el descanso empieza al marcar");
assert.equal(await en.capa.locator(".en-serie.hecha").count(), 1);
assert.equal(await en.capa.locator(".en-serie.actual").count(), 1, "una sola serie resaltada");
assert.equal(await en.capa.locator(".en-serie.actual.hecha").count(), 0, "y es la siguiente sin hacer");
assert.equal((await en.filas())[1], "60,5 × 10", "la siguiente sigue con el peso que acabas de hacer");

paso("con descanso «No» no hay cuenta atrás: se ve el tiempo desde la última serie");
await descanso(0); await espera(300);
await en.serie(null, "7"); await espera(1500);
assert.match(await pausa().innerText(), /^0:0\d$/);
assert.equal(await en.capa.locator(".pausa.cuenta").count(), 0);
await descanso(90);
e = await estado();
assert.ok(e.borrador, "el borrador se guarda");
assert.equal(e.borrador.ejercicios[0].series.filter((s) => s.hecha).length, 2);

paso("minimizar, recargar y recuperar el entrenamiento");
await p.getByLabel("Minimizar").click(); await espera(600);
assert.match(await p.locator(".hoy-botones .principal").innerText(), /^Seguir · \d+:\d\d$/, "en Hoy, el botón lleva de vuelta");
await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800);
assert.match(await p.locator(".hoy-portada .meta").innerText(), new RegExp("^2 de \\d+ series$"), "sobrevive a la recarga");
await p.locator(".tabbar [data-tab=historial]").click(); await espera(500);
assert.match(await p.locator(".barra-entreno").innerText(), /Torso\s+\d+:\d\d/, "en las demás pestañas, una barra");
await p.locator(".barra-entreno").click(); await espera(700);
assert.deepEqual((await en.filas()).slice(0, 2), ["60,5 × 8", "60,5 × 7"]);
assert.equal(await en.capa.locator(".en-serie").count(), total);

paso("si iOS cierra la app a mitad, al abrirla está todo igual");
const vista = () => en.capa.evaluate((c) => [c.querySelector(".en-nombre h1").innerText, c.querySelector(".panel-serie .accion").innerText.trim(), [...c.querySelectorAll(".en-serie")].findIndex((f) => f.classList.contains("actual")),
  ...[...c.querySelectorAll(".en-v, .campos-num:not([hidden]) .n")].map((x) => x.innerText), Math.round(c.querySelector(".en-cuerpo").scrollTop)]);
const reabrir = async () => { const antes = await vista(); await recargar(p); await p.waitForFunction(() => window.__gym); await espera(800); assert.deepEqual(await vista(), antes); return antes; };
await en.fila(1).click(); await en.capa.locator(".en-cuerpo").evaluate((c) => { c.scrollTop = 1e4; }); await espera(200);
assert.equal((await reabrir())[2], 0, "corrigiendo una serie ya hecha");
await en.fila(1).click(); await en.serie(null, null); await espera();
assert.equal(await en.titulo(), "Remo con barra");
await en.irA("Press banca"); await espera();
assert.equal((await reabrir())[0], "Press banca", "mirando un ejercicio terminado");
await en.fila(3).click(); await pausa().click(); await espera(300);
assert.equal(await en.capa.locator(".en-serie.hecha").count(), 2);

paso("«Terminar» guarda y enseña el resumen; un doble toque no duplica la sesión");
await en.capa.locator(".en-cab .terminar").dblclick(); await espera(1000);
const fin = p.locator(".modal-completo.fin");
e = await estado();
assert.equal(e.sesiones.length, 1);
assert.equal(e.borrador, null);
const s = e.sesiones[0];
assert.equal(s.rutina, "Torso");
assert.deepEqual(s.ejercicios[0].series.map((x) => [x.peso, x.reps]), [[60.5, 8], [60.5, 7]]);
assert.equal(s.ejercicios.length, 1, "los ejercicios sin series hechas no se guardan");
assert.match(await fin.locator("h1").innerText(), /^908 kg$/, "la primera vez no hay récord que batir: manda el volumen");
await textoMalo();

paso("quedaban series: la flecha vuelve al entreno, sin dejar la sesión guardada");
await fin.getByRole("button", { name: "Seguir entrenando" }).click(); await espera(700);
e = await estado();
assert.deepEqual([e.sesiones.length, e.borrador.ejercicios[0].series.filter((x) => x.hecha).length], [0, 2]);
await en.terminar(); await espera(900);

paso("en el resumen se corrigen el día, el inicio y el fin");
await fin.locator(".pildora-horas").click(); await espera(500);
await p.getByLabel("Hora de inicio").fill("18:00"); await p.getByLabel("Hora de fin").fill("19:15"); await espera(200);
assert.match(await p.locator(".panel .cab").innerText(), /1 h 15/);
await p.getByRole("button", { name: "Fin, 5 minutos menos" }).click(); await espera(200);
await p.locator(".panel").getByRole("button", { name: "Guardar" }).click(); await espera(600);
e = await estado();
assert.deepEqual([e.sesiones.length, e.sesiones[0].inicio, e.sesiones[0].fin, e.sesiones[0].duracion], [1, "18:00", "19:10", 70]);
assert.match(await fin.locator(".pildora-horas").innerText(), /18:00 – 19:10\s*1 h 10/);
await fin.getByRole("button", { name: "Listo" }).click(); await espera(600);
assert.equal(await fin.count(), 0);

paso("Hoy da la rutina por hecha");
await p.locator(".tabbar [data-tab=hoy]").click(); await espera(500);
assert.match(await p.locator(".hoy-portada .meta").innerText(), /1 h 10 · 2 series/);
assert.equal(await p.getByRole("button", { name: "Ver resumen" }).count(), 1);

paso("Historial: detalle, editar y borrar");
await p.locator(".tabbar [data-tab=historial]").click(); await espera(600);
const diaHoy = await p.evaluate(() => String(+window.__gym.store.hoy().slice(8)));
await p.locator(".pestana.activa .calor button.casilla", { hasText: new RegExp("^" + diaHoy + "$") }).click(); await espera(700);
await textoMalo();
const opcion = async (n) => { await p.locator(".pestana.activa .barra-nav").getByRole("button", { name: "Opciones" }).click(); await p.getByRole("menuitem", { name: n }).click(); };
await opcion("Editar"); await espera(700);
await en.fila(2).click(); await en.serie(null, "9"); await espera(200);
await en.terminar(); await espera(900);
e = await estado();
assert.deepEqual(e.sesiones[0].ejercicios[0].series.map((x) => x.reps), [8, 9]);
assert.deepEqual([e.sesiones[0].inicio, e.sesiones[0].duracion], ["18:00", 70], "editar no toca las horas");
await opcion("Borrar"); await espera(500);
await p.locator(".alerta button", { hasText: "Borrar" }).click(); await espera(900);
assert.equal((await estado()).sesiones.length, 0);
await p.locator(".toast .toast-accion", { hasText: "Deshacer" }).click(); await espera(700);
e = await estado();
assert.equal(e.sesiones.length, 1, "Deshacer devuelve la sesión borrada");
assert.equal(e.sesiones[0].ejercicios[0].series[1].reps, 9);

paso("Ajustes: horario");
await p.evaluate(() => window.__gym.nav.ir("horario")); await espera(700);
await p.locator(".pestana.activa .celda", { hasText: "Lunes" }).click(); await espera(500);
await p.locator(".acciones-grupo button", { hasText: "Torso" }).click(); await espera(600);
assert.equal((await estado()).ajustes.horario[1], "Torso");

console.log(motor, "errores:", errores.length ? errores : "ninguno");
await b.close(); srv.close();
process.exit(errores.length ? 1 : 0);
