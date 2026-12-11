// Ajustes: «¿cómo lo cambio?». Lista de apartados con icono en cuadro de color.
import { h, poner } from "../ui/dom.js";
import { seccion, lista, celda, segmentado, interruptor } from "../ui/controles.js";
import { icono } from "../ui/iconos.js";
import { plural } from "../core/formato.js";
import { temaEfectivo } from "../ui/tema.js";
import { kg, reloj } from "../ui/textos.js";

export const VERSION = "3.0";

const NOM_TEMA = { auto: "Auto", claro: "Claro", oscuro: "Oscuro" };
const NOM_ACENTO = { azul: "Azul", indigo: "Índigo", morado: "Morado", rosa: "Rosa", rojo: "Rojo", naranja: "Naranja", verde: "Verde", grafito: "Grafito" };

export function vistaAjustes(_p, app) {
  const { store } = app;
  return {
    titulo: "Ajustes",
    render(c) {
      const est = store.estado, ec = store.estadoCopia(), aj = est.ajustes;
      let problemas = 0;
      try { problemas = store.analisis().calidad.problemas; } catch (e) {}
      const diasEnt = Object.values(aj.horario || {}).filter((v) => v && !/^descanso$/i.test(v)).length;
      const ultPeso = est.pesajes && est.pesajes.length ? est.pesajes.slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0] : null;
      const nObj = (aj.objetivos && aj.objetivos.seriesSemana || []).length;
      const nBloq = (aj.bloques || []).length, nMeso = (aj.mesociclos || []).length, nGrupos = (aj.grupos || []).length;
      const ap = aj.apariencia || {}, desc = aj.entreno && aj.entreno.descanso != null ? aj.entreno.descanso : 90;
      const nTablas = Object.keys(aj.estandares || {}).length;
      poner(c, 
        seccion({ cab: "Entrenamiento" }, lista([
          celda({ icono: "lista", colorIcono: "var(--accent)", titulo: "Rutinas", valor: String(est.rutinas.length), chevron: true, alPulsar: () => app.nav.ir("rutinas") }),
          celda({ icono: "calendario", colorIcono: "var(--g-indigo)", titulo: "Horario", valor: diasEnt ? diasEnt + " días/sem" : "Sin plan", chevron: true, alPulsar: () => app.nav.ir("horario") }),
          celda({ icono: "pesa", colorIcono: "var(--g-azul)", titulo: "Ejercicios", valor: String(est.catalogo.length), chevron: true, alPulsar: () => app.nav.ir("ejercicios") }),
          celda({ icono: "cronometro", colorIcono: "var(--warn-ink)", titulo: "Entrenamiento", valor: desc > 0 ? reloj(desc) : "Sin descanso", chevron: true, alPulsar: () => app.nav.ir("entrenamiento") }),
        ], { iconos: true })),
        seccion({ cab: "Planificación y cuerpo" }, lista([
          celda({ icono: "diana", colorIcono: "var(--ok-ink)", titulo: "Objetivos", valor: nObj ? nObj + " grupos" : "Ninguno", chevron: true, alPulsar: () => app.nav.ir("objetivos") }),
          celda({ icono: "bascula", colorIcono: "var(--g-morado)", titulo: "Peso corporal", valor: ultPeso ? kg(ultPeso.kg) : "Sin datos", chevron: true, alPulsar: () => app.nav.ir("cuerpo") }),
          celda({ icono: "capas", colorIcono: "var(--g-cian)", titulo: "Bloques", valor: nBloq ? String(nBloq) : "Ninguno", chevron: true, alPulsar: () => app.nav.ir("bloques") }),
          celda({ icono: "calendario", colorIcono: "var(--g-rosa)", titulo: "Mesociclos", valor: nMeso ? String(nMeso) : "Ninguno", chevron: true, alPulsar: () => app.nav.ir("mesociclos") }),
          celda({ icono: "cuerpo", colorIcono: "var(--g-azul)", titulo: "Grupos musculares", valor: String(nGrupos), chevron: true, alPulsar: () => app.nav.ir("grupos") }),
        ], { iconos: true })),
        seccion({ cab: "Personalización" }, lista([
          celda({ icono: "apariencia", colorIcono: "var(--g-morado)", titulo: "Apariencia", valor: (NOM_TEMA[ap.tema || "auto"] || "Auto") + " · " + (NOM_ACENTO[ap.acento || "azul"] || "Azul"), chevron: true, alPulsar: () => app.nav.ir("apariencia") }),
        ], { iconos: true })),
        seccion({ cab: "Datos y sistema" }, lista([
          celda({ icono: "datos", colorIcono: "var(--g-azul)", titulo: "Datos", valor: ec.avisar ? h("span", { class: "chip bad" }, h("span", { class: "punto" }), "Copia pendiente") : "Al día", chevron: true, alPulsar: () => app.nav.ir("datos") }),
          celda({ icono: "escudo", colorIcono: "var(--ok-ink)", titulo: "Calidad de los datos", valor: problemas ? h("span", { class: "chip bad" }, h("span", { class: "punto" }), plural(problemas, "aviso", "avisos")) : "Sin avisos", chevron: true, alPulsar: () => app.nav.ir("calidad") }),
          celda({ icono: "ajustar", colorIcono: "var(--tab-off)", titulo: "Avanzado", valor: nTablas ? plural(nTablas, "tabla", "tablas") : "Ligas", chevron: true, alPulsar: () => app.nav.ir("avanzado") }),
        ], { iconos: true })),
        h("p", { class: "pie-app" }, "Versión " + VERSION + " · " + plural(est.sesiones.length, "sesión", "sesiones")),
      );
    },
  };
}

const TEMAS = [{ valor: "auto", texto: "Automático" }, { valor: "claro", texto: "Claro" }, { valor: "oscuro", texto: "Oscuro" }];
const ACENTOS = [["azul", "Azul"], ["indigo", "Índigo"], ["morado", "Morado"], ["rosa", "Rosa"], ["rojo", "Rojo"], ["naranja", "Naranja"], ["verde", "Verde"], ["grafito", "Grafito"]];
const COLOR_ACENTO = {
  light: { azul: "#007AFF", indigo: "#5856D6", morado: "#AF52DE", rosa: "#FF2D55", rojo: "#FF3B30", naranja: "#FF9500", verde: "#34C759", grafito: "#8E8E93" },
  dark: { azul: "#0A84FF", indigo: "#5E5CE6", morado: "#BF5AF2", rosa: "#FF375F", rojo: "#FF453A", naranja: "#FF9F0A", verde: "#30D158", grafito: "#98989D" },
};

export function vistaApariencia(_p, app) {
  const { store } = app;
  const guardar = (f) => store.guardarAjustes((a) => f(a.apariencia), { analitico: false });
  return {
    titulo: "Apariencia",
    render(c) {
      const ap = store.estado.ajustes.apariencia;
      poner(c, 
        seccion({ cab: "Tema" }, lista([h("div", { class: "celda" }, h("div", { style: { flex: "1", padding: "8px 0" } },
          segmentado(TEMAS, ap.tema || "auto", (v) => guardar((x) => { x.tema = v; }), { etiqueta: "Tema" })))])),
        seccion({ cab: "Color de acento" }, lista([h("div", { class: "acentos", role: "radiogroup", "aria-label": "Color de acento" }, ACENTOS.map(([k, n]) =>
          h("button", { class: "circulo-acento", role: "radio", "aria-checked": String((ap.acento || "azul") === k), "aria-label": n,
            style: { background: COLOR_ACENTO[temaEfectivo()][k], color: COLOR_ACENTO[temaEfectivo()][k] }, onClick: () => guardar((x) => { x.acento = k; }) },
            (ap.acento || "azul") === k ? icono("check") : null)))])),
        seccion({ pie: "Un toque suave al marcar series, cambiar valores y terminar el descanso." }, lista([
          celda({ titulo: "Háptica", control: interruptor(ap.haptica !== false, (v) => guardar((x) => { x.haptica = v; }), "Háptica") }),
        ])),
      );
    },
  };
}
vistaApariencia.pestana = "ajustes";
