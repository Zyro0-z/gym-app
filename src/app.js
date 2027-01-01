// Arranque: tema, datos (con la migración si hace falta), navegación y service worker.
import { crearStore } from "./store.js";
import { crearNavegacion } from "./ui/navegacion.js";
import { aplicarApariencia, leerEspejoApariencia, alCambiarTema } from "./ui/tema.js";
import { configurarHaptica } from "./ui/haptica.js";
import { prepararSonido } from "./ui/sonido.js";
import { abrirHoja, cerrarHojaAbierta, hayCapaAbierta, alerta, confirmar, hojaAcciones, toast } from "./ui/capas.js";
import { h } from "./ui/dom.js";
import { iniciarCristal } from "./ui/cristal.js";
import { cargarCuerpo } from "./ui/cuerpo.js";
import { guardarMovimientos } from "./ui/movimiento.js";
import { VISTAS, PESTANAS } from "./views/indice.js";
import { iniciarEntreno, modalAbierto, minimizarSiAbierto, empezarEntreno, guardarEntrenoYa } from "./views/entreno.js";

const store = crearStore();
const ctx = {
  store, abrirHoja, cerrarHoja: cerrarHojaAbierta, alerta, confirmar, hojaAcciones, toast,
  hayCapaAbierta: () => hayCapaAbierta() || modalAbierto(),
  // «atrás» del sistema con una capa abierta: se cierra la hoja y se minimiza el entrenamiento
  alAtrasSistema: () => { cerrarHojaAbierta(); minimizarSiAbierto(); return false; },
};

// el estado :active de iOS necesita un manejador de touchstart; y el audio se desbloquea en un gesto
document.addEventListener("touchstart", () => {}, { passive: true });
// En cada toque (no solo el primero): si iOS interrumpió el audio, el siguiente gesto lo reanuda
document.addEventListener("pointerdown", prepararSonido, { capture: true, passive: true });
// Siempre al 100 %: Safari ignora user-scalable=no, así que se cortan el pellizco y sus gestos
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener("touchmove", (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

// Ningún guardado falla en silencio: si quien guardaba no trata el error, llega aquí. Lo que estaba abierto sigue abierto para repetirlo.
let avisando = false;
window.addEventListener("unhandledrejection", async (e) => {
  if (!e.reason || e.reason.name !== "NoGuardado") return;
  e.preventDefault(); console.error(e.reason.cause);
  if (avisando) return;
  avisando = true;
  await alerta({ titulo: "No se ha guardado", mensaje: "Vuelve a intentarlo." });
  avisando = false;
  if (ctx.nav) ctx.nav.refrescar();   // los controles vuelven a lo que hay guardado
});

async function arrancar() {
  aplicarApariencia(leerEspejoApariencia());
  cargarCuerpo().catch(() => {});
  let informe = null;
  try { informe = await store.cargar(); }
  catch (e) {
    console.error(e);
    document.getElementById("app").replaceChildren(h("div", { class: "vacio", style: { paddingTop: "30vh" } },
      h("h2", null, "No se pudieron abrir los datos"), h("p", null, String(e.message || e)), h("p", null, "Tus datos siguen guardados. Cierra la app del todo y vuelve a abrirla.")));
    return;
  }
  const a = store.estado.ajustes;
  aplicarApariencia(a.apariencia);
  configurarHaptica(a.apariencia.haptica !== false);

  const nav = crearNavegacion({ app: document.getElementById("app"), tabbar: document.getElementById("tabbar"), pestanas: PESTANAS, vistas: VISTAS, ctx });
  ctx.nav = nav;
  iniciarCristal();
  alCambiarTema(() => nav.refrescar());
  store.suscribir((tema) => {
    if (tema === "ajustes") { const ap = store.estado.ajustes.apariencia; aplicarApariencia(ap); configurarHaptica(ap.haptica !== false); }
    if (tema === "borrador" && document.body.classList.contains("con-modal")) return;   // el autoguardado al teclear no repinta el fondo; se repinta al cerrar el entreno
    nav.refrescar();
  });
  let ultimoDia = store.hoy();
  const alVolver = () => {
    if (document.visibilityState !== "visible") return;
    if (store.hoy() !== ultimoDia) { ultimoDia = store.hoy(); nav.refrescar(); }
    store.reanudarPuente();
    store.actualizarPasos();
  };
  document.addEventListener("visibilitychange", alVolver);
  window.addEventListener("pageshow", alVolver);
  window.addEventListener("online", () => store.reanudarPuente());
  await nav.iniciar(location.hash);
  store.reanudarPuente();
  store.actualizarPasos();
  iniciarEntreno(ctx);
  store.pedirPersistencia();
  registrarSW();
  // Con la app ya abierta y quieta, las animaciones de tus rutinas que falten
  setTimeout(() => guardarMovimientos(store.estado.rutinas.flatMap((r) => r.ejercicios.map((e) => e.ejercicioId))).catch(() => {}), 5000);
  // Solo bajo Playwright, para las pruebas
  if (navigator.webdriver) window.__gym = { store, nav, toast, confirmar: ctx.confirmar, entreno: { empezar: empezarEntreno, descartar: async () => { minimizarSiAbierto(); await store.guardarBorrador(null); } } };
}

/**
 * Service worker. Una versión nueva se instala en segundo plano y espera; la app muestra
 * «Actualización disponible · Recargar» y solo se activa cuando el usuario lo pide, después de
 * guardar el entrenamiento en curso. Al volver a la app se busca una versión nueva.
 */
function registrarSW() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  const habia = !!navigator.serviceWorker.controller;
  let recargando = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (habia && !recargando) { recargando = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").then((reg) => {
    // En la primera instalación no hay versión anterior que actualizar, aunque el service worker ya haya tomado el control
    const avisar = (sw) => { if (sw && reg.active && reg.active !== sw && navigator.serviceWorker.controller) avisoActualizacion(sw); };
    if (reg.waiting) avisar(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const sw = reg.installing;
      if (sw) sw.addEventListener("statechange", () => { if (sw.state === "installed") avisar(sw); });
    });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
}

let avisoPendiente = 0;
/** Con un entreno en curso el aviso espera: nada debe tapar la barra de series ni el descanso; sale al terminarlo o descartarlo. */
function avisoActualizacion(sw) {
  if (document.querySelector(".aviso-actualizacion") || avisoPendiente) return;
  if (store.estado.borrador) { avisoPendiente = setTimeout(() => { avisoPendiente = 0; avisoActualizacion(sw); }, 5000); return; }
  const el = h("div", { class: "aviso-actualizacion", role: "status" },
    h("span", null, "Actualización disponible"),
    h("button", { onClick: async () => { el.querySelector("button").disabled = true; try { await guardarEntrenoYa(); } catch (e) {} sw.postMessage({ tipo: "activar" }); } }, "Recargar"));
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("visible"));
}

arrancar();
