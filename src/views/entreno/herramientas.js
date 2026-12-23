// Calculadora de discos: qué poner a cada lado de la barra.
import { h, poner } from "../../ui/dom.js";
import { seccion, lista, celda } from "../../ui/controles.js";
import { leerNumero, fmt } from "../../core/formato.js";
import { calcularDiscos, agrupar } from "../../core/discos.js";
import { gimnasioActivo } from "../../core/gimnasios.js";
import { E, aTexto } from "./estado.js";

const kgTxt = (v) => fmt(v, Number.isInteger(v) ? 0 : v * 10 === Math.round(v * 10) ? 1 : 2);

export function calculadoraDiscos(e) {
  const aj = gimnasioActivo(E.app.store.estado.ajustes);
  const ultimo = [...e.series].reverse().find((s) => leerNumero(s.peso) > 0);
  let total = ultimo ? leerNumero(ultimo.peso) : (aj.barra || 20) + 40;
  const campo = h("input", { class: "campo-fila num", type: "text", inputmode: "decimal", autocomplete: "off", value: aTexto(total), "aria-label": "Peso total en kg",
    style: { textAlign: "right", width: "96px" } });
  const res = h("div", { "aria-live": "polite" });
  const pintar = () => {
    const r = calcularDiscos(total, aj.barra ?? 20, aj.discos || []);
    if (r.error) { poner(res, h("p", { class: "seccion-pie", style: { padding: "0 var(--gutter)" } }, r.error + ".")); return; }
    const grupos = agrupar(r.porLado);
    poner(res,
      h("div", { class: "discos-vista", "aria-hidden": "true" },
        h("span", { class: "discos-barra" }), r.porLado.map((d) => h("span", { class: "disco", style: { "--alto": Math.round(28 + 52 * Math.min(1, d / 25)) + "px" } }, kgTxt(d)))),
      seccion({ cab: "Por lado", pie: r.falta > 0 ? "Con tus discos llegas a " + kgTxt(r.logrado) + " kg; faltan " + kgTxt(r.falta) + " kg." : "Barra de " + kgTxt(aj.barra ?? 20) + " kg." },
        lista(grupos.length ? grupos.map((g) => celda({ titulo: kgTxt(g.kg) + " kg", valor: "× " + g.n })) : [celda({ titulo: "Solo la barra" })])));
  };
  campo.addEventListener("input", () => { const v = leerNumero(campo.value); total = Number.isFinite(v) ? v : 0; pintar(); });
  E.app.abrirHoja({
    titulo: "Discos", alturas: ["grande"], cancelar: "Cerrar",
    render(c) { poner(c, seccion({}, lista([celda({ titulo: "Peso total", control: h("span", { class: "fila", style: { gap: "6px" } }, campo, h("span", { class: "c-2" }, "kg")) })])), res); pintar(); },
  });
}
