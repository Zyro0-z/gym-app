// Guía del sistema de diseño (#/guia, oculta): los componentes comunes, en claro y en oscuro.
import { h, poner } from "../ui/dom.js";
import { icono, NOMBRES_ICONOS } from "../ui/iconos.js";
import { seccion, lista, celda, segmentado, stepper, interruptor, chip, vacio, boton, anillo } from "../ui/controles.js";
import { graficaBarras, graficaLinea, sparkline } from "../ui/graficas.js";
import { mapaCalor } from "../ui/calor.js";
import { diagramaCuerpo } from "../ui/cuerpo.js";
import { abrirMenu } from "../ui/panel.js";
import { aplicarApariencia, temaEfectivo } from "../ui/tema.js";
import { kg, fechaCorta } from "../ui/textos.js";
import { masDias, numDia } from "../core/fechas.js";

const COLORES = ["--bg-grouped", "--cell", "--cell-2", "--campo", "--pista", "--label", "--label-2", "--linea", "--principal", "--accent", "--ok", "--warn", "--bad", "--rango-falta", "--rango-bien", "--rango-pasa"]
  .concat(Array.from({ length: 8 }, (_, i) => "--ruta-" + i));
const TAMANOS = [["--f-cifra", "52"], ["--f-large", "30"], ["--f-title", "22"], ["--f-body", "17"], ["--f-footnote", "13"]];

export function vistaGuia(_p, app) {
  let reps = 8, activo = true, periodo = 90;
  return {
    titulo: "Guía", grande: true,
    alOcultar: () => aplicarApariencia(app.store.estado.ajustes.apariencia),
    render(c) {
      const hoy = app.store.hoy(), muestra = (hijos) => h("div", { class: "fila", style: { flexWrap: "wrap" } }, hijos);
      const puntos = [76, 86.3, 86.7, 91, 91].map((y, i) => { const dia = masDias(hoy, -7 * (4 - i)); return { x: numDia(dia), y, fecha: fechaCorta(dia) }; });
      poner(c,
        seccion({ cab: "Tema de esta página" }, segmentado([{ valor: "light", texto: "Claro" }, { valor: "dark", texto: "Oscuro" }], temaEfectivo(), (v) => { document.documentElement.dataset.theme = v; app.nav.repintarActual(); }, { etiqueta: "Tema" })),
        seccion({ cab: "Colores" }, h("div", { class: "tarjeta" }, muestra(COLORES.map((v) => h("span", { class: "chip" }, h("span", { class: "punto", style: { background: `var(${v})` } }), v.slice(2)))))),
        seccion({ cab: "Tamaños de letra" }, h("div", { class: "tarjeta" }, TAMANOS.map(([v, n]) => h("div", { style: { fontSize: `var(${v})`, lineHeight: "1.2" } }, n + " pt")))),
        seccion({ cab: "Iconos" }, h("div", { class: "tarjeta" }, muestra(NOMBRES_ICONOS.map((n) => h("span", { title: n }, icono(n)))))),
        seccion({ cab: "Botones" }, h("button", { class: "btn principal" }, "Empezar"),
          h("div", { class: "fila", style: { flexWrap: "wrap", marginTop: "10px" } }, boton("Añadir", () => {}, { peq: true, icono: "mas" }), boton("Ver todo", () => {}, { peq: true, estilo: "gris" }), boton("Borrar", () => {}, { peq: true, estilo: "peligro" }), boton("Enlace", () => {}, { estilo: "texto", peq: true }))),
        seccion({ cab: "Lista", pie: "Pie de grupo de una línea." }, lista([
          celda({ icono: "lista", colorIcono: "var(--g-naranja)", titulo: "Rutinas", valor: "5", chevron: true, alPulsar: () => {} }),
          celda({ icono: "pesa", colorIcono: "var(--g-azul)", titulo: "Ejercicios", sub: "33 en el catálogo", chevron: true, alPulsar: () => {} }),
          celda({ icono: "vibrar", colorIcono: "var(--g-rosa)", titulo: "Háptica", control: interruptor(activo, (v) => { activo = v; }, "Háptica") }),
          celda({ icono: "repetir", colorIcono: "var(--g-verde)", titulo: "Repeticiones", control: stepper({ valor: reps, min: 1, max: 30, alCambiar: (v) => { reps = v; }, etiqueta: "repeticiones" }) }),
          celda({ icono: "papelera", colorIcono: "var(--bad)", titulo: "Desliza a la izquierda", sub: "Deslizar para borrar", alBorrar: () => app.toast("Borrado (ejemplo)") }),
        ], { iconos: true })),
        seccion({ cab: "Segmentado, etiquetas y anillo" }, segmentado([{ valor: 90, texto: "3 meses" }, { valor: 180, texto: "6 meses" }, { valor: 0, texto: "Todo" }], periodo, (v) => { periodo = v; }, { etiqueta: "Periodo" }),
          h("div", { class: "fila", style: { flexWrap: "wrap", marginTop: "14px" } }, chip("Bien", "ok"), chip("Aviso", "warn"), chip("Mal", "bad"), chip("Actual", "accent"), chip("Sin datos"),
            anillo({ frac: .62, tam: 58, grosor: 6, centro: h("span", { class: "num" }, "62"), etiqueta: "62 %" }), sparkline([3, 5, 4, 6, 7, 6, 8, 9]))),
        h("div", { class: "pagina ficha", style: { "--ruta": "var(--ruta-1)" } }, graficaLinea({ etiqueta: "1RM estimado", puntos, formato: (v) => kg(v) }),
          graficaBarras({ etiqueta: "Series por semana", banda: [12, 18], datos: [9, 16, 9, 20].map((valor, i) => ({ etiqueta: "S" + (i + 1), valor, clase: ["falta", "bien", "falta", "pasa"][i] })) }),
          mapaCalor({ mes: hoy.slice(0, 7), hoy, color: (iso) => (+iso.slice(8) % 3 ? null : `var(--ruta-${+iso.slice(8) % 8})`), deload: (iso) => +iso.slice(8) <= 3, alPulsar: () => {} }),
          diagramaCuerpo([{ nombre: "Pecho", tokens: ["pecho-*"], valor: 16 }, { nombre: "Espalda", tokens: ["dorsal-*", "redondo-*", "trapecio-*", "romboides-*"], valor: 8 }, { nombre: "Pierna", tokens: ["recto-femoral-*", "vastos-*", "isquiotibiales-*"], valor: 12 }], { unidad: (v) => v + " series" })),
        vacio({ icono: "bascula", titulo: "Sin pesajes", texto: "Apunta tu peso para ver la tendencia.", acciones: [{ texto: "Apuntar peso", alPulsar: () => {} }] }),
        seccion({ cab: "Capas" }, lista([
          celda({ titulo: "Hoja", estilo: "accion", alPulsar: () => hojaEjemplo(app) }),
          celda({ titulo: "Menú", estilo: "accion", alPulsar: (e) => abrirMenu(e.currentTarget, [{ texto: "Editar", valor: 1, icono: "lapiz" }, { texto: "Borrar", valor: 2, icono: "papelera", peligro: true }]) }),
          celda({ titulo: "Alerta", estilo: "accion", alPulsar: () => app.confirmar("¿Borrar la sesión?", "Esta acción no se puede deshacer.", "Borrar", true) }),
          celda({ titulo: "Hoja de acciones", estilo: "accion", alPulsar: () => app.hojaAcciones({ mensaje: "Press en máquina", opciones: [{ texto: "Cambiar ejercicio", valor: 1 }, { texto: "Quitar", valor: 3, peligro: true }] }) }),
          celda({ titulo: "Aviso", estilo: "accion", alPulsar: () => app.toast("Copia exportada") }),
        ])));
    },
  };
}
vistaGuia.pestana = "hoy";

function hojaEjemplo(app) {
  let peso = 80.5, cambiado = false;
  app.abrirHoja({
    titulo: "Hoja", alturas: ["media", "grande"], accion: { texto: "Guardar", alPulsar: () => { app.toast("Guardado (ejemplo)"); } }, sucio: () => cambiado,
    render(c) {
      poner(c, seccion({}, lista([celda({ titulo: "Peso", control: stepper({ valor: peso, min: 30, max: 250, paso: .1, formato: (v) => kg(v), alCambiar: (v) => { peso = v; cambiado = true; }, etiqueta: "peso" }) })])),
        seccion({}, lista(Array.from({ length: 14 }, (_, i) => celda({ titulo: "Fila " + (i + 1), valor: kg(80 - i * .2) })))));
    },
  });
}
