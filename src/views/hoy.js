// Hoy: qué toca entrenar (con lo que trabaja como portada), cómo va la semana y el peso. La portada y el botón salen de los
// datos y se pintan al momento; lo que necesita el análisis (la semana, el ritmo del peso y la fatiga) se rellena al llegar.
import { h, poner } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { vacio, anillo, chip, avisoCompacto } from "../ui/controles.js";
import { portada } from "../ui/portada.js";
import { sparkline } from "../ui/graficas.js";
import { colorRuta } from "../ui/tema.js";
import { mostrarInstalar, marcarVisto } from "../ui/instalar.js";
import { DIAS, diaYNumero, durCorta, fechaCorta, haceDias, reloj } from "../ui/textos.js";
import { canon } from "../core/nombres.js";
import { lunesDe, masDias } from "../core/fechas.js";
import { fmt, kgCorto, plural, conSigno } from "../core/formato.js";
import { cuentaSerie } from "../core/sesiones.js";
import { seriesPorMusculo } from "../core/musculos.js";
import { rutinaQueToca, ultimaDeRutina } from "../core/objetivo.js";
import { avisoDescarga } from "../core/fatiga.js";
import { sesionesOrdenadas, totalesSesion } from "./comun.js";
import { empezarEntreno, abrirEntreno, mostrarResumen, contarHechas } from "./entreno.js";
import { elegirRutina, verEjercicios } from "./hoy-paneles.js";
import { abrirPesaje } from "./pesaje.js";
import { importarCopia } from "./datos.js";
import { nuevaRutina } from "./editores.js";

const LETRAS = ["L", "M", "X", "J", "V", "S", "D"];
const suma = (ejercicios) => ejercicios.reduce((a, e) => a + e.series, 0);

export function vistaHoy(_p, app) {
  const { store } = app;
  let tictac = 0, elegida = null, mapa = null;
  // La rutina elegida a mano vale hasta que guardas una sesión o cambia el día
  const sello = () => store.hoy() + " " + store.estado.sesiones.length;
  const parar = () => clearInterval(tictac);
  const def = {
    titulo: "Hoy", tituloOculto: true, grande: false,
    izquierda: () => h("div", { class: "hoy-fecha" }, diaYNumero(store.hoy()), pasos(store.pasosHoy()), descarga(store)),
    derecha: () => botonAjustes(app),
    alMostrar: latir, alOcultar: parar, destruir: parar,
    render(c) {
      const est = store.estado;
      if (!est.rutinas.length && !est.sesiones.length && !est.borrador) {
        poner(c, vacio({ icono: "lista", titulo: "Crea tu primera rutina", texto: "Una rutina es la lista de ejercicios de un día de entrenamiento.",
          acciones: [{ texto: "Crear rutina", alPulsar: () => nuevaRutina(app) }, { texto: "Importar copia", estilo: "texto", alPulsar: () => importarCopia(app) }] }));
        return;
      }
      const A = store.analisis(), p = queToca();
      def._c = c;
      poner(c, h("div", { class: "vista-hoy", style: { "--ruta": colorRuta(est.rutinas, p.nombre) } },
        cubierta(p), botones(p), avisoInstalar(def, c), A ? avisoFatiga(A, app) : null, semana(A, p, store), peso(A, app)));
      latir();
    },
  };

  /** Lo que enseña la portada: el entreno en curso, el que has hecho hoy, la rutina que has elegido o la que toca. */
  function queToca() {
    const est = store.estado, b = est.borrador;
    if (b) {
      const ejercicios = b.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, series: e.series.length }));
      return { modo: "curso", nombre: b.rutina, ejercicios, meta: contarHechas(b) + " de " + plural(suma(ejercicios), "serie", "series") };
    }
    const mia = elegida && elegida.sello === sello() ? est.rutinas.find((r) => r.nombre === elegida.nombre) : null;
    const ses = mia ? null : sesionesOrdenadas(est).find((s) => s.fecha === store.hoy());
    if (ses) return { modo: "hecho", nombre: ses.rutina, ses, ejercicios: ses.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, series: e.series.filter(cuentaSerie).length })),
      meta: [ses.duracion ? durCorta(ses.duracion) : null, plural(totalesSesion(ses, est).series, "serie", "series")].filter(Boolean).join(" · ") };
    const rutina = mia || rutinaQueToca(est.rutinas, est.sesiones);
    if (!rutina) return { modo: "libre", nombre: null, ejercicios: [], meta: "" };
    const ejercicios = rutina.ejercicios.map((e) => ({ ejercicioId: e.ejercicioId, series: e.series || 3 })), ult = ultimaDeRutina(est.sesiones, rutina.nombre);
    return { modo: "toca", nombre: rutina.nombre, rutina, ejercicios,
      meta: ult ? haceDias(ult.fecha, store.hoy()) + (ult.duracion ? " · " + durCorta(ult.duracion) : "") : plural(ejercicios.length, "ejercicio", "ejercicios") + " · " + plural(suma(ejercicios), "serie", "series") };
  }

  const empezar = (p) => empezarEntreno(p.nombre);

  function cubierta(p) {
    const clave = JSON.stringify([p.nombre, p.ejercicios]), nombre = p.nombre || "Libre";
    if (!mapa || mapa.clave !== clave) mapa = { clave, el: portada(seriesPorMusculo(p.ejercicios, store.estado.catalogo)) };
    const [etiqueta, abrir] = { curso: ["Seguir con " + nombre, () => abrirEntreno()], hecho: ["Resumen de " + nombre, () => mostrarResumen(p.ses)],
      toca: ["Ejercicios de " + nombre, () => verEjercicios(app, p.rutina, () => empezar(p))], libre: ["Empezar un entreno libre", () => empezar(p)] }[p.modo];
    return h("button", { class: "hoy-portada", "aria-label": etiqueta + (p.meta ? ". " + p.meta : ""), onClick: abrir }, mapa.el,
      h("span", { class: "txt" },
        h("span", { class: ["nombre", nombre.length > 18 && "largo"] }, nombre, icono("chevron", { tam: 20, grosor: 2.6 })),
        h("span", { class: "meta num" }, p.modo === "hecho" ? icono("check", { tam: 18, grosor: 3.2 }) : null, p.meta)));
  }

  function botones(p) {
    if (p.modo === "curso") return h("div", { class: "hoy-botones solo" }, h("button", { class: "btn principal num", onClick: () => abrirEntreno() }, h("span", null, "Seguir · ", h("span", { dataset: { reloj: "1" } }))));
    const otra = () => elegirRutina(app, { marcada: p.nombre, alElegir: (nombre) => {
      if (nombre === null) { empezarEntreno(null); return; }
      elegida = { nombre, sello: sello() };
      app.nav.repintarActual();
    } });
    return h("div", { class: "hoy-botones" },
      p.modo === "hecho" ? h("button", { class: "btn principal suave", onClick: () => mostrarResumen(p.ses) }, "Ver resumen") : h("button", { class: "btn principal", onClick: () => empezar(p) }, "Empezar"),
      h("button", { class: "btn principal suave", "aria-label": "Otra rutina", onClick: otra }, icono("repetir", { tam: 24, grosor: 2 })));
  }

  /** Cronómetro del botón «Seguir», solo mientras se ve la pantalla. */
  function latir() {
    parar();
    const t = def._c && def._c.querySelector("[data-reloj]");
    const pintar = () => { const b = store.estado.borrador; if (b) t.textContent = reloj((Date.now() - b.inicio) / 1000); };
    if (t) { pintar(); tictac = setInterval(pintar, 1000); }
  }
  return def;
}

/** Engranaje de Ajustes, con un punto rojo si hay problemas en los datos. */
function botonAjustes(app) {
  const A = app.store.analisis(), mal = !!A && A.calidad.problemas > 0;
  return h("button", { class: "btn-barra ajustes", "aria-label": mal ? "Ajustes. Hay datos por revisar" : "Ajustes", onClick: () => app.nav.ir("ajustes") }, icono("ajustes", { tam: 24 }), mal ? h("i", { class: "punto" }) : null);
}

/** Pasos de hoy junto a la fecha (sin dato de hoy, nada). */
function pasos(n) {
  if (n === null) return null;
  const t = fmt(n, 0);
  return h("span", { class: "pasos num", role: "img", "aria-label": t + " pasos hoy" }, icono("pasos", { tam: 14 }), t);
}

function descarga(store) {
  const hoy = store.hoy(), b = (store.estado.ajustes.bloques || []).find((x) => canon(x.tipo) === "deload" && hoy >= x.inicio && hoy <= x.fin);
  return b ? chip("Descarga · " + fechaCorta(b.fin, hoy)) : null;
}

/** «Esta semana»: aro con las series frente al objetivo (y las que sumaría la sesión de hoy), los siete días y la racha. */
function semana(A, p, store) {
  const est = store.estado, hoy = store.hoy(), lunes = lunesDe(hoy), color = new Map();
  for (const s of sesionesOrdenadas(est)) if (s.fecha >= lunes && s.fecha <= masDias(lunes, 6)) color.set(s.fecha, colorRuta(est.rutinas, s.rutina));
  const dias = LETRAS.map((letra, i) => ({ letra, dia: masDias(lunes, i), nombre: DIAS[i] })), entrenados = dias.filter((d) => color.has(d.dia)).map((d) => d.nombre);
  const so = A && A.seriesObjetivo, grupos = new Set(so ? so.lista.map((o) => canon(o.grupo)) : []);
  const hechas = so ? so.lista.reduce((a, o) => a + o.hechas, 0) : A ? A.resumen.act.ser : 0, objetivo = so ? so.lista.reduce((a, o) => a + o.min, 0) : 0;
  const grupoDe = (id) => { const c = est.catalogo.find((x) => x.id === id); return canon((c && c.grupo) || ""); };
  const quedan = A && (p.modo === "toca" || p.modo === "curso") ? suma(p.ejercicios.filter((e) => !grupos.size || grupos.has(grupoDe(e.ejercicioId)))) : 0;
  const racha = A && A.racha.viva ? A.racha.racha : 0, pct = objetivo ? Math.round((hechas / objetivo) * 100) + " %" : A ? String(hechas) : "";
  return h("section", { class: "carta semana", "aria-label": "Esta semana" },
    h("div", { class: "cab" }, "Esta semana", racha ? h("span", { class: "racha num", "aria-label": plural(racha, "semana seguida", "semanas seguidas") }, icono("llama", { tam: 16, grosor: 2 }), plural(racha, "semana", "semanas")) : null),
    h("div", { class: "medio" },
      anillo({ frac: objetivo ? hechas / objetivo : 0, previsto: objetivo ? (hechas + quedan) / objetivo : 0, tam: 58, grosor: 6, ok: objetivo > 0 && hechas >= objetivo, etiqueta: objetivo ? pct + " de las series de la semana" : "Series de la semana", centro: h("span", { class: "num" }, pct) }),
      h("div", { class: "dias", role: "img", "aria-label": entrenados.length ? "Entrenado: " + entrenados.join(", ") : "Sin entrenos esta semana" },
        dias.map((d) => h("span", { class: ["dia-sem", color.has(d.dia) && "hecho", d.dia === hoy && "hoy"], style: color.has(d.dia) ? { "--dia": color.get(d.dia) } : null }, d.letra, h("i"))))),
    h("div", { class: "pie num" }, h("span", null, h("b", null, !A ? "–" : objetivo ? hechas + " / " + objetivo : String(hechas)), " series efectivas"), quedan ? h("b", { class: "suma" }, "+" + quedan + " hoy") : null));
}

/** Peso corporal: el último, su ritmo (o de cuándo es) y la curva. Toca para ver todos; + para apuntar. */
function peso(A, app) {
  const { store } = app, hoy = store.hoy();
  let ult = null;
  for (const x of store.estado.pesajes) if (!ult || x.fecha > ult.fecha) ult = x;
  const puntos = A ? A.peso.puntos.slice(-14) : [], fin = puntos[puntos.length - 1], ritmo = fin && fin.ritmo != null ? fin.ritmo : null;
  const detalle = !ult ? null : ritmo == null ? h("span", { class: "r num" }, haceDias(ult.fecha, hoy))
    : h("span", { class: ["r num", { verde: "c-ok", rojo: "c-bad" }[fin.color]] }, conSigno(Math.round(ritmo * 10) / 10, 1) + " kg/sem");
  return h("section", { class: "carta peso-hoy", "aria-label": "Peso" },
    ult ? h("button", { class: "ver", "aria-label": "Peso: " + kgCorto(ult.kg) + " kg. Ver todos", onClick: () => app.nav.ir("pesajes") },
      h("span", { class: "t" }, h("span", { class: "k num" }, kgCorto(ult.kg), h("small", null, " kg")), detalle),
      puntos.length > 2 ? sparkline(puntos.map((x) => (x.media != null ? x.media : x.kg)), { ancho: 132, alto: 44, punto: 4.5 }) : null) : h("span", { class: "vacia" }, "Peso"),
    h("button", { class: "mas", "aria-label": "Apuntar peso", onClick: () => abrirPesaje(app) }, icono("mas", { tam: 24, grosor: 2.4 })));
}

/** En Safari sin instalar: cómo añadirla a la pantalla de inicio (una vez, hasta «Entendido»). */
function avisoInstalar(def, c) {
  if (!mostrarInstalar()) return null;
  return h("div", { class: "seccion" }, avisoCompacto({ icono: "compartir", tono: "accent", titulo: "Añade la app a la pantalla de inicio", etiqueta: "Instalar la app",
    texto: "En Safari: Compartir › Añadir a pantalla de inicio.",
    acciones: [{ texto: "Entendido", alPulsar: () => { marcarVisto(); def.render(c); } }] }));
}

/** Fatiga acumulada: tira compacta; un toque propone una semana de descarga (todos los grupos) o posponer. */
function avisoFatiga(A, app) {
  const st = app.store, pos = st.estado.ajustes.avisoFatiga && st.estado.ajustes.avisoFatiga.pospuestoHasta;
  if (pos && pos > A.hoy) return null;
  let f = null;
  try { f = avisoDescarga(A.C, A.ejercicios, A.hoy); } catch (_) { return null; }
  if (!f) return null;
  const texto = f.ejercicios.slice(0, 2).map((x) => x.nombre + " −" + fmt(x.caida, 1) + " %").join(" · ");
  return h("button", { class: "carta tira-aviso", "aria-label": "Fatiga acumulada. " + texto, onClick: async () => {
    const r = await app.hojaAcciones({ mensaje: "Rendimiento por debajo de lo habitual dos sesiones seguidas", opciones: [{ texto: "Descarga 7 días", valor: "descarga" }, { texto: "Posponer 7 días", valor: "posponer" }] });
    if (r === "descarga") {
      await st.guardarAjustes((a) => { a.bloques = (a.bloques || []).concat([{ id: "b" + Date.now().toString(36), inicio: A.hoy, fin: masDias(A.hoy, 6), tipo: "deload", grupos: [] }]); });
      app.toast("Descarga hasta el " + fechaCorta(masDias(A.hoy, 6), A.hoy));
    } else if (r === "posponer") await st.guardarAjustes((a) => { a.avisoFatiga = { pospuestoHasta: masDias(A.hoy, 7) }; }, { analitico: false });
  } }, icono("aviso", { tam: 22 }), h("span", { class: "txt" }, h("b", null, "Fatiga acumulada"), h("span", null, texto)), icono("chevron", { tam: 18, grosor: 2.4 }));
}
