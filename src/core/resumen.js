// Datos del resumen al terminar un entrenamiento: titular, récords con su mejora y fatiga que merece aviso. Puro.

/** Titular de una línea: récords si los hay; si no, cuántos ejercicios mejoran; si no, sesión completada. */
export function titularResumen({ prs = 0, mejoran = 0 } = {}) {
  if (prs > 0) return prs === 1 ? "1 récord nuevo" : prs + " récords nuevos";
  if (mejoran > 0) return mejoran === 1 ? "1 ejercicio mejora" : mejoran + " ejercicios mejoran";
  return "Sesión completada";
}

/**
 * Récord de la sesión con lo que mejora al mejor valor anterior. null si no supera de verdad la marca
 * anterior (un empate con una sesión previa no es récord que enseñar).
 * @param {{rm:number|null, peso:number|null, e:{nombre:string, hist:{dia:string, mejorRM:number, series:{peso:number}[]}[]}}} p entrada de nuevosPR
 * @param {string} dia día de la sesión
 * @returns {null | {nombre:string, tipo:"e1RM"|"peso", valor:number, antes:number|null, mejora:number|null}}
 */
export function datosRecord(p, dia) {
  const previas = (p.e.hist || []).filter((x) => x.dia < dia);
  const rmAntes = previas.reduce((m, x) => Math.max(m, x.mejorRM || 0), 0) || null;
  if (p.rm && (!rmAntes || p.rm > rmAntes + 0.05)) return { nombre: p.e.nombre, tipo: "e1RM", valor: p.rm, antes: rmAntes, mejora: rmAntes ? p.rm - rmAntes : null };
  const pesoAntes = previas.reduce((m, x) => Math.max(m, ...(x.series || []).map((st) => st.peso || 0)), 0) || null;
  if (p.peso && (!pesoAntes || p.peso > pesoAntes)) return { nombre: p.e.nombre, tipo: "peso", valor: p.peso, antes: pesoAntes, mejora: pesoAntes ? p.peso - pesoAntes : null };
  return null;
}

/** Solo los ejercicios cuya caída de la primera a la última serie supera su umbral. */
export const fatigaAlta = (deriva) => deriva.filter((x) => x.d && x.d.alta);
