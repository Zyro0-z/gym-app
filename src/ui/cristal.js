// Cristal líquido (aproximación web del Liquid Glass de iOS 26), el mismo que el Dashboard (js/ui/glass.js): al tocar la
// tab bar o un segmentado se enciende un brillo bajo el dedo que lo sigue y la superficie se hincha un poco. El JS solo
// publica la posición del dedo en `--glass-px` / `--glass-py` (0–100, % del elemento) y pone `data-glass-touch` mientras
// dura el toque; el aspecto es del CSS (tokens --glass-*). Escucha en pasivo: no interfiere con arrastres, scroll ni clics.

export const SUPERFICIES = ".tabbar, .segmentado";

/** Posición del punto (x, y) dentro de `rect`, en % (0–100, redondeado y limitado al borde). */
export function puntoCristal(x, y, rect) {
  const pct = (v, ini, tam) => (tam > 0 ? Math.round(Math.min(100, Math.max(0, ((v - ini) / tam) * 100))) : 50);
  return { px: pct(x, rect.left, rect.width), py: pct(y, rect.top, rect.height) };
}

export function iniciarCristal(raiz = document) {
  let t = null;
  const situar = (e) => {
    const { px, py } = puntoCristal(e.clientX, e.clientY, t.el.getBoundingClientRect());
    t.el.style.setProperty("--glass-px", String(px));
    t.el.style.setProperty("--glass-py", String(py));
  };
  const fin = (e) => { if (t && e.pointerId === t.id) { t.el.removeAttribute("data-glass-touch"); t = null; } };
  const op = { passive: true, capture: true };
  raiz.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    const el = e.target.closest && e.target.closest(SUPERFICIES);
    if (!el) return;
    if (t) t.el.removeAttribute("data-glass-touch");
    t = { el, id: e.pointerId };
    situar(e);
    el.setAttribute("data-glass-touch", "true");
  }, op);
  raiz.addEventListener("pointermove", (e) => { if (t && e.pointerId === t.id) situar(e); }, op);
  raiz.addEventListener("pointerup", fin, op);
  raiz.addEventListener("pointercancel", fin, op);
}
