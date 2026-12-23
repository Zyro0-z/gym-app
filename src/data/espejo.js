// Réplica pequeña en localStorage de lo crítico (el entrenamiento a medias). iOS puede
// cerrar la app justo después de una escritura en IndexedDB; esta copia síncrona la cubre.
const CLAVE = "gym-espejo";
/** Devuelve si se ha podido escribir (sin localStorage queda IndexedDB). */
export function guardarEspejo(parcial) {
  try {
    const actual = leerEspejo() || {};
    localStorage.setItem(CLAVE, JSON.stringify(Object.assign(actual, parcial)));
    return true;
  } catch (e) { return false; }
}
export function leerEspejo() {
  try { const t = localStorage.getItem(CLAVE); return t ? JSON.parse(t) : null; } catch (e) { return null; }
}
