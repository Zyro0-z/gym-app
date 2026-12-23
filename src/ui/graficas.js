// Gráficas SVG propias, sin ejes ni rejilla: las cifras van escritas junto a los puntos o las barras, solo donde caben, y el
// dedo recorre el resto con una burbuja. Se dibujan al ancho real del contenedor (ResizeObserver).
import { h, s } from "./dom.js";
import { seleccion, impacto } from "./haptica.js";

const ARRIBA = 47, ABAJO = 55, PIE = 32;   // hueco sobre el punto más alto, bajo el más bajo y de la línea de base al borde

// Un solo formateador: toLocaleString crea uno por llamada y en WebKit eso bloquea el hilo
let num = null;     // se crea con la primera cifra: cuesta unos ms y al abrir la app no hace falta
const cifra = (v) => (num ||= new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 })).format(v);

/**
 * Resumen textual de una serie (lectores de pantalla): extremos, último valor y tendencia, que
 * compara la media de la segunda mitad con la de la primera (±3 % se considera estable).
 * valores: números o null; nombres(i): texto del dato i.
 */
export function describirSerie(valores, formato = cifra, nombres = null) {
  const idx = valores.map((v, i) => (typeof v === "number" && isFinite(v) ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) return "Sin datos.";
  const v = idx.map((i) => valores[i]), nom = (i) => (nombres ? nombres(i) : "");
  const iMin = idx[v.indexOf(Math.min(...v))], iMax = idx[v.indexOf(Math.max(...v))], ult = idx[idx.length - 1];
  const con = (i) => formato(valores[i]) + (nom(i) ? " (" + nom(i) + ")" : "");
  if (v.length === 1) return "Un dato: " + con(ult) + ".";
  let t = "Mínimo " + con(iMin) + "; máximo " + con(iMax) + "; último " + con(ult) + ".";
  if (v.length >= 4) {
    const m = Math.floor(v.length / 2), med = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const a = med(v.slice(0, m)), b = med(v.slice(v.length - m));
    const pct = a ? ((b - a) / Math.abs(a)) * 100 : null;
    t += pct == null ? "" : Math.abs(pct) < 3 ? " Tendencia estable." : pct > 0 ? " Tendencia al alza." : " Tendencia a la baja.";
  }
  return t;
}

function contenedor(alto, dibujar, etiqueta, resumen = "") {
  const el = h("div", { class: "grafica", style: { height: alto + "px" }, role: "img", "aria-label": (etiqueta || "Gráfica") + (resumen ? ". " + resumen : "") });
  let ancho = 0;
  const ro = new ResizeObserver((ents) => {
    const w = Math.round(ents[0].contentRect.width);
    if (w && w !== ancho) { ancho = w; el.replaceChildren(); dibujar(el, w); }
  });
  ro.observe(el);
  return el;
}

/** Selección por arrastre: `xs` posiciones de cada dato y `info(i)` → { valor, detalle }. En `marcar` (el máximo) vibra distinto. */
function seleccionable(el, svg, xs, ys, alto, info, ancho, marcar = -1) {
  const cursor = s("line", { class: "cursor", y1: ARRIBA - 4, y2: alto - PIE, visibility: "hidden" });
  const marca = s("circle", { class: "selec", r: 6, visibility: "hidden" }), burbuja = h("div", { class: "burbuja", hidden: true });
  svg.append(cursor, marca); el.appendChild(burbuja);
  let i0 = -1, t = 0, activo = null;
  const mostrar = (cx) => {
    let i = 0;
    for (let j = 1; j < xs.length; j++) if (Math.abs(xs[j] - cx) < Math.abs(xs[i] - cx)) i = j;
    if (i === i0) return;
    if (i0 !== -1) { if (i === marcar) impacto(); else seleccion(); }
    i0 = i;
    const d = info(i);
    for (const [k, v] of [["x1", xs[i]], ["x2", xs[i]], ["visibility", "visible"]]) cursor.setAttribute(k, v);
    for (const [k, v] of [["cx", xs[i]], ["cy", ys[i]], ["visibility", "visible"]]) marca.setAttribute(k, v);
    burbuja.replaceChildren(h("b", null, d.valor), d.detalle ? h("span", null, d.detalle) : null);
    burbuja.hidden = false; el.classList.add("recorriendo");
    const bw = burbuja.offsetWidth;
    burbuja.style.left = Math.max(bw / 2 + 8, Math.min(ancho - bw / 2 - 8, xs[i])) + "px";
  };
  const ocultar = () => { i0 = -1; cursor.setAttribute("visibility", "hidden"); marca.setAttribute("visibility", "hidden"); burbuja.hidden = true; el.classList.remove("recorriendo"); };
  const en = (e) => mostrar(e.clientX - el.getBoundingClientRect().left);
  el.addEventListener("pointerdown", (e) => { activo = e.pointerId; clearTimeout(t); en(e); });
  el.addEventListener("pointermove", (e) => { if (activo === e.pointerId) en(e); });
  const fin = (e) => { if (activo !== e.pointerId) return; activo = null; t = setTimeout(ocultar, 1400); };
  el.addEventListener("pointerup", fin); el.addEventListener("pointercancel", fin);
}

/** Índices que se pueden rotular sin pisarse: se prueban en el orden de `prioridad` y entra el que deja `hueco` px a los demás. */
export function rotulos(xs, prioridad, hueco) {
  const out = new Set();
  for (const i of prioridad) if (![...out].some((j) => Math.abs(xs[j] - xs[i]) < hueco)) out.add(i);
  return out;
}

/** Cuánto ha agrandado la letra el iPhone (Ajustes › Tamaño del texto): las cifras y las fechas piden ese hueco de más. */
const escalaLetra = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 17 || 1;

/**
 * Línea de lado a lado con el valor de los puntos encima y su fecha debajo.
 * puntos: [{ x: número de día, y, fecha, detalle? }]; `nube`: los datos sueltos de los que la línea es la media (pesajes): las
 * cifras y el dedo van entonces sobre ellos; `zonas`: [{ x0, x1 }] semanas de descarga; `amplitud`: variación mínima de la escala, para no exagerar cambios de nada.
 */
export function graficaLinea({ puntos, nube = [], zonas = [], alto = 210, formato = cifra, etiqueta = "", amplitud = .04 }) {
  const datos = nube.length ? nube : puntos;   // los que llevan cifra, fecha y burbuja
  return contenedor(alto, (el, ancho) => {
    const svg = s("svg", { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}` });
    el.appendChild(svg);
    if (!puntos.length) return;
    const n = datos.length, todos = puntos.concat(nube), vs = todos.map((p) => p.y), base = alto - PIE;
    let lo = Math.min(...vs), hi = Math.max(...vs);
    const falta = (Math.abs(hi) * amplitud - (hi - lo)) / 2;
    if (falta > 0) { lo -= falta; hi += falta; }
    const x0 = Math.min(...todos.map((p) => p.x)), x1 = Math.max(...todos.map((p) => p.x));
    const x = (v) => (x1 === x0 ? ancho / 2 : 34 + ((v - x0) / (x1 - x0)) * (ancho - 78)), y = (v) => ARRIBA + (alto - ABAJO - ARRIBA) * (1 - (v - lo) / (hi - lo || 1));
    const xs = datos.map((p) => x(p.x)), ys = datos.map((p) => y(p.y)), iMax = datos.reduce((m, p, i) => (p.y > datos[m].y ? i : m), 0);
    for (const z of zonas) {
      const a = Math.max(z.x0, x0), b = Math.min(z.x1, x1);
      if (b > a) svg.append(s("rect", { class: "zona", x: x(a), y: 0, width: x(b) - x(a), height: base }));
    }
    svg.append(s("path", { class: "suelo", d: `M0 ${base}H${ancho}` }));
    if (puntos.length > 1) {
      const L = puntos.map((p) => x(p.x).toFixed(1) + " " + y(p.y).toFixed(1)), fin = puntos[puntos.length - 1];
      svg.append(s("path", { class: "area", d: `M${L.join("L")}L${x(fin.x).toFixed(1)} ${base}L${x(puntos[0].x).toFixed(1)} ${base}Z` }));
      for (const p of nube) svg.append(s("circle", { class: "suelto", cx: x(p.x), cy: y(p.y), r: 2 }));
      svg.append(s("path", { class: "linea", d: "M" + L.join("L") }));
    }
    const letra = escalaLetra(), recientes = xs.map((_, i) => n - 1 - i), cifras = rotulos(xs, nube.length ? [n - 1, 0, iMax] : [n - 1, iMax, 0, ...recientes], 46 * letra), fechas = rotulos(xs, [n - 1, 0, ...recientes], 58 * letra);
    datos.forEach((p, i) => {
      const ult = i === n - 1;
      if (n <= 12 || cifras.has(i)) svg.append(s("circle", { class: "punto", cx: xs[i], cy: ys[i], r: ult ? 7 : 5 }));
      if (cifras.has(i)) svg.append(s("text", { class: ["valor", ult && "ultimo"], x: xs[i], y: ys[i] - 16 }, formato(p.y)));
      if (fechas.has(i)) svg.append(s("text", { class: "fecha", x: xs[i], y: alto - 11 }, p.fecha));
    });
    seleccionable(el, svg, xs, ys, alto, (i) => ({ valor: formato(datos[i].y), detalle: datos[i].detalle || datos[i].fecha }), ancho, n > 2 ? iMax : -1);
  }, etiqueta, describirSerie(datos.map((p) => p.y), formato, (i) => datos[i].detalle || datos[i].fecha));
}

/**
 * Barras con su valor encima y la etiqueta debajo. datos: [{ etiqueta, valor, detalle?, clase? }] (la última es la actual);
 * `banda`: [min, max] del objetivo, tras las barras.
 */
export function graficaBarras({ datos, banda = null, alto = 200, formato = cifra, etiqueta = "" }) {
  return contenedor(alto, (el, ancho) => {
    const svg = s("svg", { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}` }), base = alto - PIE, n = datos.length || 1;
    el.appendChild(svg);
    const top = Math.max(1, banda ? banda[1] : 0, ...datos.map((d) => d.valor)), y = (v) => base - (base - ARRIBA + 12) * (v / top);
    const hueco = ancho / n, w = Math.min(26, hueco * .56), xs = datos.map((_, i) => hueco * (i + .5));
    if (banda) svg.append(s("rect", { class: "banda", x: 0, y: y(banda[1]), width: ancho, height: y(banda[0]) - y(banda[1]) }));
    svg.append(s("path", { class: "suelo", d: `M0 ${base}H${ancho}` }));
    const fechas = rotulos(xs, datos.map((_, i) => datos.length - 1 - i), 40 * escalaLetra());
    datos.forEach((d, i) => {
      const ult = i === datos.length - 1, alto1 = d.valor > 0 ? Math.max(3, base - y(d.valor)) : 0, r = Math.min(6, alto1);
      if (alto1) svg.append(s("path", { class: ["barra", d.clase], d: `M${xs[i] - w / 2} ${base}v${r - alto1}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${alto1 - r}Z` }));
      svg.append(s("text", { class: ["valor", ult && "ultimo"], x: xs[i], y: base - alto1 - 8 }, formato(d.valor)));
      if (fechas.has(i)) svg.append(s("text", { class: "fecha", x: xs[i], y: alto - 11 }, d.etiqueta));
    });
  }, etiqueta, describirSerie(datos.map((d) => d.valor), formato, (i) => datos[i].detalle || datos[i].etiqueta));
}

/** Curva pequeña sin ejes. `punto`: radio del último; `amplitud`: variación mínima (en tanto por uno) para no exagerar cambios de nada. */
export function sparkline(valores, { ancho = 64, alto = 22, punto = 2.2, amplitud = 0 } = {}) {
  const v = valores.filter((n) => isFinite(n));
  const svg = s("svg", { class: "sparkline", width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}`, "aria-hidden": "true" });
  if (v.length < 2) return svg;
  let lo = Math.min(...v), hi = Math.max(...v);
  const falta = (hi * amplitud - (hi - lo)) / 2, m = Math.max(2, punto + .5);
  if (falta > 0) { lo -= falta; hi += falta; }
  const x = (i) => (m + (i / (v.length - 1)) * (ancho - 2 * m)).toFixed(1), y = (n) => (hi === lo ? alto / 2 : alto - m - ((n - lo) / (hi - lo)) * (alto - 2 * m)).toFixed(1);
  svg.append(s("path", { d: v.map((n, i) => (i ? "L" : "M") + x(i) + " " + y(n)).join("") }), s("circle", { class: "fin", cx: x(v.length - 1), cy: y(v[v.length - 1]), r: punto }));
  return svg;
}
