// Semana a semana: volumen y series, racha, «hoy toca», series frente al objetivo semanal,
// reparto por grupo y balance por periodo.
import { canon } from "./nombres.js";
import { claveSemana, lunesDe, masDias, diaSemana, numDia, ddmm } from "./fechas.js";
import { fmt } from "./formato.js";
import { SEMANAS, GRUPOS_ESPERADOS, DIAS_SEMANA } from "./constantes.js";
import { esDescanso } from "./contexto.js";

export const sumVol = (ss) => ss.reduce((a, s) => a + s.volumen, 0);
export const sumSer = (ss) => ss.reduce((a, s) => a + s.series, 0);
export const deSemana = (SESIONES, ref) => { const k = claveSemana(ref); return SESIONES.filter((s) => s.dia && claveSemana(s.dia) === k); };

/** Las últimas SEMANAS semanas ISO (la última es la actual). */
export function ultimasSemanas(C, SESIONES, n = SEMANAS) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const ref = masDias(C.hoy, -7 * i);
    const ss = deSemana(SESIONES, ref);
    out.push({ clave: claveSemana(ref), etiqueta: ddmm(lunesDe(ref)), vol: sumVol(ss), ser: sumSer(ss), n: ss.length });
  }
  return out;
}

/** Lunes de la primera semana con sesiones (la de `hoy` si aún no hay ninguna). */
export const primeraSemana = (SESIONES, hoy) => SESIONES.reduce((m, s) => (s.dia && (!m || lunesDe(s.dia) < m) ? lunesDe(s.dia) : m), null) || lunesDe(hoy);

/** Semana que se enseña de entrada: la última cerrada (el domingo, la que termina) y nunca antes de la primera con sesiones. */
export function semanaInicial(SESIONES, hoy) {
  const esta = lunesDe(hoy), base = diaSemana(hoy) === 7 ? esta : masDias(esta, -7), primera = primeraSemana(SESIONES, hoy);
  return base < primera ? primera : base;
}

export function resumenSemana(C, SESIONES) {
  const act = deSemana(SESIONES, C.hoy), prev = deSemana(SESIONES, masDias(C.hoy, -7));
  const fiables = SESIONES.filter((s) => s.dur.fiable);
  const va = sumVol(act), vp = sumVol(prev);
  return {
    act: { vol: va, ser: sumSer(act), n: act.length }, prev: { vol: vp, ser: sumSer(prev), n: prev.length },
    deltaPct: vp > 0 ? ((va - vp) / vp) * 100 : null, primeraSemana: !(vp > 0) && va > 0,
    mediaDur: fiables.length ? fiables.reduce((a, s) => a + s.dur.min, 0) / fiables.length : null,
    fiables: fiables.length, total: SESIONES.length,
  };
}

/** Racha en semanas ISO: una semana sin ninguna sesión la corta. */
export function racha(C, SESIONES) {
  const conSesion = new Set();
  for (const s of SESIONES) if (s.dia) conSesion.add(claveSemana(s.dia));
  let n = 0, viva = false, semanasSinEntrenar = null;
  const ultima = SESIONES.filter((s) => s.dia)[0];
  if (ultima) {
    let cursor = lunesDe(ultima.dia);
    while (conSesion.has(cursor)) { n += 1; cursor = masDias(cursor, -7); }
    semanasSinEntrenar = Math.round((numDia(lunesDe(C.hoy)) - numDia(lunesDe(ultima.dia))) / 7);
    viva = semanasSinEntrenar <= 1;
  }
  const estado = !n ? "" : semanasSinEntrenar === 0 ? "viva" : semanasSinEntrenar === 1 ? "viva · falta esta semana" : "cortada hace " + semanasSinEntrenar + " semanas";
  const texto = !n ? "—" : n + (n === 1 ? " semana seguida · " : " semanas seguidas · ") + estado;
  return { racha: n, viva, semanasSinEntrenar, estado, texto };
}

/** «Hoy toca»: rutina del horario y su estado (descanso, pendiente, hecho, otra). */
export function hoyToca(C, SESIONES, progresionDe) {
  const diaHoy = diaSemana(C.hoy);
  const esperado = C.horario.get(diaHoy);
  if (!esperado) return null;
  const logsHoy = SESIONES.filter((s) => s.dia === C.hoy);
  const descanso = esDescanso(esperado);
  const coincide = logsHoy.filter((s) => canon(s.plantilla) === canon(esperado));
  const estado = descanso ? "descanso" : !logsHoy.length ? "pendiente" : coincide.length ? "hecho" : "otra";
  const pl = C.plantillas.get(canon(esperado));
  const porG = new Map();
  if (pl) for (const e of pl.ejercicios) porG.set(C.grupoDe(e.k), (porG.get(C.grupoDe(e.k)) || 0) + e.target);
  const gHoy = Array.from(porG.entries()).sort((a, b) => b[1] - a[1])[0];
  const plSub = estado === "pendiente" || estado === "hecho" ? pl : null;
  const enDescarga = (k) => { const b = C.bloqueProtector(C.grupoDe(k), C.hoy); return !!(b && b.esDeload); };   // en descarga no se pide subir
  const subidas = plSub ? plSub.ejercicios.filter((e) => !enDescarga(e.k)).map((e) => progresionDe(e.k)).filter((p) => p && p.clave === "sube") : [];
  return {
    dia: diaHoy, nombreDia: DIAS_SEMANA[diaHoy], esperado, descanso, estado, rutina: pl || null, grupo: gHoy ? gHoy[0] : null,
    objetivo: !descanso && pl ? pl.ejercicios.reduce((a, e) => a + e.target, 0) : null,
    hechas: sumSer(coincide.length ? coincide : logsHoy), logsHoy, coincide, subidas,
  };
}

/** Series de cada grupo (clave canónica) en la semana de `ref`. */
function seriesPorGrupo(TODAS, ref) {
  const k = claveSemana(ref), m = new Map();
  for (const x of TODAS) {
    if (!x.dia || claveSemana(x.dia) !== k) continue;
    const g = m.get(canon(x.grupo)) || { grupo: x.grupo, n: 0 };
    g.n += 1;
    m.set(canon(x.grupo), g);
  }
  return m;
}

/** Bloque de descarga que incluye el grupo algún día de la semana de `ref`, o null. */
function descargaEn(C, ref, grupo) {
  const lunes = lunesDe(ref);
  for (let i = 0; i < 7; i++) for (const b of C.bloquesActivos(masDias(lunes, i))) if (b.esDeload && C.protege(b, canon(grupo))) return b;
  return null;
}

/**
 * Series de cada grupo en la semana de `ref` frente a su objetivo: primero los que lo tienen, en su orden, y detrás el resto
 * de los entrenados (sin `min` ni `max`). `falta`: por debajo del mínimo sin estar en descarga.
 * @returns {{ grupo: string, n: number, min: number|null, max: number|null, falta: boolean, pasa: boolean }[]}
 */
export function gruposDeSemana(C, TODAS, ref) {
  const hechas = seriesPorGrupo(TODAS, ref), n = (g) => (hechas.get(canon(g)) || { n: 0 }).n;
  const con = C.volumenObj.map((o) => ({ grupo: o.grupo, n: n(o.grupo), min: o.min, max: o.max,
    falta: n(o.grupo) < o.min && !descargaEn(C, ref, o.grupo), pasa: n(o.grupo) > o.max }));
  const vistos = new Set(con.map((x) => canon(x.grupo)));
  return con.concat([...hechas].filter(([k]) => !vistos.has(k)).map(([, g]) => ({ grupo: g.grupo, n: g.n, min: null, max: null, falta: false, pasa: false })));
}

/**
 * Cuánto de la semana está hecho: de cada grupo cuentan las series hasta su mínimo, para que lo que sobra en uno no tape lo que
 * falta en otro. `suma`: lo que añadiría la sesión de hoy con la misma regla.
 * @param {{grupo:string, hechas:number, min:number}[]} lista
 * @param {{grupo:string, series:number}[]} [hoy]
 */
export function avanceSemana(lista, hoy = []) {
  const r = { hechas: 0, objetivo: 0, suma: 0 };
  for (const o of lista) {
    const mas = hoy.reduce((a, x) => a + (canon(x.grupo) === canon(o.grupo) ? x.series : 0), 0), ya = Math.min(o.hechas, o.min);
    r.hechas += ya; r.objetivo += o.min; r.suma += Math.min(o.hechas + mas, o.min) - ya;
  }
  return r;
}

/** Series semanales por grupo frente al objetivo, con las previstas hasta el domingo. */
export function seriesObjetivo(C, SESIONES, TODAS) {
  if (!C.volumenObj.length) return null;
  const refAnt = masDias(C.hoy, -7);
  const sAct = seriesPorGrupo(TODAS, C.hoy), sAnt = seriesPorGrupo(TODAS, refAnt);
  const nDe = (m, g) => (m.get(canon(g)) || { n: 0 }).n;
  const prevista = new Map(), diasPrevistos = [], sinPlantilla = [];
  if (C.horario.size) {
    const hayLogHoy = SESIONES.some((s) => s.dia === C.hoy);
    const wd = diaSemana(C.hoy);
    for (let i = 0; i <= 7 - wd; i++) {
      const dia = masDias(C.hoy, i);
      if (i === 0 && hayLogHoy) continue;
      const rutina = C.horario.get(diaSemana(dia));
      if (!rutina || esDescanso(rutina)) continue;
      const pl = C.plantillas.get(canon(rutina));
      if (!pl) { sinPlantilla.push(rutina); continue; }
      let enDeload = false;
      for (const e of pl.ejercicios) {
        const g = canon(C.grupoDe(e.k));
        const deload = C.bloquesActivos(dia).some((b) => b.esDeload && C.protege(b, g));
        if (deload) enDeload = true;
        prevista.set(g, (prevista.get(g) || 0) + (deload ? Math.ceil(e.target / 2) : e.target));
      }
      diasPrevistos.push({ dia, wd: diaSemana(dia), rutina: pl.nombre, hoy: i === 0, deload: enDeload });
    }
  }
  const prevDe = (g) => prevista.get(canon(g)) || 0;
  // Semana cerrada: sólo hechas. Semana en curso: hechas + previstas al cierre.
  const estadoAnt = (n, o) => (n < o.min ? (descargaEn(C, refAnt, o.grupo) ? { estado: "deload" } : { estado: "debajo", faltan: o.min - n })
    : n > o.max ? { estado: "encima" } : { estado: "enRango" });
  const estadoCierre = (hechas, prev, o) => {
    const total = hechas + prev;
    if (total < o.min) return descargaEn(C, C.hoy, o.grupo) ? { estado: "deload" } : { estado: "noLlega", faltan: o.min - total };
    if (total > o.max) return { estado: "encima" };
    return { estado: prev ? "llegara" : "enRango" };
  };
  const lista = C.volumenObj.map((o) => {
    const hechas = nDe(sAct, o.grupo), previstas = prevDe(o.grupo), anterior = nDe(sAnt, o.grupo);
    return { grupo: o.grupo, min: o.min, max: o.max, hechas, previstas, anterior,
      cierre: estadoCierre(hechas, previstas, o), ant: estadoAnt(anterior, o), deloadHoy: !!descargaEn(C, C.hoy, o.grupo) };
  });
  const total = (o) => o.hechas + o.previstas;
  const conObj = new Set(C.volumenObj.map((o) => canon(o.grupo)));
  return {
    lista, semana: lunesDe(C.hoy), diasPrevistos, sinPlantilla,
    sinObjetivo: Array.from(sAct.entries()).filter(([k]) => !conObj.has(k)).map(([, g]) => ({ grupo: g.grupo, n: g.n })),
    noLlegan: lista.filter((o) => total(o) < o.min && !o.deloadHoy).length,
    encima: lista.filter((o) => total(o) > o.max).length,
    enDeload: lista.filter((o) => total(o) < o.min && o.deloadHoy).length,
  };
}

/** Series y volumen por grupo de la semana en curso, y grupos objetivo sin entrenar. */
export function grupoSemana(C, TODAS) {
  const kAct = claveSemana(C.hoy);
  const porGrupo = new Map();
  for (const x of TODAS.filter((x) => x.dia && claveSemana(x.dia) === kAct)) {
    const g = porGrupo.get(x.grupo) || { grupo: x.grupo, ser: 0, vol: 0 };
    g.ser += 1; g.vol += x.st.volumen;
    porGrupo.set(x.grupo, g);
  }
  const activosHoy = C.bloquesActivos(C.hoy);
  const conObjetivo = activosHoy.filter((b) => b.gruposTxt.length);
  let objetivo = GRUPOS_ESPERADOS;
  if (conObjetivo.length) {
    const v = new Set(); objetivo = [];
    for (const b of conObjetivo) for (const g of b.gruposTxt) if (!v.has(canon(g))) { v.add(canon(g)); objetivo.push(g); }
  }
  return { lista: Array.from(porGrupo.values()).sort((a, b) => b.ser - a.ser),
    ausentes: porGrupo.size ? objetivo.map(C.nombreGrupo).filter((g) => !porGrupo.has(g)) : null, bloquesHoy: activosHoy };
}

/** Volumen de cada grupo en cada una de las semanas dadas. */
export function volumenPorGrupo(TODAS, semanas) {
  const grupos = Array.from(new Set(TODAS.map((x) => x.grupo))).sort();
  // Una pasada: suma por grupo y semana en el mismo orden que antes (el resultado es idéntico)
  const suma = new Map();
  for (const x of TODAS) {
    if (!x.dia) continue;
    const k = x.grupo + "\u0000" + claveSemana(x.dia);
    suma.set(k, (suma.has(k) ? suma.get(k) : 0) + x.st.volumen);
  }
  return grupos.map((g) => ({ grupo: g, semanas: semanas.map((s) => { const v = suma.get(g + "\u0000" + s.clave); return v === undefined ? 0 : v; }) }));
}

export const PERIODOS = {
  sem: { texto: "Esta semana", ok: (C, d) => claveSemana(d) === claveSemana(C.hoy) },
  "7d": { texto: "7 días", ok: (C, d) => d >= masDias(C.hoy, -6) },
  "30d": { texto: "30 días", ok: (C, d) => d >= masDias(C.hoy, -29) },
  all: { texto: "Todo", ok: () => true },
};

/** Series por grupo (clave canónica) en un periodo; los grupos conocidos empiezan en 0. */
export function balance(C, TODAS, periodo) {
  const P = PERIODOS[periodo] || PERIODOS.sem;
  const series = {};
  for (const g of C.conGrupo) series[canon(g.grupo)] = 0;
  let total = 0;
  for (const x of TODAS) {
    if (!x.dia || !P.ok(C, x.dia)) continue;
    const k = canon(x.grupo);
    series[k] = (series[k] || 0) + 1;
    total++;
  }
  return { series, total };
}

export { fmt };
