// Peso corporal: panel para apuntarlo o corregirlo y la pantalla con todos los pesajes.
import { h, poner } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { vacio, segmentado, deslizable } from "../ui/controles.js";
import { graficaLinea } from "../ui/graficas.js";
import { abrirPanel } from "../ui/panel.js";
import { camposNumericos, campoNativo } from "../ui/teclado.js";
import { exito } from "../ui/haptica.js";
import { kg, fechaCorta, capital, diaYNumero } from "../ui/textos.js";
import { fmt, kgCorto, conSigno } from "../core/formato.js";
import { numDia, masDias } from "../core/fechas.js";
import { periodosPara } from "./comun.js";

const MIN = 20, MAX = 400, PASO = 0.1;
const r1 = (n) => Math.round(n * 10) / 10;

/** Apunta el peso de hoy (con el último como punto de partida) o corrige `existente`: { fecha, kg }. */
export function abrirPesaje(app, existente = null) {
  const { store } = app, hoy = store.hoy();
  const del = (dia) => store.estado.pesajes.find((p) => p.fecha === dia) || null;
  const ultimo = store.estado.pesajes.reduce((a, p) => (!a || p.fecha > a.fecha ? p : a), null);
  const visto = existente || del(hoy), v = { fecha: visto ? visto.fecha : hoy, kg: visto ? visto.kg : ultimo ? ultimo.kg : null };

  async function guardar(panel) {
    if (!(v.kg >= MIN && v.kg <= MAX)) { await app.alerta({ titulo: "Peso no válido", mensaje: "Escribe el peso en kg, por ejemplo 80,5." }); return; }
    const otro = del(v.fecha);
    if (otro && !(visto && otro.fecha === visto.fecha) && !(await app.confirmar("Ya hay un pesaje ese día", "Se sustituirá el de " + kg(otro.kg) + ".", "Sustituir"))) return;
    const quedan = store.estado.pesajes.filter((p) => p.fecha !== v.fecha && !(existente && p.fecha === existente.fecha));
    await store.guardarPesajes(quedan.concat([{ fecha: v.fecha, kg: r1(v.kg) }]).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)));
    exito(); panel.cerrar();
  }

  abrirPanel({ etiqueta: existente ? "Editar pesaje" : "Apuntar peso", render: (c, panel) => {
    const dia = h("span", { class: "etq" }), entrada = campoNativo("date", "Día", v.fecha, (f) => { v.fecha = f > hoy ? hoy : f; pintarDia(); });
    const pintarDia = () => { dia.textContent = v.fecha.slice(0, 7) === hoy.slice(0, 7) ? diaYNumero(v.fecha) : fechaCorta(v.fecha, hoy); entrada.value = v.fecha; };
    entrada.max = hoy; pintarDia();
    const boton = h("button", { class: "btn principal", onClick: () => { num.guardar(); guardar(panel); } }, "Guardar");
    const num = camposNumericos({ campos: [{ etiqueta: "Peso", unidad: "kg", corto: "Peso", decimal: true, valor: () => v.kg, poner: (n) => { v.kg = n; }, salto: (d, n) => r1(n + d * PASO) }],
      aceptar: { etiqueta: "Guardar", alPulsar: () => guardar(panel) }, alCambiar: () => { boton.hidden = num.abierto; } });
    c.append(h("div", { class: "cab" }, h("span", { class: "etq" }, "Peso"), h("span", { class: "dia" }, dia, icono("lapiz", { tam: 16, grosor: 2 }), entrada)), num.campos, boton, num.teclado);
    if (v.kg == null) num.abrir(0);
  } });
}

/** Curva del peso: cada pesaje es un punto y la línea, su media de 21 días (o los une, si aún no hay bastantes para la media). */
export function graficaPeso(A, dias = 0) {
  const P = A.peso.puntos, desde = dias ? masDias(A.hoy, -dias) : "", vistos = P.filter((p) => p.fecha > desde), p = vistos.length ? vistos : P.slice(-1);
  const medias = p.filter((x) => x.media != null), con = medias.length > 2;
  const pesados = p.map((x) => ({ x: x.dia, y: x.kg, fecha: fechaCorta(x.fecha), detalle: [fechaCorta(x.fecha, A.hoy), con && x.media != null ? "media " + fmt(x.media, 1) : null].filter(Boolean).join(" · ") }));
  return graficaLinea({ etiqueta: "Peso corporal", formato: (v) => fmt(v, 1), amplitud: .02, puntos: con ? medias.map((x) => ({ x: x.dia, y: x.media })) : pesados, nube: con ? pesados : [] });
}

const FASES = { bulk: "Volumen", cut: "Definición", mantener: "Mantenimiento" };

/**
 * Peso: el último, su ritmo según la fase, la curva y todos los pesajes (para corregirlos o borrarlos). `dentro`: es un
 * apartado de Progreso, así que apuntar va en una fila y no en la barra.
 */
export function vistaPesajes(_p, app, { dentro = false } = {}) {
  const { store } = app;
  let dias = null;
  const def = {
    titulo: "Peso", grande: true,
    derecha: () => h("button", { class: "btn-barra", "aria-label": "Apuntar peso", onClick: () => abrirPesaje(app) }, icono("mas")),
    render(c) {
      const A = store.analisis(), hoy = store.hoy(), P = A.peso.puntos, r = A.resumenPeso;
      if (!P.length) { poner(c, vacio({ icono: "bascula", titulo: "Sin pesajes", texto: "Apunta tu peso para ver la tendencia.", acciones: [{ texto: "Apuntar peso", alPulsar: () => abrirPesaje(app) }] })); return; }
      const ult = P[P.length - 1], periodos = periodosPara(numDia(hoy) - P[0].dia), tono = { verde: "c-ok", rojo: "c-bad", ambar: "c-warn" }[ult.color] || "c-2";
      if (dias == null && periodos.length) dias = periodos[0].valor;
      const fase = r.fase ? [FASES[r.fase.tipo], r.fase.desde ? "desde el " + fechaCorta(r.fase.desde, hoy) : null].filter(Boolean).join(" ") : null;
      poner(c, h("div", { class: ["pagina ficha peso", dentro && "dentro"] },
        h("div", { class: "ficha-cifra" }, h("span", { class: "k num" }, kgCorto(ult.kg)), h("span", { class: "u" }, "kg"), ult.ritmo != null ? h("span", { class: "gana num " + tono }, conSigno(r1(ult.ritmo), 1) + " kg/sem") : null),
        fase || r.cambio ? h("p", { class: "ficha-nota num" }, [fase, r.cambio ? conSigno(r1(r.cambio.dif), 1) + " kg" : null].filter(Boolean).join(" · ")) : null,
        P.length > 1 ? graficaPeso(A, dias || 0) : null,
        periodos.length ? segmentado(periodos, dias, (v) => { dias = v; def.render(c); }, { etiqueta: "Periodo" }) : null,
        h("div", { class: "filas" }, dentro ? h("button", { class: "fila-mas", onClick: () => abrirPesaje(app) }, "Apuntar peso", icono("mas", { tam: 20, grosor: 2.2 })) : null, P.slice().reverse().map((p) => deslizable(
          h("button", { class: "fila-dato", onClick: () => abrirPesaje(app, { fecha: p.fecha, kg: p.kg }) }, h("span", null, capital(fechaCorta(p.fecha, hoy))), h("span", { class: "v num" }, kg(p.kg))),
          async () => { await store.guardarPesajes(store.estado.pesajes.filter((x) => x.fecha !== p.fecha)); app.toast("Pesaje borrado", { icono: "papelera" }); })))));
    },
  };
  return def;
}
vistaPesajes.pestana = "hoy";
