// Insignias de liga · montaje geométrico ligero, legible a 24 px y a 96 px.
import { f, mezcla, lin, rad, poli, redondea, glifo, ala, paleta, facetas, defsBase } from "./graficos.js";
import { L, CINTA, DIAMANTE } from "./registro.js";

function estiloAnim(c) {
  return `<style>.${c}-b{animation:${c}-s 6.5s ease-in-out infinite}.${c}-r{transform-box:fill-box;transform-origin:center;animation:${c}-g 60s linear infinite}` +
    `@keyframes ${c}-s{0%,62%{transform:translateX(0) skewX(-20deg)}100%{transform:translateX(200px) skewX(-20deg)}}@keyframes ${c}-g{to{transform:rotate(360deg)}}` +
    `@media (prefers-reduced-motion:reduce){.${c}-b{animation:none;opacity:0}.${c}-r{animation:none}}</style>`;
}

function cuerpo(o, P, p, simple, c) {
  const d = o.gema ? (o.gema.r ? redondea(o.gema.pts, o.gema.r) : poli(o.gema.pts)) : o.forma;
  let s = `<clipPath id="${P}c1"><path d="${d}"/></clipPath>`;
  if (o.diamante) {
    s += `<path d="${d}" fill="${p.hondo}" stroke="${p.hondo}" stroke-width="2" stroke-linejoin="round"/>`;
    const cShade = [0.55, 0.85, 1, 0.6, 0.35], pShade = [0.22, 0.52, 0.72, 0.25];
    DIAMANTE.corona.forEach((q, i) => { s += `<path d="${poli(q)}" fill="${mezcla(p.base, p.brillo, cShade[i] * 0.9)}"/>`; });
    DIAMANTE.pabellon.forEach((q, i) => { s += `<path d="${poli(q)}" fill="${mezcla(p.base, p.hondo, 0.14 + (0.6 - pShade[i] * 0.65))}"/>`; });
    s += `<path d="M-50 -12H50" stroke="#ffffff" stroke-opacity=".75" stroke-width="1.4"/>`;
    s += `<path d="${d}" fill="none" stroke="url(#${P}filo)" stroke-width="1.8" stroke-linejoin="round"/>`;
    return s + `<path d="M0-30C1-23 5-19 12-18 5-17 1-13 0-6-1-13-5-17-12-18-5-19-1-23 0-30Z" fill="#ffffff"/>`;
  }
  s += `<path d="${d}" fill="url(#${P}borde)"/>`;
  if (o.gema) {
    s += `<g clip-path="url(#${P}c1)">${facetas(P, p, o.gema.pts, 0.62, simple)}</g>`;
  } else {
    s += `<path d="${d}" transform="scale(.89)" fill="url(#${P}cara)"/>`;
    if (o.cara) s += o.cara(P, p, simple);
  }
  s += `<path d="${d}" fill="none" stroke="url(#${P}filo)" stroke-width="${simple ? 2 : 1.6}" stroke-linejoin="round" transform="scale(.98)"/>`;
  if (o.gl) s += `<g transform="translate(0 ${o.gy || 0}) scale(${o.gk})">${glifo(P, p, o.gl())}</g>`;
  if (o.anim && !simple) s += `<g clip-path="url(#${P}c1)"><rect class="${c}-b" x="-100" y="-70" width="22" height="140" fill="url(#${P}barrido)" transform="skewX(-20)"/></g>`;
  return s;
}

function detras(o, P, simple, c) {
  let s = "";
  if (o.espectro) {
    s += `<circle r="52" fill="url(#${P}aura)"/><g class="${simple ? "" : c + "-r"}">` +
      Array.from({ length: 12 }, (_, i) => `<path d="M0-39L6 -53 -6 -53Z" transform="rotate(${i * 30})" fill="hsl(${i * 30} 84% 62%)"/>`).join("") + `</g>`;
  }
  if (o.alas) s += ala(-1, P + "ala", o.alas.R, o.alas.esc) + ala(1, P + "ala", o.alas.R, o.alas.esc);
  return s;
}

function pildora(P, p, num, simple) {
  const ci = simple ? CINTA.simple : CINTA.completa, n = num.length;
  const w = (simple ? 20 : 18) + n * (simple ? 11 : 9), x = 64 - w / 2;
  const bw = simple ? 4.6 : 3.4, sep = simple ? 9.2 : 7.2, h = ci.alto - (simple ? 10 : 8);
  let s = `<rect x="${f(x)}" y="${ci.y}" width="${f(w)}" height="${ci.alto}" rx="${f(ci.alto / 2)}" fill="${p.hondo}" stroke="${p.claro}" stroke-opacity=".85" stroke-width="${simple ? 1.8 : 1.2}"/>`;
  for (let i = 0; i < n; i++) s += `<rect x="${f(64 + (i - (n - 1) / 2) * sep - bw / 2)}" y="${f(ci.y + (ci.alto - h) / 2)}" width="${bw}" height="${h}" rx="${f(bw / 2)}" fill="#ffffff"/>`;
  return s;
}

export function montar(n, simple, num) {
  const o = L[n - 1], p = paleta(o.base, { oscuro: !!o.oscuro }), nn = String(n).padStart(2, "0");
  const P = "L" + nn + (simple ? "s" : "") + "-", c = "l" + nn + (simple ? "s" : "");
  const alaCol = o.espectro ? paleta("#d6ccff") : p;
  let defs = defsBase(P, p);
  if (o.anim && !simple) defs += lin(P + "barrido", [[0, "#ffffff", 0], [0.5, "#ffffff", 0.45], [1, "#ffffff", 0]], 0, 0, 1, 0);
  if (o.alas) defs += lin(P + "ala", [[0, alaCol.sombra], [0.5, alaCol.base], [1, alaCol.brillo]], 0, 1, 0, 0);
  if (o.espectro) defs += rad(P + "aura", [[0, "#ffffff", 0.5], [0.6, "#b9a6ff", 0.25], [1, "#b9a6ff", 0]]);
  const cy = num ? 53 : 64, k = (num ? o.k : o.kSolo) * (simple ? 1.06 : 1);
  const nombre = o.nombre + (num ? " " + num : "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" class="liga liga-${nn}${simple ? " liga-32" : ""}" data-liga="${n}" role="img" aria-label="Liga ${nombre}">` +
    `<title>${nombre}</title><defs>${defs}</defs>` +
    ((o.anim || o.espectro) && !simple ? estiloAnim(c) : "") +
    `<g class="cuerpo" transform="translate(64 ${cy}) scale(${f(k)})">${detras(o, P, simple, c)}${cuerpo(o, P, p, simple, c)}</g>` +
    (num ? pildora(P, p, num, simple) : "") +
    `</svg>`;
}

export const hechas = new Map();
export function svg(n, simple, numeral) {
  const num = n === 15 ? "" : numeral || "";
  const clave = n + (simple ? "s" : "") + num;
  if (!hechas.has(clave)) hechas.set(clave, montar(n, simple, num));
  return hechas.get(clave);
}
