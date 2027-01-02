// Ficha de un ejercicio (cómo va su 1RM, qué toca la próxima vez y qué hiciste) y detalle de un grupo muscular.
import { h, poner } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { seccion, vacio, segmentado } from "../ui/controles.js";
import { graficaLinea, graficaBarras } from "../ui/graficas.js";
import { diagramaCuerpo } from "../ui/cuerpo.js";
import { imagenDe } from "../ui/imagen.js";
import { abrirMenu } from "../ui/panel.js";
import { colorRuta } from "../ui/tema.js";
import { fechaCorta, capital, serieTxt } from "../ui/textos.js";
import { kgCorto, plural } from "../core/formato.js";
import { canon } from "../core/nombres.js";
import { numDia, masDias, lunesDe } from "../core/fechas.js";
import { cuentaSerie } from "../core/sesiones.js";
import { nombreMusculo } from "../core/musculos.js";
import { gruposDeSemana } from "../core/semanal.js";
import { marcasDiarias } from "../core/tendencias.js";
import { rotacion, referenciaDe, objetivoSerie, mejorSerie } from "../core/objetivo.js";
import { prPorRango } from "../core/prescripcion.js";
import { sesionesOrdenadas, periodosPara } from "./comun.js";
import { filaMarca } from "./progreso.js";

const FILAS = 6, r1 = (v) => Math.round(v * 10) / 10;

export function vistaEjercicio([k], app) {
  const { store } = app;
  let dias = null, todas = false, sinImagen = false;
  const ficha = () => store.estado.catalogo.find((c) => c.id === k) || null;
  const nombre = () => {
    const c = ficha();
    if (c) return c.nombre;
    for (const s of store.estado.sesiones) for (const e of s.ejercicios) if (e.ejercicioId === k && e.nombre) return e.nombre;   // borrado del catálogo
    return "Ejercicio";
  };
  async function opciones(ancla) {
    const v = await abrirMenu(ancla, [ficha() && { texto: "Editar", valor: "editar", icono: "lapiz" }, { texto: "Cómo se calcula", valor: "ayuda", icono: "info" }].filter(Boolean));
    if (v === "editar") app.nav.ir("ejercicioCat/" + encodeURIComponent(k));
    else if (v === "ayuda") comoSeCalcula(app);
  }
  const def = {
    titulo: nombre, tituloAtras: "Ejercicio", grande: true,
    derecha: () => h("button", { class: "btn-barra", "aria-label": "Opciones", onClick: (e) => opciones(e.currentTarget) }, icono("opciones")),
    render(c) {
      const est = store.estado, A = store.analisis(), hoy = store.hoy(), cat = ficha();
      const hechas = sesionesOrdenadas(est).map((s) => ({ s, series: s.ejercicios.filter((e) => e.ejercicioId === k).flatMap((e) => e.series.filter(cuentaSerie)) })).filter((x) => x.series.length);
      const figura = gesto(cat);
      if (!hechas.length) { poner(c, figura ? h("div", { class: "pagina ficha" }, figura) : null, vacio({ icono: "pesa", titulo: "Sin sesiones", texto: "Aún no has registrado este ejercicio." })); return; }
      const rutina = rotacion(est.rutinas, est.sesiones).find((r) => r.ejercicios.some((e) => e.ejercicioId === k)) || null;
      const ref = referenciaDe(est, k, { rutina: rutina && rutina.nombre, hoy }), txt = (st) => serieTxt(st, { tipo: cat && cat.tipoAncla }, ref.modo);
      const obj = ref.ant ? objetivoSerie(ref.ant.series[0], ref) : null, color = colorRuta(est.rutinas, rutina ? rutina.nombre : hechas[0].s.rutina);
      poner(c, h("div", { class: "pagina ficha", style: { "--ruta": color } },
        figura,
        cabecera(marcasDiarias(A, k)),
        obj ? h("div", { class: "proxima" }, h("span", null, "Próxima vez"), h("b", { class: "num" }, txt(obj))) : null,
        tabla(hechas, txt, hoy), records(A), figura ? null : musculos(cat)));
    },
  };

  /** 1RM (o repeticiones) de la última vez, lo ganado en el periodo y la curva. */
  function cabecera({ unidad, puntos }) {
    if (!puntos.length) return null;
    const A = store.analisis(), hoy = store.hoy(), periodos = periodosPara(numDia(hoy) - numDia(puntos[0].dia));
    if (dias == null && periodos.length) dias = periodos[0].valor;
    const vistos = dias ? puntos.filter((p) => p.dia > masDias(hoy, -dias)) : puntos, p = vistos.length ? vistos : puntos.slice(-1), u = unidad === "kg" ? " kg" : " reps";
    const actual = r1(p[p.length - 1].valor), gana = r1(actual - r1(p[0].valor));
    return [h("div", { class: "ficha-cifra" }, h("span", { class: "k num" }, kgCorto(actual)), h("span", { class: "u" }, unidad === "kg" ? "kg 1RM" : "reps"),
      p.length > 1 ? h("span", { class: ["gana num", gana > 0 ? "c-ok" : gana < 0 ? "c-warn" : "c-2"] }, gana ? (gana > 0 ? "+" : "−") + kgCorto(Math.abs(gana)) + u : "=") : null),
    graficaLinea({ etiqueta: unidad === "kg" ? "1RM estimado por sesión" : "Mejor serie por sesión", formato: (v) => kgCorto(r1(v)),
      puntos: p.map((x) => ({ x: numDia(x.dia), y: x.valor, fecha: fechaCorta(x.dia), detalle: fechaCorta(x.dia, hoy) })),
      zonas: A.C.bloques.filter((b) => b.esDeload).map((b) => ({ x0: numDia(b.inicio), x1: numDia(b.fin) + 1 })) }),
    periodos.length ? segmentado(periodos, dias, (v) => { dias = v; def.render(def._c); }, { etiqueta: "Periodo" }) : null];
  }

  /** Una fila por sesión, con la mejor serie destacada. */
  function tabla(hechas, txt, hoy) {
    return [h("div", { class: "tabla-series" }, (todas ? hechas : hechas.slice(0, FILAS)).map(({ s, series }) => {
      const m = mejorSerie(series), mejor = m && m.rm > 0 ? m.serie : series.reduce((a, b) => (b.reps > a.reps ? b : a));
      return h("button", { onClick: () => app.nav.ir("sesion/" + encodeURIComponent(s.id)) }, h("span", { class: "f num" }, fechaCorta(s.fecha, hoy)),
        h("span", { class: "s num" }, series.map((st) => h("span", { class: st === mejor && "mejor" }, txt(st)))));
    })), hechas.length > FILAS && !todas ? h("button", { class: "fila-mas", onClick: () => { todas = true; def.render(def._c); } }, "Todas las sesiones", h("span", { class: "num" }, String(hechas.length))) : null];
  }

  function records(A) {
    const e = A.ejercicios.find((x) => x.k === k), porRango = e ? prPorRango(e) : [];
    return porRango.length > 1 ? h("section", { class: "bloque corto" }, h("h2", { class: "cab-lista" }, "Récords"),
      h("div", { class: "tabla-records" }, porRango.map((x) => h("div", null, h("span", null, x.rango.txt + (x.rango.id === "1" ? " rep" : " reps")), h("b", { class: "num" }, kgCorto(x.peso) + " × " + x.reps), h("span", { class: "num" }, fechaCorta(x.dia, A.hoy)))))) : null;
  }

  const trabaja = (cat) => { const m = cat && cat.musculos, p = (m && m.p) || []; return { p, s: ((m && m.s) || []).filter((x) => !p.includes(x)) }; };
  const nombres = ({ p, s }) => h("ul", null, p.map((x) => h("li", null, nombreMusculo(x))), s.map((x) => h("li", { class: "c-2" }, nombreMusculo(x))));

  /** La imagen del ejercicio junto a lo que trabaja. Si no tiene (o no carga), está el mapa al final de la ficha. */
  function gesto(cat) {
    const img = sinImagen ? null : imagenDe(k, { alt: nombre(), alFallar: () => { sinImagen = true; if (img.isConnected) def.render(def._c); } });
    return img && h("section", { class: "gesto" }, h("div", { class: "lienzo" }, img), nombres(trabaja(cat)));
  }

  function musculos(cat) {
    const { p, s } = trabaja(cat);
    if (!p.length && !s.length) return null;
    const zona = (valor) => (id) => ({ nombre: nombreMusculo(id), tokens: [id + "-*"], valor });
    return h("section", { class: "bloque corto trabaja" },
      diagramaCuerpo([...p.map(zona(2)), ...s.map(zona(1))], { etiqueta: "Músculos que trabaja", unidad: (v) => (v > 1 ? "principal" : "secundario") }),
      nombres({ p, s }));
  }
  const pinta = def.render;
  def.render = (c) => { def._c = c; pinta(c); };
  return def;
}
vistaEjercicio.pestana = "progreso";

function comoSeCalcula(app) {
  const p = (cab, t) => seccion({ cab }, h("p", { class: "texto-ayuda" }, t));
  app.abrirHoja({
    titulo: "Cómo se calcula", cancelar: null, alturas: ["media", "grande"],
    accion: { texto: "Listo", alPulsar: () => {} },
    render(c) {
      poner(c,
        p("1RM", "Es el peso que podrías levantar una vez, estimado con la fórmula de Epley: peso × (1 + repeticiones / 30). Solo cuentan las series de trabajo."),
        p("Próxima vez", "Una repetición más que la última vez con el mismo peso. Al llegar al máximo del rango, el siguiente peso, con las repeticiones que salen a igual 1RM; si el salto es grande, primero unas pocas más. En descarga, el mismo peso y el mínimo del rango."),
        p("Volver de un parón", "Si un músculo lleva más de 3 semanas sin trabajar, la primera vez que vuelves a cada ejercicio sale con un 10 % menos de peso y la mitad de las series. La siguiente, lo mismo que antes del parón, y después se sigue subiendo."),
        p("Descanso", "Lo que pasa entre marcar una serie y marcar la siguiente, menos lo que dura esta, unos 3 segundos por repetición. Más de 10 minutos no cuentan."));
    },
  });
}

/** Un grupo muscular: las series de cada semana frente a su objetivo y sus ejercicios. */
export function vistaGrupo([nombre], app) {
  const { store } = app, k = canon(nombre);
  return {
    titulo: capital(nombre), grande: true,
    render(c) {
      const A = store.analisis(), esta = lunesDe(A.hoy), desde = A.sesiones.reduce((m, s) => (s.dia && (!m || s.dia < m) ? s.dia : m), null) || A.hoy;
      const semanas = Array.from({ length: 8 }, (_, i) => masDias(esta, -7 * (7 - i))).filter((l, i) => l >= lunesDe(desde) || i > 5)
        .map((lunes) => ({ lunes, ...(gruposDeSemana(A.C, A.series, lunes).find((g) => canon(g.grupo) === k) || { n: 0, min: null, max: null }) }));
      const act = semanas[semanas.length - 1], ejs = A.ejercicios.filter((e) => canon(e.grupo) === k).sort((a, b) => b.ser - a.ser);
      poner(c, h("div", { class: "pagina ficha" },
        h("div", { class: "ficha-cifra" }, h("span", { class: "k num" }, String(act.n)), h("span", { class: "u" }, (act.n === 1 ? "serie" : "series") + " esta semana"),
          act.min != null ? h("span", { class: "gana num c-2" }, act.min + "–" + act.max) : null),
        graficaBarras({ etiqueta: "Series de " + nombre + " por semana", banda: act.min != null ? [act.min, act.max] : null,
          datos: semanas.map((s) => ({ etiqueta: fechaCorta(s.lunes), valor: s.n, detalle: "semana del " + fechaCorta(s.lunes) + ", " + plural(s.n, "serie", "series"), clase: s.min == null ? null : s.falta ? "falta" : s.pasa ? "pasa" : "bien" })) }),
        ejs.length ? h("div", { class: "filas" }, ejs.map((e) => filaMarca(app, A, e))) : h("p", { class: "nada-aqui" }, "Aún no has hecho ejercicios de este grupo.")));
    },
  };
}
vistaGrupo.pestana = "progreso";
