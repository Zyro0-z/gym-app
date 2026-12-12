// Gestos como en el Dashboard, con toques REALES (CDP): píldora de cristal en la tab bar, segmentado arrastrable, fila
// deslizable que empieza sobre el título y hoja que se cierra arrastrando desde el cuerpo. Uso: node e2e/gestos.mjs [chromium]
import { chromium } from "playwright";
import { servir } from "../serve.mjs";

const srv = await servir(8779);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errores = [];
p.on("pageerror", (e) => errores.push(e.message)); p.on("console", (m) => m.type() === "error" && errores.push(m.text()));
let fallos = 0;
const ok = (c, t) => { console.log((c ? "  ✓ " : "  ✗ ") + t); if (!c) fallos++; };
const cdp = await ctx.newCDPSession(p);
const T = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
/** Arrastra de `de` a `a` en `pasos`; `sonda` se evalúa antes de soltar. */
const arrastra = async (de, a, { pasos = 10, sonda = null, espera = 700 } = {}) => {
  await T("touchStart", de[0], de[1]);
  for (let i = 1; i <= pasos; i++) { await T("touchMove", de[0] + ((a[0] - de[0]) * i) / pasos, de[1] + ((a[1] - de[1]) * i) / pasos); await p.waitForTimeout(16); }
  const r = sonda ? await sonda() : null;
  await T("touchEnd");
  await p.waitForTimeout(espera);
  return r;
};
/** Lo que la píldora sobresale por la derecha de su contenedor (px) con el dedo pasado del borde derecho. */
const sobresale = (cont, pil) => p.evaluate(([c, q]) => { const r = document.querySelector(c).getBoundingClientRect(), s = document.querySelector(q).getBoundingClientRect(); return Math.round(s.right - r.right); }, [cont, pil]);
const centro = async (sel) => { const r = await p.locator(sel).first().boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };

await p.goto("http://127.0.0.1:8779/");
await p.waitForFunction(() => window.__gym);
await p.waitForTimeout(500);

// ── tab bar ──
const pildora = () => p.evaluate(() => { const t = document.querySelector(".tabbar"), b = t.querySelector("[aria-selected=true]");
  return { on: t.dataset.pill, x: +t.style.getPropertyValue("--pill-x"), w: +t.style.getPropertyValue("--pill-w"), bx: b.offsetLeft, bw: b.offsetWidth }; });
const m0 = await pildora();
ok(m0.on === "on" && m0.x === m0.bx && m0.w === m0.bw, "la píldora está medida sobre la pestaña activa " + JSON.stringify(m0));
const hoyC = await centro(".tabbar [data-tab=hoy]");
const vivo = await arrastra(hoyC, [hoyC[0] + 150, hoyC[1]], { sonda: () => p.evaluate(() => { const t = document.querySelector(".tabbar");
  const r = t.getBoundingClientRect(); return { arrastre: t.hasAttribute("data-arrastre"), centro: r.left + t.clientLeft + +t.style.getPropertyValue("--pill-x") + +t.style.getPropertyValue("--pill-w") / 2, previo: t.querySelector(".previo")?.dataset.tab, brillo: t.dataset.glassTouch }; }) });
ok(vivo.arrastre && Math.abs(vivo.centro - (hoyC[0] + 150)) < 6, "al arrastrarla, la píldora va bajo el dedo " + JSON.stringify(vivo));
ok(vivo.brillo === "true", "y el cristal se enciende bajo el dedo");
ok(await p.evaluate(() => window.__gym.nav.pestana) === vivo.previo, "al soltar se abre la pestaña bajo la píldora (" + vivo.previo + ")");
const m1 = await pildora();
ok(m1.x === m1.bx && !(await p.evaluate(() => document.querySelector(".tabbar").hasAttribute("data-glass-touch"))), "y la píldora se asienta en ella y el brillo se apaga");
await p.locator(".tabbar [data-tab=hoy]").click(); await p.waitForTimeout(700);
ok((await pildora()).x === (await pildora()).bx, "un toque mueve la píldora a la pestaña tocada");
await arrastra([320, 300], [60, 300]);
const m2 = await pildora();
ok(await p.evaluate(() => window.__gym.nav.pestana) === "progreso" && m2.x === m2.bx, "deslizar la pantalla también lleva la píldora");

const hiC = await centro(".tabbar [data-tab=historial]");
const fuera = await arrastra(hiC, [389, hiC[1]], { sonda: () => sobresale(".tabbar", ".tabbar .pildora-tab") });
ok(fuera <= 1, "arrastrada hasta el borde derecho, la píldora no se sale de la tab bar (" + fuera + " px)");

// ── guía: segmentado, fila y hoja ──
await p.locator(".tabbar [data-tab=ajustes]").click(); await p.waitForTimeout(700);
await p.evaluate(() => window.__gym.nav.ir("guia")); await p.waitForTimeout(800);
const seg = p.locator(".pestana.activa .pantalla:last-child .segmentado[aria-label=Periodo]");
await seg.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
const sb = await seg.boundingBox();
const marcado = () => seg.locator("[aria-checked=true]").innerText();
const s0 = await marcado();
await arrastra([sb.x + sb.width * 0.125, sb.y + sb.height / 2], [sb.x + sb.width * 0.62, sb.y + sb.height / 2]);
ok(s0 === "1M" && (await marcado()) === "6M", "arrastrar la píldora del segmentado de 1M a 6M la elige (" + s0 + " → " + (await marcado()) + ")");
ok(await p.evaluate(() => window.__gym.nav.profundidad) === 1, "y no desliza de pantalla");
const sb2 = await seg.boundingBox();
const segFuera = await arrastra([sb2.x + sb2.width * 0.125, sb2.y + sb2.height / 2], [389, sb2.y + sb2.height / 2], { sonda: () => seg.evaluate((s) => Math.round(s.querySelector(".pildora").getBoundingClientRect().right - s.getBoundingClientRect().right)) });
ok(segFuera <= 1, "ni la del segmentado al llevarla al final (" + segFuera + " px)");

const fila = p.locator(".celda-desliza").first();
await fila.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
const fb = await fila.boundingBox();
const y = fb.y + fb.height / 2, x0 = fb.x + 120;   // sobre el título
const enVivo = await arrastra([x0, y], [x0 - 70, y], { pasos: 6, sonda: () => fila.locator(".celda").evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m41) });
ok(enVivo < -50, "la fila sigue al dedo aunque el toque empiece sobre el título (" + enVivo + ")");
ok(await fila.evaluate((e) => e.classList.contains("desplazada")), "y se queda abierta mostrando Borrar");
await p.locator(".celda-desliza .borrar button").first().click(); await p.waitForTimeout(400);
ok(await p.locator(".toast.visible").count() === 1, "Borrar ejecuta la acción");

await p.getByText("Hoja grande").scrollIntoViewIfNeeded();
await p.getByText("Hoja grande").click(); await p.waitForTimeout(700);
ok(await p.locator(".hoja").count() === 1, "abre la hoja");
const hb = await p.locator(".hoja-cuerpo").boundingBox();
await arrastra([hb.x + hb.width / 2, hb.y + 140], [hb.x + hb.width / 2, hb.y + 400], { pasos: 12 });
const tras = await p.locator(".hoja").count();
if (tras) { const r = await p.getByText("Descartar cambios").count(); if (r) await p.getByText("Descartar cambios").click(); await p.waitForTimeout(600); }
ok(tras === 0, "arrastrar hacia abajo desde el cuerpo cierra la hoja");
await p.getByText("Hoja grande").click(); await p.waitForTimeout(700);
await arrastra([hb.x + hb.width / 2, hb.y + 300], [hb.x + hb.width / 2, hb.y + 120], { pasos: 10 });
ok(await p.locator(".hoja").count() === 1, "arrastrar hacia arriba desde el cuerpo no la cierra (es scroll)");

ok(errores.length === 0, "sin errores de consola " + errores.join("|"));
await b.close(); srv.close();
if (fallos) { console.log(fallos + " fallos"); process.exit(1); }
