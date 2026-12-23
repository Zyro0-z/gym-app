// Háptica (docs/DISENO.md §4). En Safari 17.4+ un <input type="checkbox" switch> da un toque
// háptico al cambiar; se pulsa uno oculto. Si no existe, navigator.vibrate; si tampoco, nada.
let activa = true, label = null;

export function configurarHaptica(on) { activa = !!on; }

function interruptor() {
  if (label) return label;
  label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText = "position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  const i = document.createElement("input");
  i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1;
  label.appendChild(i);
  document.body.appendChild(label);
  return label;
}
const soportaSwitch = () => typeof navigator !== "undefined" && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && "ontouchend" in document;

function toque() {
  if (!activa) return;
  try {
    if (soportaSwitch()) {
      // El clic en la etiqueta enfoca el interruptor (WebKit enfoca un control con tabindex explícito): se devuelve
      // el foco a donde estaba para no cerrar el teclado ni la barra de teclado mientras se escribe una serie.
      const antes = document.activeElement, l = interruptor();
      l.click();
      if (document.activeElement === l.firstChild) {
        if (antes && antes !== document.body && antes.isConnected) antes.focus({ preventScroll: true }); else l.firstChild.blur();
      }
    }
    else if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(8);
  } catch (e) { /* sin háptica */ }
}

/** Cambio de selección: segmentado, stepper, arrastre por una gráfica. */
export const seleccion = () => toque();
/** Impacto: marcar una serie como hecha. */
export const impacto = () => { toque(); };
/** Éxito: terminar entrenamiento, nuevo récord, fin del descanso. */
export function exito() {
  if (!activa) return;
  if (!soportaSwitch() && navigator.vibrate) { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; try { navigator.vibrate([12, 60, 18]); } catch (e) {} return; }
  toque(); setTimeout(toque, 110);
}
/** Récord: tres toques seguidos, más largo que el de éxito. */
export function record() {
  if (!activa) return;
  if (!soportaSwitch() && navigator.vibrate) { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; try { navigator.vibrate([12, 50, 12, 50, 28]); } catch (e) {} return; }
  toque(); setTimeout(toque, 90); setTimeout(toque, 180);
}

/**
 * Botón que vibra al tocarlo con el dedo. Desde iOS 26.5 el interruptor pulsado por código ya no vibra: solo uno nativo que se
 * toque de verdad. Se pone uno transparente encima; el botón de debajo sigue siendo el del teclado y el lector de pantalla.
 * @returns {HTMLElement} lo que hay que poner en la página (el botón, o su envoltorio con el interruptor)
 */
export function conToque(boton, alPulsar) {
  boton.addEventListener("click", () => { impacto(); alPulsar(); });
  if (!activa || !soportaSwitch()) return boton;
  const i = document.createElement("input");
  i.type = "checkbox"; i.setAttribute("switch", ""); i.tabIndex = -1; i.setAttribute("aria-hidden", "true");
  i.addEventListener("click", () => alPulsar());
  const c = document.createElement("span");
  c.className = "con-toque"; c.append(boton, i);
  return c;
}
