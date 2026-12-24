// Panel flotante (abajo, separado de los bordes) y menú emergente. Los dos se cierran tocando fuera o con Escape; el panel,
// además, arrastrándolo hacia abajo.
import { h, poner, animar, reducirMovimiento } from "./dom.js";
import { icono } from "./iconos.js";
import { atraparFoco, contarCapa } from "./capas.js";

const CURVA = "cubic-bezier(.32,.72,0,1)";
const CIERRE_PX = 90;

/**
 * @param {{ etiqueta:string, clase?:string, render:(c:HTMLElement, panel:object)=>void, alCerrar?:()=>void }} op
 * @returns {{ el:HTMLElement, cerrar:()=>Promise<void>, repintar:()=>void }}
 */
export function abrirPanel({ etiqueta, clase = null, render, alCerrar = null }) {
  const velo = h("div", { class: "velo-panel" });
  const el = h("section", { class: ["panel", clase], role: "dialog", "aria-modal": "true", "aria-label": etiqueta });
  document.body.append(velo, el);
  const soltarCapa = contarCapa(), soltarFoco = atraparFoco(el, () => panel.cerrar());
  let cerrado = false;
  const panel = {
    el,
    repintar() { poner(el); render(el, panel); medir(); },
    async cerrar() {
      if (cerrado) return;
      cerrado = true;
      soltarFoco(); soltarCapa(); velo.inert = true;
      const r = reducirMovimiento(), desde = getComputedStyle(el).transform;
      animar(velo, [{ opacity: 1 }, { opacity: 0 }], { duration: r ? 1 : 220 });
      const fin = animar(el, [{ transform: desde === "none" ? "translateY(0)" : desde }, { transform: `translateY(${el.offsetHeight + 40}px)` }], { duration: r ? 1 : 260, easing: CURVA });
      if (alCerrar) alCerrar();
      await fin;
      el.remove(); velo.remove();
    },
  };
  velo.addEventListener("click", () => panel.cerrar());
  const cabe = () => el.scrollHeight <= el.clientHeight + 1, medir = () => el.classList.toggle("largo", !cabe());

  // Arrastre hacia abajo. Si el contenido no cabe, el dedo lo desplaza y no hay arrastre.
  let g = null, arrastrado = false;
  el.addEventListener("pointerdown", (e) => {
    arrastrado = false;
    if (e.isPrimary && cabe() && !e.target.closest("input, .asa")) g = { id: e.pointerId, y: e.clientY, activo: false, dy: 0 };
  });
  el.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    g.dy = Math.max(0, e.clientY - g.y);
    if (!g.activo) { if (g.dy < 10) return; g.activo = arrastrado = true; try { el.setPointerCapture(g.id); } catch (_) {} }
    el.style.transform = `translateY(${g.dy}px)`;
  });
  const soltar = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const { activo, dy } = g; g = null;
    if (!activo) return;
    if (e.type === "pointerup" && dy > CIERRE_PX) { panel.cerrar(); return; }
    animar(el, [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], { duration: reducirMovimiento() ? 1 : 260, easing: CURVA, fill: "none" });
    el.style.transform = "";
  };
  el.addEventListener("pointerup", soltar);
  el.addEventListener("pointercancel", soltar);
  el.addEventListener("click", (e) => { if (arrastrado) { arrastrado = false; e.stopPropagation(); e.preventDefault(); } }, true);

  render(el, panel); medir();
  if (!reducirMovimiento()) {
    animar(velo, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, fill: "none" });
    animar(el, [{ transform: "translateY(40px)", opacity: .3 }, { transform: "translateY(0)", opacity: 1 }], { duration: 360, easing: CURVA, fill: "none" });
  }
  return panel;
}

/**
 * Menú emergente junto a `ancla`. opciones: [{ texto, valor, icono, peligro }]. Devuelve el valor elegido o null.
 */
export function abrirMenu(ancla, opciones, etiqueta = "Opciones") {
  return new Promise((res) => {
    const velo = h("div", { class: "velo-panel menu-velo" });
    const el = h("div", { class: "menu", role: "menu", "aria-label": etiqueta }, opciones.map((o) =>
      h("button", { class: o.peligro && "peligro", role: "menuitem", onClick: () => cerrar(o.valor) }, icono(o.icono, { tam: 22 }), o.texto)));
    document.body.append(velo, el);
    const r = ancla.getBoundingClientRect(), alto = el.offsetHeight, cabe = r.bottom + alto + 8 < window.innerHeight;
    el.style.top = Math.max(8, cabe ? r.bottom + 2 : r.top - alto - 2) + "px";
    el.style.right = Math.max(12, document.documentElement.clientWidth - r.right) + "px";
    el.style.transformOrigin = cabe ? "100% 0" : "100% 100%";
    const items = [...el.children];
    el.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (d) { e.preventDefault(); items[(items.indexOf(document.activeElement) + d + items.length) % items.length].focus(); }
    });
    const soltarCapa = contarCapa(), soltarFoco = atraparFoco(el, () => cerrar(null), items[0]);
    let cerrado = false;
    function cerrar(v) {
      if (cerrado) return;
      cerrado = true;
      soltarFoco(); soltarCapa();
      el.remove(); velo.remove();
      res(v);
    }
    velo.addEventListener("click", () => cerrar(null));
    if (!reducirMovimiento()) animar(el, [{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "scale(1)" }], { duration: 200, easing: CURVA, fill: "none" });
  });
}
