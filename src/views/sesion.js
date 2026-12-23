// Una sesión: cuándo fue, cuánto se movió y cada ejercicio, serie a serie, frente a la vez anterior.
import { h, poner } from "../ui/dom.js";
import { icono } from "../ui/iconos.js";
import { vacio } from "../ui/controles.js";
import { abrirMenu } from "../ui/panel.js";
import { compartirTarjeta } from "../ui/tarjeta.js";
import { descansoTxt, diaYMes, fechaCorta, kgTotal, pctTxt, serieTxt } from "../ui/textos.js";
import { kgCorto, plural } from "../core/formato.js";
import { rpeTxt, esRpe } from "../core/rpe.js";
import { alinearAnteriores, descansosDe } from "../core/sesiones.js";
import { compararSesion } from "../core/objetivo.js";
import { datosTarjeta } from "../core/tarjeta.js";
import { totalesSesion } from "./comun.js";
import { editarSesion } from "./entreno.js";
import { pildoraHoras } from "./entreno/horas.js";

const TIPOS = { calentamiento: "calentamiento", fallo: "al fallo", descendente: "descendente" };

export function vistaSesion([id], app) {
  const { store } = app, buscar = () => store.estado.sesiones.find((s) => s.id === id);

  async function opciones(ancla) {
    const s = buscar(), est = store.estado;
    const v = await abrirMenu(ancla, [{ texto: "Editar", valor: "editar", icono: "lapiz" }, { texto: "Compartir", valor: "compartir", icono: "compartir" }, { texto: "Borrar", valor: "borrar", icono: "papelera", peligro: true }]);
    if (v === "editar") editarSesion(s);
    else if (v === "compartir") compartirTarjeta(app, datosTarjeta(s, compararSesion(s, est).filter((x) => x.record).map((x) => x.e.nombre), est.catalogo, est.pesajes));
    else if (v === "borrar" && (await app.confirmar("¿Borrar la sesión?", "Se borrará la sesión del " + fechaCorta(s.fecha, store.hoy()) + ".", "Borrar", true))) {
      const copia = JSON.parse(JSON.stringify(s));
      await store.borrarSesion(s.id);
      app.toast("Sesión borrada", { icono: "papelera", accion: { texto: "Deshacer", alPulsar: () => store.restaurarSesion(copia) } });
      app.nav.atras();
    }
  }

  return {
    titulo: () => { const s = buscar(); return s ? s.rutina || "Entrenamiento" : "Sesión"; },
    tituloAtras: "Sesión", grande: true,
    derecha: () => (buscar() ? h("button", { class: "btn-barra", "aria-label": "Opciones", onClick: (e) => opciones(e.currentTarget) }, icono("opciones")) : null),
    render(c) {
      const s = buscar(), est = store.estado;
      if (!s) { poner(c, vacio({ icono: "historial", titulo: "Sesión no encontrada", texto: "Puede que se haya borrado." })); return; }
      const { series, vol } = totalesSesion(s, est), d = descansosDe(s, est.catalogo);
      poner(c, h("div", { class: "pagina sesion" },
        h("p", { class: "ficha-nota num" }, [diaYMes(s.fecha, store.hoy()), plural(series, "serie", "series"), vol ? kgTotal(vol) : null].filter(Boolean).join(" · ")),
        d.media ? h("p", { class: "ficha-nota num" }, "Descanso " + descansoTxt(d.media) + (d.entre ? " · entre ejercicios " + descansoTxt(d.entre) : "")) : null,
        pildoraHoras(buscar, (x) => store.guardarSesion(x)),
        s.nota ? h("p", { class: "nota" }, s.nota) : null,
        compararSesion(s, est).map((x, i) => ejercicio(app, s, x, d.ejercicios[i].tras))));
    },
  };
}
vistaSesion.pestana = "historial";

/** `tras`: lo que descansaste después de cada serie; va entre esa y la siguiente. */
function ejercicio(app, s, { e, modo, pct, record, ant }, tras) {
  const juntos = e.grupoId ? s.ejercicios.filter((x) => x.grupoId === e.grupoId) : [], previas = alinearAnteriores(e.series, ant ? ant.series : []);
  const serie = (st, i) => h("span", { class: st.tipo === "calentamiento" && "c-2" },
    h("span", { class: "s" }, serieTxt(st, e, modo), tras[i] ? h("small", null, h("span", { class: "solo-lectores" }, "Descanso "), descansoTxt(tras[i])) : null),
    detalle(st, previas[i]));
  return h("section", { class: "ses-ej" },
    h("button", { class: "cab", onClick: () => app.nav.ir("ejercicio/" + encodeURIComponent(e.ejercicioId)) },
      h("span", { class: "n" }, e.nombre || e.ejercicioId, record ? h("span", { class: "c-ok", role: "img", "aria-label": "Récord" }, icono("trofeo", { tam: 16, grosor: 2 })) : null),
      h("span", { class: ["v num", pct > 0 && "c-ok", pct < 0 && "c-warn"] }, pct == null ? "" : pctTxt(pct))),
    juntos.length > 1 ? h("p", { class: "nota" }, "Superserie con " + juntos.filter((x) => x !== e).map((x) => x.nombre).join(" y ")) : null,
    h("div", { class: "series num" }, e.series.map(serie)),
    e.nota ? h("p", { class: "nota" }, e.nota) : null);
}

/** Bajo cada serie: su tipo, el RPE y lo que cambió frente a la misma serie de la vez anterior. */
function detalle(st, ant) {
  const dp = ant ? Math.round(((st.peso || 0) - (ant.peso || 0)) * 100) / 100 : 0, dr = ant && !(st.segundos > 0) ? (st.reps || 0) - (ant.reps || 0) : 0, d = dp || dr;
  const cambio = d ? h("span", { class: d > 0 ? "c-ok" : "c-warn" }, (d > 0 ? "+" : "−") + (dp ? kgCorto(Math.abs(dp)) + " kg" : plural(Math.abs(dr), "rep", "reps"))) : null;
  const antes = [TIPOS[st.tipo], esRpe(st.rpe) ? "@" + rpeTxt(st.rpe) : null].filter(Boolean).join(" ");
  return antes || cambio ? h("small", null, antes, antes && cambio ? " " : null, cambio) : null;
}
