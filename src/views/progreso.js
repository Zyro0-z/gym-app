// Progreso, en tres apartados que se eligen arriba: qué ejercicios suben y cuáles bajan, qué músculos se quedaron cortos en
// la semana y el peso. Cada uno cabe en una pantalla, o casi.
import { h, poner } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { vacio, segmentado } from "../ui/controles.js";
import { sparkline } from "../ui/graficas.js";
import { diagramaCuerpo, nivelDe, colorNivel } from "../ui/cuerpo.js";
import { fechaCorta, pctTxt, titularEjercicios, titularSemana } from "../ui/textos.js";
import { kgCorto, plural } from "../core/formato.js";
import { canon, sinTildes } from "../core/nombres.js";
import { lunesDe, masDias } from "../core/fechas.js";
import { gruposDeSemana, semanaInicial, primeraSemana } from "../core/semanal.js";
import { tendencias, marcasDiarias } from "../core/tendencias.js";
import { asignarMusculos } from "../core/musculos.js";
import { empezarEntreno } from "./entreno.js";
import { elegirRutina } from "./hoy-paneles.js";
import { vistaPesajes } from "./pesaje.js";
import { flechas } from "./comun.js";

const TOPE = 10;   // filas de «qué sube y qué baja»: más allá, las que menos cambian se ven en «Todos los ejercicios»

const APARTADOS = [{ valor: "ejercicios", texto: "Ejercicios" }, { valor: "musculos", texto: "Músculos" }, { valor: "peso", texto: "Peso" }], CLAVE = "gym-progreso";
const leerApartado = () => { try { const v = localStorage.getItem(CLAVE); return APARTADOS.some((a) => a.valor === v) ? v : null; } catch (e) { return null; } };
const guardarApartado = (v) => { try { localStorage.setItem(CLAVE, v); } catch (e) { /* sin localStorage: se abre por el primero */ } };

export function vistaProgreso(_p, app, pantalla) {
  const { store } = app, peso = vistaPesajes(null, app, { dentro: true });
  let cual = leerApartado() || APARTADOS[0].valor, lunes = null;   // lunes: semana que se mira; null, la de por defecto
  const def = {
    titulo: "Progreso", tituloOculto: true, grande: false,
    izquierda: () => segmentado(APARTADOS, cual, (v) => { cual = v; guardarApartado(v); def.render(pantalla.cuerpo); pantalla.scroll.scrollTop = 0; }, { etiqueta: "Apartado" }),
    render(c) {
      const A = store.analisis();
      if (cual === "peso") peso.render(c);
      else if (!A.sesiones.length) poner(c, vacio({ icono: "progreso", titulo: "Aún no hay datos", texto: "Cuando registres entrenamientos verás aquí tu progreso.", acciones: [{ texto: "Empezar entrenamiento", alPulsar: () => elegirRutina(app, { alElegir: (r) => empezarEntreno(r) }) }] }));
      else if (cual === "musculos") poner(c, h("div", { class: "pagina" }, h("section", { class: "bloque primero" }, bloqueSemana(A, app, lunes || semanaInicial(A.sesiones, A.hoy), (l) => { lunes = l; def.render(c); }))));
      else poner(c, h("div", { class: "pagina" }, bloqueEjercicios(A, app)));
    },
  };
  return def;
}

function bloqueEjercicios(A, app) {
  const t = tendencias(A), vistos = new Set(t.slice().sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, TOPE));
  return h("section", { class: "bloque primero" },
    h("header", { class: "cab-bloque" }, h("div", { class: "sobre" }, "Últimos 30 días"), h("h2", null, titularEjercicios(t))),
    h("div", { class: "filas" }, t.filter((e) => vistos.has(e)).map((e) => filaEjercicio(app, { ...e, tono: tonoDe(e.pct), valor: pctTxt(e.pct) })),
      h("button", { class: "fila-mas", onClick: () => app.nav.ir("marcas") }, "Todos los ejercicios", icono("chevron", { tam: 18, grosor: 2.4 }))));
}

const tonoDe = (pct) => (pct > 0 ? "sube" : pct < 0 ? "baja" : null);

/** Un ejercicio con su curva y una cifra a la derecha; lleva a su ficha. */
export function filaEjercicio(app, { k, nombre, valores, tono = null, valor }) {
  return h("button", { class: ["fila-ej", tono], onClick: () => app.nav.ir("ejercicio/" + encodeURIComponent(k)) },
    h("span", { class: "n" }, nombre), sparkline(valores, { ancho: 76, alto: 32, punto: 3.4, amplitud: .04 }), h("span", { class: "v num" }, valor));
}

/** Curva y 1RM (o repeticiones) de la última vez, para las listas que no miran un periodo. */
export function filaMarca(app, A, e) {
  const { unidad, puntos } = marcasDiarias(A, e.k), ult = puntos[puntos.length - 1];
  return filaEjercicio(app, { k: e.k, nombre: e.nombre, valores: puntos.slice(-8).map((p) => p.valor),
    valor: ult ? (unidad === "kg" ? kgCorto(Math.round(ult.valor * 10) / 10) + " kg" : ult.valor + " reps") : "" });
}

// ─────────── La semana por grupos ───────────

/** Cabecera de una semana con flechas para ir a las de al lado. */
export function cabSemana(A, lunes, titulo, cambiar) {
  const esta = lunesDe(A.hoy);
  return h("header", { class: "cab-bloque" },
    h("div", { class: "sobre" }, h("span", null, lunes === esta ? "Esta semana" : "Semana del " + (lunes.slice(0, 7) === A.hoy.slice(0, 7) ? +lunes.slice(8) : fechaCorta(lunes, A.hoy))),
      flechas("Semana", lunes > primeraSemana(A.sesiones, A.hoy), lunes < esta, (d) => cambiar(masDias(lunes, 7 * d)))),
    h("h2", null, titulo));
}

function bloqueSemana(A, app, lunes, cambiar) {
  const { store } = app, grupos = gruposDeSemana(A.C, A.series, lunes), max = Math.max(0, ...grupos.map((g) => g.n));
  const tope = Math.max(1, max, ...grupos.map((g) => g.max || 0)), regiones = new Map(store.estado.ajustes.grupos.map((g) => [canon(g.nombre), g.regiones || []]));
  const abrir = (g) => app.nav.ir("grupo/" + encodeURIComponent(g.grupo)), rango = (g) => (g.falta ? "falta" : g.pasa ? "pasa" : "bien");
  const m = asignarMusculos(store.estado.catalogo), pendientes = m.cambiados + m.sinCoincidencia.length;
  return [cabSemana(A, lunes, titularSemana(grupos), cambiar),
    diagramaCuerpo(grupos.map((g) => ({ nombre: g.grupo, tokens: regiones.get(canon(g.grupo)) || [], valor: g.n, g })), { etiqueta: "Series por grupo muscular", unidad: (v) => plural(v, "serie", "series"),
      color: ({ g }) => (!g.n ? null : g.min == null ? colorNivel(nivelDe(g.n, max)) : `var(--zona-${rango(g)})`), alTocar: ({ g }) => abrir(g) }),
    h("div", { class: "series-grupos dos" }, grupos.map((g) => filaSeries({ nombre: g.grupo, n: g.n, min: g.min, max: g.max, tope, rango: g.n && g.min != null ? rango(g) : null, alPulsar: () => abrir(g) }))),
    h("button", { class: "fila-mas", onClick: () => app.nav.ir("musculos") }, "Por músculo", pendientes ? h("span", { class: "c-warn" }, pendientes + " sin asignar") : null, icono("chevron", { tam: 18, grosor: 2.4 }))];
}

/** Series de un grupo sobre su objetivo: pista, franja del rango y punto donde está. */
export function filaSeries({ nombre, n, texto = String(n), min = null, max = null, tope, rango = null, alPulsar }) {
  const pct = (v) => (Math.min(v, tope) / tope) * 100 + "%";
  return h("button", { class: ["fila-series", rango, !n && "nada"], "aria-label": nombre + ": " + texto + (n === 1 ? " serie" : " series") + (min != null ? ", objetivo de " + min + " a " + max : ""), onClick: alPulsar },
    h("span", { class: "n" }, nombre),
    h("span", { class: "pista" }, min != null ? h("i", { class: "franja-obj", style: { left: pct(min), width: ((max - min) / tope) * 100 + "%" } }) : null,
      h("i", { class: "hechas", style: { width: pct(n) } }), h("i", { class: "punto", style: { left: pct(n) } })),
    h("span", { class: "v num" }, texto));
}

// ─────────── Todos los ejercicios ───────────

/** Todos los ejercicios hechos alguna vez, por grupo, con su 1RM de la última vez. */
export function vistaMarcas(_p, app) {
  const { store } = app;
  let q = "";
  return {
    titulo: "Ejercicios",
    render(c) {
      const A = store.analisis(), orden = store.estado.ajustes.grupos.map((g) => canon(g.nombre)), res = h("div");
      const buscador = h("input", { type: "search", class: "buscador", placeholder: "Buscar ejercicio", value: q, "aria-label": "Buscar ejercicio", autocomplete: "off", autocorrect: "off", spellcheck: false,
        onInput: (e) => { q = e.target.value; pintar(); } });
      const pintar = () => {
        const t = sinTildes(q), porG = new Map();
        for (const e of A.ejercicios) if (!t || sinTildes(e.nombre).includes(t)) { if (!porG.has(e.grupo)) porG.set(e.grupo, []); porG.get(e.grupo).push(e); }
        const pos = (g) => { const i = orden.indexOf(canon(g)); return i < 0 ? 99 : i; };
        poner(res, porG.size ? [...porG].sort((a, b) => pos(a[0]) - pos(b[0])).map(([g, es]) => h("section", { class: "bloque corto" }, h("h2", { class: "cab-lista" }, g),
          h("div", { class: "filas" }, es.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((e) => filaMarca(app, A, e))))) : h("p", { class: "nada-aqui" }, "Ningún ejercicio coincide."));
      };
      pintar();
      poner(c, h("div", { class: "pagina" }, buscador, res));
    },
  };
}
vistaMarcas.pestana = "progreso";
