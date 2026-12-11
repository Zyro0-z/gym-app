// Insignias de liga · primitivas geométricas ligeras (legibles a 24 px y a 96 px).
// Coordenadas locales centradas en (0, 0); montaje.js escala y posiciona en 128 × 128.

export const f = (n) => +n.toFixed(1);
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
export const mezcla = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };

export function paleta(base, { oscuro = false } = {}) {
  return {
    base, claro: mezcla(base, "#ffffff", 0.48), brillo: mezcla(base, "#ffffff", 0.78),
    medio: mezcla(base, "#ffffff", 0.14), sombra: mezcla(base, "#000000", 0.36),
    hondo: mezcla(base, "#000000", 0.66), glifoOscuro: oscuro,
  };
}

const paradas = (s) => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ""}/>`).join("");
export const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${paradas(s)}</linearGradient>`;
export const rad = (id, s, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${paradas(s)}</radialGradient>`;

export const rad2 = (g) => (g * Math.PI) / 180;
export const poli = (pts) => "M" + pts.map(([x, y]) => f(x) + " " + f(y)).join("L") + "Z";

export function redondea(pts, r) {
  const n = pts.length; let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const va = [a[0] - p[0], a[1] - p[1]], vb = [b[0] - p[0], b[1] - p[1]], la = Math.hypot(...va), lb = Math.hypot(...vb);
    const ra = Math.min(r, la / 2), rb = Math.min(r, lb / 2);
    const p1 = [p[0] + (va[0] / la) * ra, p[1] + (va[1] / la) * ra], p2 = [p[0] + (vb[0] / lb) * rb, p[1] + (vb[1] / lb) * rb];
    d += (i ? "L" : "M") + f(p1[0]) + " " + f(p1[1]) + "Q" + f(p[0]) + " " + f(p[1]) + " " + f(p2[0]) + " " + f(p2[1]);
  }
  return d + "Z";
}
export const regular = (n, R, rot = -90, sx = 1, sy = 1) => Array.from({ length: n }, (_, i) => {
  const a = rad2(rot + (360 / n) * i);
  return [R * Math.cos(a) * sx, R * Math.sin(a) * sy];
});
export const circulo = (R) => `M${-R} 0A${R} ${R} 0 1 1 ${R} 0A${R} ${R} 0 1 1 ${-R} 0Z`;
export const estrella = (R, r, n = 5, rot = -90) => poli(Array.from({ length: n * 2 }, (_, i) => {
  const a = rad2(rot + (180 / n) * i), q = i % 2 ? r : R;
  return [q * Math.cos(a), q * Math.sin(a)];
}));

/** Degradados mínimos y limpios por insignia (borde, cara, filo y glifo). */
export function defsBase(P, p) {
  return lin(P + "borde", [[0, p.brillo], [0.45, p.base], [1, p.hondo]], 0.15, 0, 0.85, 1) +
    lin(P + "cara", [[0, p.claro], [0.55, p.base], [1, p.sombra]], 0.2, 0, 0.8, 1) +
    lin(P + "filo", [[0, "#ffffff", 0.85], [0.5, "#ffffff", 0.1], [1, "#000000", 0.35]], 0, 0, 0, 1) +
    (p.glifoOscuro
      ? lin(P + "glifo", [[0, p.sombra], [1, p.hondo]])
      : lin(P + "glifo", [[0, "#ffffff"], [1, mezcla(p.claro, "#ffffff", 0.4)]]));
}

/** Facetas geométricas limpias para gemas (alto contraste luz/sombra, sin ruido a 24 px). */
export function facetas(P, p, pts, k, simple) {
  const n = pts.length, Q = pts.map(([x, y]) => [x * k, y * k]);
  let s = "";
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, mx = (pts[i][0] + pts[j][0]) / 2, my = (pts[i][1] + pts[j][1]) / 2, l = Math.hypot(mx, my) || 1;
    const t = (-mx / l) * 0.55 + (-my / l) * 0.83;
    const col = t > 0 ? mezcla(p.base, p.brillo, Math.min(0.92, t * 0.85)) : mezcla(p.base, p.hondo, Math.min(0.85, -t * 0.72));
    s += `<path d="${poli([pts[i], pts[j], Q[j], Q[i]])}" fill="${col}"/>`;
  }
  s += `<path d="${poli(Q)}" fill="url(#${P}cara)"${simple ? "" : ` stroke="#ffffff" stroke-opacity=".42" stroke-width=".9"`}/>`;
  return s;
}

/** Glifo centrado con sombra mínima de contraste para lectura rápida. */
export function glifo(P, p, formas, trazos = "") {
  const sh = p.glifoOscuro ? "#ffffff" : p.hondo, shOp = p.glifoOscuro ? 0.45 : 0.42;
  const G = `url(#${P}glifo)`;
  const sombra = (formas + trazos).replaceAll("@F", sh).replaceAll("@S", sh);
  return `<g transform="translate(0 1.8)" fill-opacity="${shOp}" stroke-opacity="${shOp}">${sombra}</g>` +
    (formas + trazos).replaceAll("@F", G).replaceAll("@S", G);
}
const F = (d) => `<path d="${d}" fill="@F"/>`;
const S = (d, w) => `<path d="${d}" fill="none" stroke="@S" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rect = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="@F"/>`;

export const G = {
  brote: () => F("M-2.6 22V4Q-2.6-4 0-10Q2.6-4 2.6 4V22Z") + F("M-2 7C-15 8-24 1-23-12 -10-13-2-6-2 7Z") + F("M2-1C14 1 24-6 23-21 10-22 2-14 2-1Z"),
  pesaRusa: () => F("M0 23C-14 23-19 14-19 7-19-1-12-6 0-6 12-6 19-1 19 7 19 14 14 23 0 23Z") + F("M-12-5C-12-24 12-24 12-5L6-5C6-15-6-15-6-5Z"),
  mancuerna: () => `<g transform="rotate(-30)">` + rect(-13, -3, 26, 6, 2) + rect(-19, -12, 7, 24, 2.5) + rect(12, -12, 7, 24, 2.5) + rect(-25, -7.5, 5, 15, 2) + rect(20, -7.5, 5, 15, 2) + `</g>`,
  disco: () => `<path fill-rule="evenodd" fill="@F" d="${circulo(22)}${circulo(15.5)}${circulo(13.2)}${circulo(6)}"/>`,
  barra: () => `<g transform="rotate(-28)">` + rect(-28, -2.2, 56, 4.4, 2) + rect(-23, -13, 5.5, 26, 2) + rect(-16.5, -9, 4.5, 18, 1.8) + rect(17.5, -13, 5.5, 26, 2) + rect(12, -9, 4.5, 18, 1.8) + `</g>`,
  estrella: () => F(estrella(24, 10.5, 5)),
  llama: () => F("M0-25C6-14 16-8 16 5 16 17 8 24 0 24-9 24-16 17-16 6-16-2-10-8-7-11-6-5-3-3-2-1-4-11-3-19 0-25Z"),
  rayo: () => F("M5-25L-15 3H-2L-7 25 15-5H3Z"),
  montana: () => F("M-25 19L-7-11 0 1 9-16 25 19Z"),
  copa: () => F("M-12-21H12V-8C12 3 6 9 0 9-6 9-12 3-12-8Z") + S("M-12-16C-23-16-23-1-11 0", 3.8) + S("M12-16C23-16 23-1 11 0", 3.8) + rect(-3, 9, 6, 8, 1) + rect(-11, 17, 22, 6, 2.5),
  corona: () => F("M-23 13L-26-12-12 0 0-19 12 0 26-12 23 13Z") + rect(-23, 16, 46, 6.5, 2.5),
};

/** 3 plumas arquitectónicas limpias por lado (claras incluso a 24 px). */
export function ala(lado, id, R, esc = 1) {
  let s = "";
  for (let i = 0; i < 3; i++) {
    const L = (46 - i * 8) * esc, a = 42 + i * 21, w = (8.8 - i * 0.9) * esc;
    s += `<path d="M0 0L${f(w)} ${f(-L * 0.72)}L0 ${f(-L)}L${f(-w * 0.75)} ${f(-L * 0.68)}Z" transform="translate(${f(lado * (R - 5))} 6) scale(${lado} 1) rotate(${a})" fill="url(#${id})"/>`;
  }
  return s;
}

/** Arco geométrico de galones (sustituye laureles recargados para lectura nítida). */
export function arco(R, fill) {
  return `<path d="M${f(-R * 0.82)} ${f(R * 0.56)}A${R} ${R} 0 0 1 ${f(-R * 0.82)} ${f(-R * 0.56)}M${f(R * 0.82)} ${f(-R * 0.56)}A${R} ${R} 0 0 1 ${f(R * 0.82)} ${f(R * 0.56)}" fill="none" stroke="${fill}" stroke-width="4.2" stroke-linecap="round" stroke-opacity=".85"/>`;
}
