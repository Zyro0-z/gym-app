// Insignias de liga · registro de las 15 ligas (arquitectura limpia en 5 niveles visuales).
import { f, rad2, poli, redondea, regular, circulo, G, arco } from "./graficos.js";

export const CINTA = { completa: { y: 97, alto: 21 }, simple: { y: 90, alto: 28 } };
export const L = [];
const escudo = (pts, r) => redondea(pts, r);

// 1-3 · NIVEL INICIAL · medallones y placas geométricas limpias
L.push({
  nombre: "Madera", base: "#9E6637", forma: circulo(46), ext: 46, k: 0.84, kSolo: 1.02, gl: G.brote, gk: 0.84, gy: 1,
  cara: (_P, p, simple) => simple ? "" : `<circle r="33" fill="none" stroke="${p.hondo}" stroke-opacity=".28" stroke-width="1.6"/>`,
});

L.push({
  nombre: "Cobre", base: "#D46F2A", forma: redondea(regular(12, 48, 15), 5), ext: 47, k: 0.84, kSolo: 1.02, gl: G.pesaRusa, gk: 0.84, gy: 1,
  cara: (_P, p, simple) => simple ? "" : `<circle r="34" fill="none" stroke="${p.brillo}" stroke-opacity=".42" stroke-width="1.4"/>`,
});

L.push({
  nombre: "Hierro", base: "#738190", forma: redondea(regular(6, 51, 0, 1, 0.92), 7), ext: 47, k: 0.84, kSolo: 1.01, gl: G.mancuerna, gk: 0.9, gy: 0,
  cara: (_P, p, simple) => simple ? "" : regular(6, 38, 0, 1, 0.92).map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="2.6" fill="${p.brillo}" fill-opacity=".65"/>`).join(""),
});

// 4-6 · METALES · escudos arquitectónicos y sello solar
L.push({
  nombre: "Bronce", base: "#C68834", forma: escudo([[-42, -37], [0, -45], [42, -37], [42, 6], [24, 33], [0, 49], [-24, 33], [-42, 6]], 8), ext: 47, k: 0.86, kSolo: 1.03, gl: G.disco, gk: 0.88, gy: -2,
  cara: (_P, p, simple) => simple ? "" : `<path d="M-28-26L0-20 28-26" fill="none" stroke="${p.brillo}" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>`,
});

L.push({
  nombre: "Plata", base: "#B4C2D1", oscuro: true, forma: escudo([[-39, -44], [39, -44], [45, -33], [45, 9], [28, 34], [0, 50], [-28, 34], [-45, 9], [-45, -33]], 8), ext: 48, k: 0.86, kSolo: 1.03, gl: G.barra, gk: 0.92, gy: -2,
  cara: (_P, p, simple) => simple ? "" : `<path d="${escudo([[-28, -33], [28, -33], [33, -25], [33, 6], [20, 24], [0, 36], [-20, 24], [-33, 6], [-33, -25]], 5)}" fill="none" stroke="${p.hondo}" stroke-opacity=".35" stroke-width="1.4"/>`,
});

L.push({
  nombre: "Oro", base: "#EAB000", forma: redondea(Array.from({ length: 24 }, (_, i) => {
    const a = rad2(-90 + (360 / 24) * i), r = i % 2 ? 43 : 51;
    return [r * Math.cos(a), r * Math.sin(a)];
  }), 2.5), ext: 50, k: 0.83, kSolo: 1.0, gl: G.estrella, gk: 0.92, gy: 1, anim: true,
  cara: (_P, p, simple) => simple ? "" : `<circle r="34" fill="none" stroke="${p.brillo}" stroke-opacity=".55" stroke-width="1.6"/>`,
});

// 7-11 · GEMAS · cortes limpios de alto contraste (6-8 facetas)
L.push({
  nombre: "Platino", base: "#3FB5A5", forma: redondea(regular(8, 51, 22.5), 7), ext: 50, k: 0.83, kSolo: 1.01, gl: G.llama, gk: 0.88, gy: 0, anim: true,
  cara: (_P, p, simple) => simple ? "" : `<circle r="36" fill="none" stroke="${p.brillo}" stroke-opacity=".55" stroke-width="1.6"/>`,
});

const GEMAS = [
  null,
  { pts: [[0, -51], [42, -25], [42, 25], [0, 51], [-42, 25], [-42, -25]], r: 4 },
  { pts: [[-24, -50], [24, -50], [44, -29], [44, 29], [24, 50], [-24, 50], [-44, 29], [-44, -29]], r: 3 },
  { pts: [[0, -51], [38, -28], [42, 0], [38, 28], [0, 51], [-38, 28], [-42, 0], [-38, -28]], r: 6 },
];
const gema = (n, nombre, base, gl, gk) => L.push({ nombre, base, gema: GEMAS[n], ext: 51, k: 0.84, kSolo: 1.0, gl, gk, gy: 0, anim: true });
gema(1, "Zafiro", "#2F6EF2", G.rayo, 0.72);
gema(2, "Esmeralda", "#14B468", G.montana, 0.74);
gema(3, "Rubí", "#E02850", G.copa, 0.70);

const DIA = {
  corona: [[[-22, -38], [-50, -12], [-28, -12]], [[-22, -38], [-28, -12], [0, -12]], [[-22, -38], [0, -12], [22, -38]], [[22, -38], [0, -12], [28, -12]], [[22, -38], [28, -12], [50, -12]]],
  pabellon: [[[-50, -12], [-28, -12], [0, 50]], [[-28, -12], [0, -12], [0, 50]], [[0, -12], [28, -12], [0, 50]], [[28, -12], [50, -12], [0, 50]]],
};
L.push({ nombre: "Diamante", base: "#62C8F5", forma: poli([[-22, -38], [22, -38], [50, -12], [0, 50], [-50, -12]]), ext: 50, k: 0.9, kSolo: 1.05, diamante: true, gk: 1, anim: true });

// 12-14 · MAESTRÍA · crestas aladas limpias
L.push({
  nombre: "Maestro", base: "#9354F0", forma: circulo(46), ext: 46, k: 0.84, kSolo: 1.02, gl: G.estrella, gk: 0.78, gy: 0, anim: true,
  cara: (_P, p, simple) => simple ? "" : arco(35, p.brillo),
});

L.push({
  nombre: "Gran Maestro", base: "#DE2F7A", forma: circulo(38), ext: 38, k: 0.78, kSolo: 0.85, gl: G.estrella, gk: 0.7, gy: 0, anim: true, alas: { R: 38, esc: 0.92 },
  cara: (_P, p, simple) => simple ? "" : `<circle r="29" fill="none" stroke="${p.brillo}" stroke-opacity=".5" stroke-width="1.5"/>`,
});

L.push({
  nombre: "Élite", base: "#F0B400", forma: circulo(35), ext: 35, k: 0.78, kSolo: 0.83, gl: G.corona, gk: 0.66, gy: 0, anim: true, alas: { R: 35, esc: 1 },
  cara: (_P, p, simple) => simple ? "" : `<circle r="27" fill="none" stroke="${p.brillo}" stroke-opacity=".55" stroke-width="1.5"/>`,
});

// 15 · LEYENDA · corona sobre halo espectral limpio (sin numeral)
L.push({
  nombre: "Leyenda", base: "#7852F2", forma: circulo(32), ext: 32, k: 0.8, kSolo: 0.86, gl: G.corona, gk: 0.62, gy: 0, anim: true, alas: { R: 32, esc: 0.96 }, espectro: true,
  cara: (_P, p, simple) => simple ? "" : `<circle r="24" fill="none" stroke="${p.brillo}" stroke-opacity=".65" stroke-width="1.5"/>`,
});

export const DIAMANTE = DIA;
