// Toques seguidos: el que llega a media transición se atiende, el que cae sobre una capa que se está cerrando pasa a lo de debajo y
// el segundo de un doble toque sin querer no cuenta. Uso: node e2e/toques.mjs [chromium|webkit]
import { chromium, webkit } from "playwright";
import { servir } from "../serve.mjs";
import { manejar } from "../manejo.mjs";

const motor = process.argv[2] || "chromium", nav = { chromium, webkit }[motor];
const srv = await servir(8792);
const b = await nav.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: motor === "chromium" })).newPage(), en = manejar(p);
const errores = [];
p.on("pageerror", (e) => errores.push(e.message));
p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
let fallos = 0;
const ok = (c, t) => { console.log((c ? "  ✓ " : "  ✗ ") + t); if (!c) fallos++; };
const espera = (ms = 700) => p.waitForTimeout(ms);

await p.goto("http://127.0.0.1:8792/");
await p.waitForFunction(() => window.__gym);
await p.evaluate(async () => {
  const { store } = window.__gym, ejs = ["Press banca", "Remo con barra", "Sentadilla"];
  await store.guardarCatalogo(ejs.map((nombre) => ({ id: nombre.toLowerCase().replace(/ /g, ""), nombre, grupo: "Pecho", tipo: "peso" })));
  await store.guardarRutinas(["Torso", "Pierna", "Brazo"].map((nombre) => ({ id: nombre.toLowerCase(), nombre, ejercicios: ejs.map((n) => ({ ejercicioId: n.toLowerCase().replace(/ /g, ""), series: 3 })) })));
});
await espera();

const visible = ".pestana.activa .pantalla:not([hidden]) ";
const donde = () => p.evaluate(() => window.__gym.nav.pestana + ":" + window.__gym.nav.pantalla.ruta);
const ir = (ruta) => p.evaluate((r) => window.__gym.nav.ir(r), ruta);
/** Punto de un elemento en su sitio, para tocarlo después aunque entonces aún se esté moviendo. */
const punto = async (sel) => { const c = await (typeof sel === "string" ? p.locator(sel).first() : sel).boundingBox(); return [c.x + Math.min(c.width / 2, 150), c.y + c.height / 2]; };
const celda = (titulo) => p.locator(visible + "button.celda", { hasText: titulo });
const pestana = (id) => `.tabbar [data-tab=${id}]`;
/** Toca `a` y, `ms` después, `b2`, con la transición de `a` a medias. */
const dosToques = async (a, b2, ms = 130) => { await p.touchscreen.tap(...a); await p.waitForTimeout(ms); await p.touchscreen.tap(...b2); await espera(); };
const inicio = async () => {
  await p.evaluate(async () => { const { nav: n } = window.__gym; await n.cambiarPestana("hoy"); while (n.profundidad) await new Promise((r) => { n.atras(); setTimeout(r, 450); }); });
  await espera(100);
};

console.log("· a media transición");
await dosToques(await punto(pestana("progreso")), await punto(pestana("historial")));
ok(await donde() === "historial:historial", "otra pestaña mientras entra la primera (" + await donde() + ")");
ok(await p.evaluate(() => [...document.querySelectorAll(".pestana")].every((e) => !e.inert && !e.style.transform && !e.classList.contains("deslizando"))), "no quedan pestañas a medias");
await inicio();
const [, y] = await punto(p.getByRole("button", { name: "Empezar" }));
await dosToques(await punto(pestana("progreso")), [40, y], 50);
ok(await donde() === "progreso:progreso" && await en.capa.count() === 0, "la pestaña que sale ya no se puede tocar (" + await donde() + ")");

await inicio();
await dosToques(await punto(".btn-barra.ajustes"), await punto(pestana("progreso")));
ok(await donde() === "progreso:progreso", "una pestaña mientras se abre una pantalla (" + await donde() + ")");

await inicio();
await ir("ajustes"); await espera();
const [horario, ejercicios] = [await punto(celda("Horario semanal")), await punto(celda("Ejercicios"))];
await ir("rutinas"); await espera();
await dosToques(await punto(visible + ".btn-atras"), horario);
ok(await donde() === "hoy:horario", "una fila de la pantalla a la que vuelves (" + await donde() + ")");
await p.evaluate(() => window.__gym.nav.atras()); await espera();
ok(await donde() === "hoy:ajustes", "y la pila queda en orden (" + await donde() + ")");
await dosToques(horario, ejercicios, 0);
ok(await donde() === "hoy:horario", "la pantalla que se tapa no se puede tocar (" + await donde() + ")");
const atras = await punto(visible + ".btn-atras");
await inicio(); await ir("ajustes"); await espera();
await dosToques(horario, atras, 230);
ok(await donde() === "hoy:ajustes", "atrás mientras se abre (" + await donde() + ")");

await inicio();
await p.evaluate(async () => {
  const app = document.getElementById("app"), pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const ev = (tipo, x) => app.querySelector(".pestana.activa .scroll").dispatchEvent(new PointerEvent(tipo, { pointerId: 9, pointerType: "touch", isPrimary: true, bubbles: true, clientX: x, clientY: 300 }));
  for (let k = 0; k < 2; k++) { ev("pointerdown", 330); for (const x of [310, 270, 210, 140, 90]) { await pausa(16); ev("pointermove", x); } ev("pointerup", 90); await pausa(50); }
});
await espera();
ok(await donde() === "historial:historial", "dos deslizamientos seguidos pasan dos pestañas (" + await donde() + ")");

await inicio(); await ir("ejercicios"); await espera(); await ir("ejercicioCat/sentadilla"); await espera();
await celda("Nombre").click(); await espera();
await p.locator(".hoja .campo-texto").fill("Sentadilla frontal"); await p.locator(".hoja .btn-barra.fuerte").click(); await espera();
await p.locator(".alerta button", { hasText: "Cambiar" }).click(); await espera(1200);
ok(await donde() === "hoy:ejercicioCat/sentadillafrontal" && await p.evaluate(() => window.__gym.nav.profundidad) === 2, "al cambiar el nombre de un ejercicio se abre con el nuevo (" + await donde() + ")");

console.log("· capas que se cierran");
await inicio();
const progreso = await punto(pestana("progreso"));
p.evaluate(() => window.__gym.confirmar("¿Seguro?", "")); await espera(400);
await dosToques(await punto(".alerta button"), progreso, 60);
ok(await donde() === "progreso:progreso", "un aviso (" + await donde() + ")");
await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera();
const hecha = await punto(en.capa.locator(".panel-serie .accion")), hechas = () => p.evaluate(() => window.__gym.store.estado.borrador.ejercicios.flatMap((e) => e.series).filter((s) => s.hecha).length);
await en.serie("60", "8"); await espera(300);
await en.capa.getByRole("button", { name: /^Cambiar el rango/ }).click(); await espera();
await dosToques([195, 40], hecha, 60);
ok(await hechas() === 2, "un panel (" + await hechas() + ")");
await en.capa.locator(".en-mas").last().click(); await espera();
await dosToques(await punto(".hoja .btn-barra"), hecha, 60);
ok(await hechas() === 3, "una hoja (" + await hechas() + ")");
await p.evaluate(() => { window.__gym.nav.cambiarPestana("hoy"); });
await dosToques(await punto(en.capa.getByRole("button", { name: "Minimizar" })), progreso, 150);
ok(await donde() === "progreso:progreso" && await en.capa.count() === 0, "el entreno (" + await donde() + ")");
await p.evaluate(() => window.__gym.entreno.descartar()); await espera(300);

console.log("· doble toque en el mismo sitio");
/** Dos toques en `a` separados unos 150 ms. Si el ordenador va tan justo que pasan 250, ya no es un doble toque: se repite. */
const doble = async (preparar) => {
  for (let i = 0; i < 6; i++) {
    const a = await preparar();
    await p.evaluate(() => { window.__clics = []; addEventListener("click", (e) => { if (e.isTrusted) window.__clics.push(e.timeStamp); }, { capture: true, signal: (window.__fin = new AbortController()).signal }); });
    await dosToques(a, a, 140);
    const [t0, t1] = await p.evaluate(() => { window.__fin.abort(); return window.__clics; });
    if (t1 - t0 < 250) return;
  }
  throw new Error("no hay manera de tocar dos veces en 250 ms");
};
let tocado;
await doble(async () => { await inicio(); await ir("ajustes"); await espera(); return tocado = await punto(celda("Rutinas")); });
ok(await donde() === "hoy:rutinas", "abre una pantalla y no lo que sale debajo (" + await donde() + ")");
ok(await p.evaluate(([x, y]) => !!document.elementFromPoint(x, y).closest("button.celda"), tocado), "aunque debajo del dedo haya otra fila");
await doble(async () => { await inicio(); await ir("ajustes"); await espera(); await ir("rutinas"); await espera(); return punto(visible + ".btn-atras"); });
ok(await donde() === "hoy:ajustes", "atrás vuelve una pantalla (" + await donde() + ")");
await doble(async () => { await inicio(); await p.evaluate(() => window.__gym.entreno.descartar()); await p.evaluate(() => window.__gym.entreno.empezar("Torso")); await espera(); await en.serie("60", "8"); await espera(200); return punto(en.capa.locator(".en-cab .terminar")); });
ok(await p.locator(".modal-completo.fin").count() === 1, "terminar deja el resumen a la vista");
await p.getByRole("button", { name: "Listo" }).click(); await espera();

ok(errores.length === 0, "sin errores de consola " + errores.join("|"));
await b.close(); srv.close();
process.exit(fallos ? 1 : 0);
