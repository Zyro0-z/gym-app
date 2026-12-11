// Ajustes › Datos › Puente con el Dashboard: token de GitHub (campo oculto), Conectar y Desconectar.
// El token se guarda solo en este iPhone, aparte de los datos: no entra en copias ni en el estado de la app.
import { h, poner } from "../ui/dom.js";
import { seccion, lista, celda } from "../ui/controles.js";
import { exito } from "../ui/haptica.js";
import { hoyISO } from "../core/fechas.js";
import { fechaCorta } from "../ui/textos.js";

const hhmm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");

/** Estado legible: sin conectar, sincronizado (con hora), pendiente o el error. */
export function textoPuente(e, hoy) {
  if (!e.conectado) return "Sin conectar";
  if (e.subiendo) return "Subiendo…";
  if (e.error) return "Error: " + e.error;
  if (e.pendiente) return "Pendiente de subir";
  if (!e.ultima) return "Sincronizado";
  const d = new Date(e.ultima), dia = hoyISO(d);
  return "Sincronizado · " + (dia === hoy ? "hoy" : fechaCorta(dia, hoy)) + " " + hhmm(d);
}

export function celdaPuente(app) {
  const e = app.store.puenteEstado();
  return celda({ icono: "compartir", colorIcono: "var(--g-azul)", titulo: "Puente con el Dashboard", sub: textoPuente(e, app.store.hoy()), chevron: true, alPulsar: () => abrirPuente(app) });
}

export function abrirPuente(app) {
  const { store } = app;
  const campo = h("input", { class: "campo-texto", type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: false, placeholder: "Token de GitHub", "aria-label": "Token de GitHub" });
  let ocupado = false;
  const conectar = async () => {
    if (ocupado) return;
    if (!campo.value.trim()) { await app.alerta({ titulo: "Falta el token", mensaje: "Pega el token de GitHub con acceso a Contents (lectura y escritura) en el repositorio dashboard-data." }); return; }
    ocupado = true;
    try { await store.conectarPuente(campo.value); campo.value = ""; exito(); app.cerrarHoja(); app.toast("Dashboard conectado"); }
    catch (e) { await app.alerta({ titulo: "No se pudo conectar", mensaje: e.message }); }
    ocupado = false;
  };
  const desconectar = async () => {
    if (!(await app.confirmar("¿Desconectar el Dashboard?", "Se borra el token de este iPhone. Lo que ya está en GitHub se queda como está.", "Desconectar", true))) return;
    try { await store.desconectarPuente(); app.cerrarHoja(); app.toast("Dashboard desconectado"); }
    catch (e) { await app.alerta({ titulo: "No se pudo desconectar", mensaje: e.message }); }
  };
  app.abrirHoja({ titulo: "Dashboard", cancelar: "Cerrar", alturas: ["media", "grande"], render: (c) => {
    const e = store.puenteEstado();
    poner(c,
      seccion({ cab: "Estado" }, lista([celda({ titulo: textoPuente(e, store.hoy()) })])),
      e.conectado ? null : seccion({ cab: "Token", pie: "Crea un token de acceso fino en GitHub, solo para el repositorio dashboard-data y con permiso Contents: lectura y escritura. Se guarda solo en este iPhone y no va en las copias." }, h("div", { class: "tarjeta" }, campo)),
      seccion({ pie: "Al terminar un entreno se sube un resumen de las últimas 60 sesiones para el Dashboard (fecha, rutina, duración, series, volumen y récords) y una copia completa de tus datos, gym/copia.json, al mismo repositorio privado. Esa copia se restaura con «Importar copia»." }, lista(e.conectado
        ? [celda({ titulo: "Desconectar", estilo: "destructiva", alPulsar: desconectar })]
        : [celda({ titulo: "Conectar", estilo: "accion", alPulsar: conectar })])));
  } });
}
