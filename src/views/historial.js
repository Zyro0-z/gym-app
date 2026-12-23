// Historial: «¿qué hice?». Un mes con sus totales, el calendario con cada día del color de su rutina y la lista de sesiones.
import { h, poner } from "../ui/dom.js";
import { vacio } from "../ui/controles.js";
import { mapaCalor } from "../ui/calor.js";
import { colorRuta } from "../ui/tema.js";
import { capital, durCorta, fechaCorta, kgTotal, mesAnio } from "../ui/textos.js";
import { claveMes, menosMeses, numDia, finDeMes } from "../core/fechas.js";
import { fmt, plural } from "../core/formato.js";
import { sesionesOrdenadas, totalesSesion, abrirSesionDelDia, flechas } from "./comun.js";
import { empezarEntreno } from "./entreno.js";
import { elegirRutina } from "./hoy-paneles.js";

export function vistaHistorial(_p, app) {
  const { store } = app;
  let elegido = null;   // mes que se mira; null, el de la última sesión
  const sesiones = () => sesionesOrdenadas(store.estado), mes = () => { const s = sesiones(); return elegido || (s.length ? claveMes(s[0].fecha) : null); };
  const delMes = () => sesiones().filter((s) => claveMes(s.fecha) === mes());
  return {
    titulo: "Historial",
    tituloGrande: () => { const n = delMes().length; return !mes() ? "Historial" : n ? plural(n, "entreno", "entrenos") : "Sin entrenos"; },
    izquierda: () => { const m = mes(); return m ? h("div", { class: "sobre-barra" }, capital(m.slice(0, 4) === store.hoy().slice(0, 4) ? mesAnio(m).split(" ")[0] : mesAnio(m))) : null; },
    derecha: () => {
      const s = sesiones(), m = mes(), hoy = store.hoy();
      if (!m) return null;
      const primero = claveMes(s[s.length - 1].fecha), ultimo = claveMes(hoy > s[0].fecha ? hoy : s[0].fecha);
      return primero < ultimo ? flechas("Mes", m > primero, m < ultimo, (d) => { elegido = claveMes(menosMeses(m + "-01", -d)); app.nav.repintarActual(); }) : null;
    },
    render(c) {
      const est = store.estado, hoy = store.hoy(), m = mes(), lista = delMes();
      if (!m) { poner(c, vacio({ icono: "historial", titulo: "Sin entrenamientos", texto: "Aquí aparecerá cada sesión que registres.", acciones: [{ texto: "Empezar", alPulsar: () => elegirRutina(app, { alElegir: (r) => empezarEntreno(r) }) }] })); return; }
      const A = store.analisis(), color = new Map(), kilos = lista.reduce((a, s) => a + totalesSesion(s, est).vol, 0);
      for (const s of lista.slice().reverse()) if (!color.has(s.fecha)) color.set(s.fecha, colorRuta(est.rutinas, s.rutina));
      const dias = Math.min(numDia(finDeMes(m + "-01")), numDia(hoy)) - numDia(m + "-01") + 1, porSemana = lista.length / Math.max(1, dias / 7);
      const fila = (s) => {
        const t = totalesSesion(s, est);
        return h("button", { class: "fila-ses", style: { "--ruta": colorRuta(est.rutinas, s.rutina) }, onClick: () => abrirSesionDelDia(app, [s]) },
          h("span", { class: "casilla con num", "aria-label": fechaCorta(s.fecha) }, String(+s.fecha.slice(8))),
          h("span", { class: "t" }, h("span", { class: "n" }, s.rutina || "Entrenamiento"),
            h("span", { class: "d num" }, [s.duracion ? durCorta(s.duracion) : null, plural(t.series, "serie", "series"), t.vol ? kgTotal(t.vol) : null].filter(Boolean).join(" · "))));
      };
      poner(c, h("div", { class: "pagina historial" },
        lista.length ? h("p", { class: "ficha-nota num" }, [kilos ? fmt(kilos / 1000, 1) + " t" : null, fmt(porSemana, 1) + " por semana"].filter(Boolean).join(" · ")) : null,
        mapaCalor({ mes: m, hoy, color: (iso) => color.get(iso) || null, deload: (iso) => A.C.bloquesActivos(iso).some((b) => b.esDeload),
          etiquetaDia: (iso) => fechaCorta(iso) + ", entrenado", alPulsar: (iso) => abrirSesionDelDia(app, lista.filter((x) => x.fecha === iso), capital(fechaCorta(iso))) }),
        h("div", { class: "filas" }, lista.map(fila))));
    },
  };
}
