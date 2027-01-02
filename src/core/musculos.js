// Músculos y catálogo base. La taxonomía es la que usarán el volumen fraccional y el mapa corporal:
// cada ejercicio declara músculos principales (cuentan 1 serie) y secundarios (cuentan una fracción).
// El reparto principal/secundario del catálogo base es cualitativo (revisiones de EMG y biomecánica);
// se puede corregir ejercicio a ejercicio en Ajustes › Ejercicios.
import { canon } from "./nombres.js";
import { B } from "./catalogo-base-datos.js";

export const MUSCULOS = [
  { id: "pecho-clavicular", nombre: "Pecho superior (clavicular)", grupo: "Pecho" },
  { id: "pecho-esternal", nombre: "Pecho medio e inferior (esternal)", grupo: "Pecho" },
  { id: "deltoide-anterior", nombre: "Deltoides anterior", grupo: "Hombro" },
  { id: "deltoide-lateral", nombre: "Deltoides lateral", grupo: "Hombro" },
  { id: "deltoide-posterior", nombre: "Deltoides posterior", grupo: "Hombro" },
  { id: "manguito", nombre: "Manguito rotador", grupo: "Hombro" },
  { id: "triceps-largo", nombre: "Tríceps (cabeza larga)", grupo: "Tríceps" },
  { id: "triceps-lateral-medial", nombre: "Tríceps (lateral y medial)", grupo: "Tríceps" },
  { id: "biceps", nombre: "Bíceps", grupo: "Bíceps" },
  { id: "braquial", nombre: "Braquial y braquiorradial", grupo: "Bíceps" },
  { id: "antebrazo", nombre: "Antebrazo", grupo: "Antebrazo" },
  { id: "dorsal", nombre: "Dorsal ancho", grupo: "Espalda" },
  { id: "redondo", nombre: "Redondo mayor", grupo: "Espalda" },
  { id: "trapecio-superior", nombre: "Trapecio superior", grupo: "Espalda" },
  { id: "trapecio-medio", nombre: "Trapecio medio e inferior", grupo: "Espalda" },
  { id: "romboides", nombre: "Romboides", grupo: "Espalda" },
  { id: "erectores", nombre: "Erectores lumbares", grupo: "Espalda" },
  { id: "serrato", nombre: "Serrato anterior", grupo: "Pecho" },
  { id: "recto-abdominal", nombre: "Recto abdominal", grupo: "Core" },
  { id: "oblicuos", nombre: "Oblicuos", grupo: "Core" },
  { id: "recto-femoral", nombre: "Recto femoral", grupo: "Pierna" },
  { id: "vastos", nombre: "Vastos (cuádriceps)", grupo: "Pierna" },
  { id: "aductores", nombre: "Aductores", grupo: "Pierna" },
  { id: "gluteo-mayor", nombre: "Glúteo mayor", grupo: "Pierna" },
  { id: "gluteo-medio", nombre: "Glúteo medio", grupo: "Pierna" },
  { id: "isquiotibiales", nombre: "Isquiotibiales", grupo: "Pierna" },
  { id: "gemelos", nombre: "Gemelos", grupo: "Pierna" },
  { id: "soleo", nombre: "Sóleo", grupo: "Pierna" },
];
export const MUSCULO = new Map(MUSCULOS.map((m) => [m.id, m]));
export const nombreMusculo = (id) => (MUSCULO.has(id) ? MUSCULO.get(id).nombre : id);

// Alias de nombres que Sergio ya usa (nombre → nombre del catálogo base). Las claves se normalizan con `clave`.
const ALIAS_NOMBRES = {
  "Press plano": "Press plano con mancuernas", "Press plano (Manc)": "Press plano con mancuernas",
  "Press inclinado": "Press inclinado con mancuernas", "Press inclinado (Manc)": "Press inclinado con mancuernas",
  "Press banca (Barra)": "Press banca", "Press militar (Máquina)": "Press militar en máquina",
  "Press francés (Barra Z)": "Press francés", "Curl bíceps mancuernas": "Curl con mancuernas", "Curl bíceps": "Curl con mancuernas",
  "Extensión cuádriceps": "Extensión de cuádriceps", "Crunch abdominal (Polea alta)": "Crunch en polea alta",
  "Elevaciones laterales (Polea)": "Elevaciones laterales en polea", "Elevaciones laterales (Manc)": "Elevaciones laterales con mancuernas",
  "Aperturas polea (Baja a alta)": "Aperturas en polea baja a alta", "Aperturas polea": "Aperturas en polea",
  "Tríceps polea": "Extensión de tríceps en polea", "Tríceps polea alta (Cuerda)": "Extensión de tríceps en polea", "Tríceps polea alta cuerda": "Extensión de tríceps en polea",
  "Remo polea baja": "Remo en polea baja", "Pájaros (Máquina)": "Pájaros en máquina", "Bíceps polea baja": "Curl en polea baja",
  "Face-pull": "Face pull", "Remo pecho apoyado (Máquina)": "Remo pecho apoyado",
};
/** Clave de comparación: como `canon`, sin paréntesis (los usa Sergio para el material: «Press Plano (Manc)»). */
const clave = (n) => canon(n).replace(/[()]/g, "");
const ALIAS = Object.fromEntries(Object.entries(ALIAS_NOMBRES).map(([k, v]) => [clave(k), v]));

export const CATALOGO_BASE = B.map(([nombre, grupo, p, s, x]) => ({ id: canon(nombre), nombre, grupo, unilateral: !!x.unilateral, tipoAncla: "peso",
  tipoMaterial: x.material || null, incremento: null, rangoReps: null, top: false, musculos: { p, s }, ...(x.modoCarga ? { modoCarga: x.modoCarga } : {}), ...(x.implementos ? { implementos: x.implementos } : {}) }));
const POR_ID = new Map(CATALOGO_BASE.map((c) => [c.id, c]));

/** Entrada del catálogo base para un nombre (o id), o null. */
export function baseDe(nombre) {
  const k = clave(nombre);
  if (POR_ID.has(k)) return POR_ID.get(k);
  if (ALIAS[k]) return POR_ID.get(canon(ALIAS[k])) || null;
  const entre = (String(nombre).match(/\([^)]*\)/g) || []).join(" ");
  if (/asist/i.test(canon(entre))) return null;   // «Dominadas supinas (asistidas)» no es «Dominadas supinas»: la carga se resta, no se suma
  const sinParentesis = clave(String(nombre).replace(/\([^)]*\)/g, ""));
  return sinParentesis !== k && POR_ID.has(sinParentesis) ? POR_ID.get(sinParentesis) : null;
}

/**
 * Cuántas pesas lleva la carga apuntada: 2 si se apunta el peso de una mancuerna y se usan dos a la vez.
 * Lo elegido en el ejercicio manda; si no, el catálogo base; si no, «mancuernas» en plural en el nombre (sin «por lado»).
 * Se calcula al leer, así que el histórico se recalcula sin migrar nada.
 */
export function implementosDe(ej) {
  if (!ej) return 1;
  if (ej.implementos === 1 || ej.implementos === 2) return ej.implementos;
  const b = (ej.nombre && baseDe(ej.nombre)) || (ej.id && baseDe(ej.id));
  if (b) return b.implementos || 1;
  return !ej.unilateral && /mancuernas/.test(canon(ej.nombre || ej.id || "")) ? 2 : 1;
}

const AISLAR = { min: 10, max: 15 }, COMPUESTO = { min: 8, max: 12 }, PEQUENO = { min: 12, max: 20 };
const ES_COMPUESTO = /^(press|remo|jalon|dominada|fondos|flexion|sentadilla|prensa|pesomuerto|zancada|hipthrust|stepup|buenosdias)/;
const NO_COMPUESTO = /^(pressfrances|pressjm|pallof|jalonconbrazosrectos)/;
/** Músculos que se trabajan con poco peso o recorrido corto: sus saltos de peso son grandes y piden más repeticiones. */
const PEQUENOS = new Set(["deltoide-lateral", "deltoide-posterior", "manguito", "gemelos", "soleo", "aductores", "recto-abdominal", "oblicuos", "antebrazo"]);
/**
 * Rango de repeticiones de un ejercicio: el que tenga puesto o, si no, uno según lo que es (8–12 en los de varias
 * articulaciones, 12–20 en laterales, posteriores, gemelos, aductores y core, 10–15 en el resto). null sin ficha o sin peso que subir.
 * Se calcula al leer: no se guarda en el ejercicio.
 */
export function rangoDe(ej) {
  if (!ej) return null;
  if (ej.rangoReps) return ej.rangoReps;
  if (ej.tipoAncla && ej.tipoAncla !== "peso") return null;
  const k = clave(ej.nombre || ej.id || ""), p = (ej.musculos && ej.musculos.p) || (baseDe(ej.nombre || ej.id || "") || { musculos: { p: [] } }).musculos.p;
  if (ES_COMPUESTO.test(k) && !NO_COMPUESTO.test(k)) return COMPUESTO;
  return p.some((m) => PEQUENOS.has(m)) ? PEQUENO : AISLAR;
}

/** Ejercicios del catálogo base que aún no están en `catalogo`. */
export const baseQueFalta = (catalogo) => {
  const ya = new Set(catalogo.map((c) => c.id));
  for (const c of catalogo) { const b = baseDe(c.nombre); if (b) ya.add(b.id); }   // «Press Banca (Barra)» ya cubre «Press banca»
  return CATALOGO_BASE.filter((c) => !ya.has(c.id));
};

/** Lleva los campos de músculos y carga del catálogo base a un ejercicio nuevo. */
export function conBase(ej) {
  const b = baseDe(ej.nombre);
  if (!b) return ej;
  return Object.assign({}, ej, { grupo: ej.grupo || b.grupo, unilateral: ej.unilateral || b.unilateral, tipoMaterial: ej.tipoMaterial || b.tipoMaterial,
    musculos: JSON.parse(JSON.stringify(b.musculos)) }, b.modoCarga ? { modoCarga: b.modoCarga } : {});
}

/**
 * Ejercicios del catálogo que trabajan el mismo músculo principal que `id` (para sustituirlo cuando la máquina está ocupada).
 * Primero los que comparten todos sus músculos principales, luego los que comparten alguno; a igualdad, por nombre.
 * Sin músculos principales declarados devuelve [].
 */
export function equivalentes(catalogo, id) {
  const base = catalogo.find((c) => c.id === id), p = base && base.musculos ? base.musculos.p : [];
  if (!p.length) return [];
  return catalogo.filter((c) => c.id !== id && c.musculos && c.musculos.p.some((m) => p.includes(m)))
    .map((c) => { const comun = c.musculos.p.filter((m) => p.includes(m)).length; return { c, comun, igual: comun === p.length && c.musculos.p.length === p.length }; })
    .sort((a, b) => (b.igual - a.igual) || (b.comun - a.comun) || a.c.nombre.localeCompare(b.c.nombre, "es"))
    .map((x) => x.c);
}

/**
 * Completa desde el catálogo base los ejercicios que no tienen músculos (junto con grupo, material y modo de carga si faltan). No toca lo que ya está asignado.
 * `sinCoincidencia` lista los ejercicios sin músculos que el catálogo base no conoce.
 * @returns {{catalogo:object[], cambiados:number, sinCoincidencia:object[]}}
 */
export function asignarMusculos(catalogo) {
  const sinCoincidencia = [];
  let cambiados = 0;
  const salida = catalogo.map((ej) => {
    const b = baseDe(ej.nombre) || baseDe(ej.id), faltanMus = !(ej.musculos && (ej.musculos.p.length || ej.musculos.s.length));
    if (!b) { if (faltanMus) sinCoincidencia.push(ej); return ej; }
    if (!faltanMus) return ej;
    cambiados++;
    const r = Object.assign({}, ej);
    if (faltanMus) Object.assign(r, { grupo: ej.grupo || b.grupo, tipoMaterial: ej.tipoMaterial || b.tipoMaterial, musculos: JSON.parse(JSON.stringify(b.musculos)) }, b.modoCarga && !ej.modoCarga ? { modoCarga: b.modoCarga } : {});
    return r;
  });
  return { catalogo: salida, cambiados, sinCoincidencia };
}

/**
 * Entradas del catálogo que son el mismo ejercicio del catálogo base con otro nombre («Press banca» y «Press Banca (Barra)»).
 * Se conserva la que lleva el nombre del catálogo base (o, si no está, la primera) y las demás se unen a ella.
 * @returns {{conservar:object, unir:object[]}[]}
 */
export function duplicadosBase(catalogo) {
  const grupos = new Map();
  for (const c of catalogo) { const b = baseDe(c.nombre) || baseDe(c.id); if (b) { const g = grupos.get(b.id) || []; g.push(c); grupos.set(b.id, g); } }
  const salida = [];
  for (const [id, g] of grupos) {
    if (g.length < 2) continue;
    const conservar = g.find((c) => c.id === id) || g[0];
    salida.push({ conservar, unir: g.filter((c) => c !== conservar) });
  }
  return salida;
}

/** La entrada conservada completa lo que le falta (rango de repeticiones, top set, descanso, incremento, estándar, nota) con lo de la descartada. */
export function fusionarAjustes(conservada, descartada) {
  const r = Object.assign({}, conservada);
  for (const k of ["rangoReps", "incremento", "notaFija", "descanso", "tipoAncla", "unilateral", "modoCarga", "implementos"]) if (r[k] == null && descartada[k] != null) r[k] = descartada[k];
  if (descartada.top) r.top = true;
  return r;
}

/** Series por músculo de una lista de ejercicios: 1 por serie en los principales y `fraccion` en los secundarios. */
export function seriesPorMusculo(ejercicios, catalogo, fraccion = 0.5) {
  const out = {};
  for (const e of ejercicios) {
    const c = catalogo.find((x) => x.id === e.ejercicioId), m = (c && c.musculos) || {};
    for (const x of m.p || []) out[x] = (out[x] || 0) + e.series;
    for (const x of m.s || []) out[x] = (out[x] || 0) + e.series * fraccion;
  }
  return out;
}
