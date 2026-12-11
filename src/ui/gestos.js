// Copia literal de dashboard/js/lib/gestures.js (Zyro0-z/dashboard): misma lógica de gestos en las dos apps.
// Si se cambia allí, se copia aquí tal cual.

// Gestos táctiles (lógica pura): arrastrar un sheet hacia abajo para cerrarlo y deslizar filas para completar o borrar.
// Las unidades son píxeles y milisegundos (`event.timeStamp`).

/** Sheet: se cierra al soltar si bajó esta distancia (o el 30 % de su alto, lo que sea menor) o con un empujón rápido. */
export const SHEET_CLOSE_DISTANCE = 120;
export const SHEET_CLOSE_FRACTION = 0.3;
export const SHEET_FLICK_VELOCITY = 0.6; // px/ms
export const SHEET_FLICK_MIN = 40;

/** Desplazamiento mostrado al arrastrar un sheet: solo hacia abajo (hacia arriba no se mueve). */
export const sheetOffset = (dy) => Math.max(0, dy);

/** @returns {'close'|'snap'} */
export function sheetDragResult({ dy, dt, height }) {
  if (!(dy > 0)) return 'snap';
  const limit = Math.min(SHEET_CLOSE_DISTANCE, height > 0 ? height * SHEET_CLOSE_FRACTION : SHEET_CLOSE_DISTANCE);
  if (dy >= limit) return 'close';
  if (dt > 0 && dy >= SHEET_FLICK_MIN && dy / dt >= SHEET_FLICK_VELOCITY) return 'close';
  return 'snap';
}

/** Fila: distancia mínima al soltar para ejecutar la acción, recorrido máximo y umbral de intención. */
export const SWIPE_ACTION_DISTANCE = 72;
export const SWIPE_MAX = 120;
export const SWIPE_INTENT_PX = 8;
export const SWIPE_FLICK_VELOCITY = 0.5;
export const SWIPE_FLICK_MIN = 32;

/**
 * Intención del gesto tras moverse: horizontal si domina claramente el eje X; vertical si domina el Y (es scroll y se
 * abandona); null mientras no se haya movido lo bastante.
 * @returns {'horizontal'|'vertical'|null}
 */
export function swipeIntent(dx, dy) {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < SWIPE_INTENT_PX) return null;
  return ax > ay * 1.5 ? 'horizontal' : 'vertical';
}

/**
 * Desplazamiento mostrado: positivo = hacia la derecha (completar), negativo = hacia la izquierda (borrar). Solo en las
 * direcciones permitidas; pasado el recorrido máximo ofrece resistencia.
 */
export function swipeOffset(dx, { canComplete = true, canDelete = true } = {}) {
  if (dx > 0 && !canComplete) return 0;
  if (dx < 0 && !canDelete) return 0;
  const abs = Math.abs(dx);
  const eased = abs <= SWIPE_MAX ? abs : SWIPE_MAX + (abs - SWIPE_MAX) * 0.2;
  return Math.sign(dx) * eased;
}

/** @returns {'complete'|'delete'|null} */
export function swipeResult(dx, dt, { canComplete = true, canDelete = true } = {}) {
  const abs = Math.abs(dx);
  const fast = dt > 0 && abs >= SWIPE_FLICK_MIN && abs / dt >= SWIPE_FLICK_VELOCITY;
  if (abs < SWIPE_ACTION_DISTANCE && !fast) return null;
  if (dx > 0) return canComplete ? 'complete' : null;
  if (dx < 0) return canDelete ? 'delete' : null;
  return null;
}

/** Tirar para sincronizar: umbral al soltar, recorrido máximo mostrado y resistencia (el dedo recorre más que el contenido). */
export const PULL_THRESHOLD = 64;
export const PULL_MAX = 110;
export const PULL_RESISTANCE = 0.6;

/** Desplazamiento mostrado para un arrastre `dy` hacia abajo (0 si no es hacia abajo). */
export const pullOffset = (dy) => (dy > 0 ? Math.min(PULL_MAX, dy * PULL_RESISTANCE) : 0);

/** @returns {'idle'|'pulling'|'ready'} */
export function pullState(offset) {
  if (!(offset > 0)) return 'idle';
  return offset >= PULL_THRESHOLD ? 'ready' : 'pulling';
}

// ---------- Gestos de fila de Hoy y Pendientes (doble fase: pre-umbral y armado) ----------
// Derecha = «Hecho», izquierda = «Mañana» (posponer). Hasta el umbral solo se ve un fondo suave con el icono; al superarlo la fila
// queda «armada» (fondo sólido, icono mayor, etiqueta) y soltarla ejecuta la acción; soltar antes la devuelve a su sitio.

/** Mismo valor que el token `--swipe-threshold` (76 px); la interfaz lo lee del CSS y usa éste si no puede. */
export const ROW_SWIPE_THRESHOLD = 76;
/** Un toque que empieza a menos de esto del borde izquierdo es el gesto de «volver atrás» de iOS: no se toca. */
export const ROW_EDGE_GUARD = 20;
/** Distancia mínima para decidir la intención y tope a partir del cual un movimiento aún ambiguo se descarta. */
export const ROW_INTENT_MIN = 10;
export const ROW_INTENT_GIVE_UP = 24;
/** Tangente de 30°: el gesto solo es horizontal si se desvía de la horizontal como máximo 30°. */
export const ROW_INTENT_SLOPE = Math.tan(Math.PI / 6);
/** Recorrido máximo a partir del cual el dedo arrastra con resistencia. */
export const ROW_SWIPE_MAX_FACTOR = 1.6;

/** ¿El toque empieza en la zona reservada al sistema (borde izquierdo)? */
export const startsAtEdge = (clientX) => clientX < ROW_EDGE_GUARD;

/**
 * Intención tras moverse (dx, dy desde el punto de partida): 'horizontal' solo si la dirección está a ≤ 30° de la horizontal y
 * se superó la distancia mínima; 'vertical' (scroll: se abandona) si domina el eje Y o el movimiento sigue ambiguo (entre 30° y
 * 45°) pasado el tope; null mientras se decide.
 * @returns {'horizontal'|'vertical'|null}
 */
export function rowGestureIntent(dx, dy) {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const far = Math.max(ax, ay);
  if (far < ROW_INTENT_MIN) return null;
  if (ay > ax) return 'vertical';
  if (ay <= ax * ROW_INTENT_SLOPE) return 'horizontal';
  return far >= ROW_INTENT_GIVE_UP ? 'vertical' : null;
}

/**
 * Desplazamiento mostrado: positivo = derecha, negativo = izquierda; 0 en un sentido que la fila no ofrece. Lineal hasta
 * `max` (1,6 × umbral) y con resistencia después.
 */
export function rowGestureOffset(dx, { right = true, left = true } = {}, threshold = ROW_SWIPE_THRESHOLD) {
  if (dx > 0 && !right) return 0;
  if (dx < 0 && !left) return 0;
  const max = threshold * ROW_SWIPE_MAX_FACTOR;
  const abs = Math.abs(dx);
  return Math.sign(dx) * (abs <= max ? abs : max + (abs - max) * 0.2);
}

/** @returns {'none'|'pre'|'armed'} */
export function rowGesturePhase(offset, threshold = ROW_SWIPE_THRESHOLD) {
  const abs = Math.abs(offset);
  if (abs === 0) return 'none';
  return abs >= threshold ? 'armed' : 'pre';
}

/** Al soltar: la acción solo se ejecuta si la fila está armada (≥ umbral). @returns {'right'|'left'|null} */
export function rowGestureResult(offset, threshold = ROW_SWIPE_THRESHOLD) {
  if (rowGesturePhase(offset, threshold) !== 'armed') return null;
  return offset > 0 ? 'right' : 'left';
}

// ---------- Arrastrar un sheet desde el cuerpo ----------
// El cuerpo tiene su propio scroll: solo se arrastra el sheet si el contenido está arriba del todo y el dedo baja con una
// dirección más vertical que horizontal (así no choca con deslizar filas, que exige ≤ 30°). Hacia arriba es scroll normal.

/** Recorrido mínimo (px) antes de mover el sheet desde el cuerpo. */
export const SHEET_BODY_START = 6;

/**
 * @param {number} dx
 * @param {number} dy positivo = hacia abajo
 * @param {boolean} atTop el contenido bajo el dedo está arriba del todo
 * @returns {'drag'|'wait'|'ignore'} `wait`: va hacia abajo pero aún no llega al mínimo (se retiene el scroll sin mover el sheet)
 */
export function sheetBodyIntent(dx, dy, atTop) {
  if (!atTop || dy <= 0 || Math.abs(dx) > dy) return 'ignore';
  return dy >= SHEET_BODY_START ? 'drag' : 'wait';
}

// ---------- Píldora deslizante (pestañas y segmentados) ----------

/** Recorrido horizontal mínimo (px) para empezar a arrastrar la píldora; antes es un toque normal. */
export const PILL_DRAG_START = 6;

/** Posición de la píldora (px desde el borde del contenedor) con su centro bajo el dedo, sin salir de los segmentos. */
export function pillDragX(pointerX, width, min, max) {
  return Math.min(max, Math.max(min, pointerX - width / 2));
}

/**
 * Índice del segmento más cercano al centro de la píldora.
 * @param {number} center
 * @param {{x:number,w:number}[]} segments
 */
export function nearestSegment(center, segments) {
  let best = -1;
  let bestDist = Infinity;
  segments.forEach(({ x, w }, i) => {
    const dist = Math.abs(x + w / 2 - center);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  });
  return best;
}
