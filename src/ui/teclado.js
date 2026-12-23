// Campos numéricos grandes con − y +, y teclado propio: el de iOS taparía media pantalla y no deja poner una tecla de aceptar.
import { h, poner } from "./dom.js";
import { icono } from "./iconos.js";
import { seleccion, conToque } from "./haptica.js";
import { leerNumero } from "../core/formato.js";

const MAX_CIFRAS = 5, ESPERA = 420, CADA = 95;
export const numTxt = (n) => (n == null ? "–" : String(Math.round(n * 100) / 100).replace(".", ","));

/** Responde al apoyar el dedo (dos toques seguidos no se pierden) y también al clic del teclado o del lector. Con `repetir`, sigue mientras se mantiene. */
export function alTocar(b, fn, repetir = false) {
  let puntero = false, t = 0;
  const parar = () => { clearTimeout(t); t = 0; };
  b.addEventListener("pointerdown", (e) => {
    if (e.button || b.disabled) return;
    puntero = true; fn();
    if (repetir) { const sigue = () => { fn(); t = setTimeout(sigue, CADA); }; t = setTimeout(sigue, ESPERA); }
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, parar);
  b.addEventListener("click", () => { if (puntero) puntero = false; else fn(); });
  return b;
}

/** Campo nativo de fecha u hora, invisible, encima de lo que se ve: al tocarlo se abre el selector del sistema. */
export function campoNativo(tipo, etiqueta, valor, alCambiar) {
  const i = h("input", { type: tipo, class: "nativo", "aria-label": etiqueta, value: valor, onChange: () => { if (i.value) alCambiar(i.value); } });
  i.addEventListener("click", () => { try { i.showPicker(); } catch (e) { /* el navegador ya lo abre */ } });
  return i;
}

/**
 * @param {object} o
 *   campos     [{ etiqueta, unidad, corto, decimal, valor():number|null, poner(n), salto(dir, n):number }]
 *   aceptar    { etiqueta, alPulsar }  tecla de aceptar
 *   alCambiar  tras abrir o cerrar el teclado, cambiar de campo o guardar un valor
 * @returns {{ campos:HTMLElement, teclado:HTMLElement, abrir(i), cerrar(), guardar(), anotar(), usar(lista), pintar(), abierto:boolean }}
 *   anotar: guarda lo que llevas escrito sin dar el número por terminado
 */
export function camposNumericos({ campos, aceptar, alCambiar = () => {} }) {
  let lista = [], foco = null, buf = "";
  const elCampos = h("div", { class: "campos-num" }), elTeclado = h("div", { class: "teclado", role: "group", "aria-label": "Teclado", hidden: true });

  const leido = () => { const n = leerNumero(buf.replace(/,$/, "")); return foco === null || !Number.isFinite(n) ? null : lista[foco].decimal ? n : Math.round(n); };
  const anotar = () => { const n = leido(); if (n !== null) lista[foco].poner(n); };
  const guardar = () => { anotar(); buf = ""; };
  const cambiar = (i) => { guardar(); foco = i; pintar(); alCambiar(); };
  const cerrar = () => { if (foco !== null) cambiar(null); };
  const mover = (i, d) => { guardar(); const c = lista[i]; c.poner(Math.max(0, c.salto(d, c.valor() ?? 0))); seleccion(); pintar(); alCambiar(); };
  const teclear = (c) => {
    if (foco === null || buf.length >= MAX_CIFRAS || (c === "," && (!lista[foco].decimal || buf.includes(",")))) return;
    buf = (buf === "" && c === "," ? "0" : buf === "0" && c !== "," ? "" : buf) + c;
    seleccion(); pintar();
  };
  const borrar = () => {
    if (foco === null) return;
    const v = lista[foco].valor();
    buf = (buf || (v == null ? "" : numTxt(v))).slice(0, -1); seleccion(); pintar();
  };

  const tecla = (hijo, fn, { etiqueta = null, clase = null } = {}) => alTocar(h("button", { class: ["tecla num", clase], "aria-label": etiqueta }, hijo), fn);
  const coma = tecla(",", () => teclear(","), { etiqueta: "Coma" });
  const otro = tecla("", () => cambiar(foco === 0 ? 1 : 0), { clase: "texto" });
  const ok = h("div", { class: "tecla-ok" }, conToque(h("button", { class: "tecla fuerte", "aria-label": aceptar.etiqueta }, icono("check", { tam: 30, grosor: 2.8 })), () => { guardar(); aceptar.alPulsar(); }));
  const n = (c) => tecla(c, () => teclear(c));
  const montar = () => poner(elTeclado,
    n("1"), n("2"), n("3"),
    tecla(icono("borrar", { tam: 24, grosor: 2 }), borrar, { etiqueta: "Borrar" }),
    n("4"), n("5"), n("6"), lista.length > 1 ? otro : ok,
    n("7"), n("8"), n("9"), lista.length > 1 ? ok : null,
    coma, n("0"), tecla(icono("chevron-abajo", { tam: 26, grosor: 2.2 }), cerrar, { etiqueta: "Cerrar teclado", clase: "plana" }));

  function usar(nuevos) {
    lista = nuevos; foco = null; buf = "";
    elTeclado.classList.toggle("uno", lista.length === 1);
    elCampos.style.gridTemplateColumns = `repeat(${lista.length}, minmax(0, 1fr))`;
    poner(elCampos, lista.map((c, i) => {
      const paso = (d) => alTocar(h("button", { class: "paso", "aria-label": (d > 0 ? "Más " : "Menos ") + c.etiqueta.toLowerCase() }, icono(d > 0 ? "mas" : "menos", { tam: 24, grosor: 2.4 })), () => mover(i, d), true);
      return h("div", { class: "campo-num" },
        h("button", { class: "valor", onClick: () => { if (foco !== i) cambiar(i); } }, h("span", { class: "n num" }), h("span", { class: "u" }, c.unidad)),
        h("div", { class: "pasos" }, paso(-1), paso(1)));
    }));
    montar(); pintar();
  }

  function pintar() {
    [...elCampos.children].forEach((el, i) => {
      const act = foco === i, t = act && buf ? buf : numTxt(lista[i].valor()), n = el.querySelector(".n");
      if (n.textContent !== t) n.textContent = t;
      n.classList.toggle("largo", t.length > 4);
      el.classList.toggle("activo", act);
      el.classList.toggle("apagado", foco !== null && !act);
      el.querySelector(".pasos").hidden = foco !== null;
      el.querySelector(".valor").setAttribute("aria-label", lista[i].etiqueta + ": " + t + " " + lista[i].unidad);
    });
    elTeclado.hidden = foco === null;
    if (foco === null) return;
    coma.disabled = !lista[foco].decimal;
    if (lista.length > 1) otro.textContent = lista[foco === 0 ? 1 : 0].corto;
  }

  // Teclado físico (iPad, ordenador)
  const fisico = (e) => {
    if (foco === null || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) teclear(e.key);
    else if (e.key === "," || e.key === ".") teclear(",");
    else if (e.key === "Backspace") borrar();
    else if (e.key === "Enter" && elCampos.contains(e.target)) { guardar(); aceptar.alPulsar(); }
    else return;
    e.preventDefault();
  };
  elCampos.addEventListener("keydown", fisico);
  elTeclado.addEventListener("keydown", fisico);

  usar(campos);
  return { campos: elCampos, teclado: elTeclado, abrir: cambiar, cerrar, guardar, anotar, usar, pintar, get abierto() { return foco !== null; } };
}
