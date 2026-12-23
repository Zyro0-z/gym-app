// Store: el estado de la app (lo que hay en IndexedDB) más el análisis. Las vistas se suscriben y
// se repintan al cambiar algo. Cada escritura va primero a IndexedDB y solo después cambia el
// estado en memoria.
//
// El análisis se calcula en un Web Worker (src/worker/analisis.js) para no bloquear la interfaz:
//  · El primero, con la app abriéndose, se hace en el hilo principal: tarda menos que levantar el
//    Worker, y la primera pantalla ya sale completa. El Worker se crea con el primer cambio.
//  · analisis() devuelve al momento el último resultado disponible (o null si ha fallado) y, si
//    los datos o el día cambiaron, pide uno nuevo; al llegar se avisa con el tema "analisis".
//  · Solo hay una petición en curso; las que llegan mientras tanto se funden en una (las
//    obsoletas no se calculan). Una respuesta que no es la esperada se descarta.
//  · Sin Worker, o si falla, se calcula en el hilo principal sin error visible.
import * as repos from "./data/repos.js";
import { crearCopia, leerCopia, estadoCopia } from "./data/modelo.js";
import { modeloSinEjercicio, borradorSin, modeloConEjerciciosUnidos } from "./core/borrado.js";
import { analizar } from "./core/analisis.js";
import { rehidratar } from "./core/rehidratar.js";
import { hoyISO } from "./core/fechas.js";
import { resumenDashboard } from "./core/puente.js";
import { crearCliente, crearCola, RUTA, RUTA_COPIA } from "./data/puente.js";
import { RUTA_PASOS, validarPasos, pasosDe } from "./core/pasos.js";

const copiar = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

export function crearStore({ reloj = () => new Date(), usarWorker = true } = {}) {
  let estado = null, version = 0;
  let cache = null, cacheV = -1, cacheHoy = null;
  let worker = null, enCurso = null, otraVez = false, sigId = 0;
  const esperas = [];
  const subs = new Set();

  const avisar = (tema) => { for (const fn of [...subs]) { try { fn(tema); } catch (e) { console.error(e); } } };
  const cambio = (tema, analitico = true) => { if (analitico) version++; avisar(tema); };
  const alDia = () => !!cache && cacheV === version && cacheHoy === store.hoy();
  // Foto del modelo: las listas se copian (las sesiones se modifican en su sitio al guardar)
  const modelo = () => ({ sesiones: estado.sesiones.slice(), catalogo: estado.catalogo, rutinas: estado.rutinas, pesajes: estado.pesajes, ajustes: estado.ajustes });

  function crearWorker() {
    if (worker || !usarWorker || typeof Worker === "undefined") return worker;
    try {
      worker = new Worker(new URL("./worker/analisis.js", import.meta.url), { type: "module" });
      worker.onmessage = (e) => recibir(e.data);
      worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); romperWorker(); };
      worker.onmessageerror = () => romperWorker();
    } catch (e) { worker = null; usarWorker = false; }
    return worker;
  }
  function romperWorker() {
    try { if (worker) worker.terminate(); } catch (e) {}
    worker = null; usarWorker = false;
    const p = enCurso; enCurso = null;
    if (p) calcular();
  }
  function poner(A, v, hoy) {
    cache = A; cacheV = v; cacheHoy = hoy;
    document.documentElement.classList.toggle("calculando", !alDia());
    if (alDia()) for (const ok of esperas.splice(0)) ok(cache);
    avisar("analisis");
  }
  function recibir(d) {
    if (!enCurso || !d || d.id !== enCurso.id) return;      // respuesta obsoleta
    const p = enCurso; enCurso = null;
    if (d.error) { console.warn("Análisis en el Worker:", d.error); romperWorker(); calcular(); return; }
    poner(rehidratar(d.A, p.modelo), p.v, p.hoy);
    if (otraVez || !alDia()) { otraVez = false; calcular(); }
  }
  /** Pide el análisis de la versión actual si no lo hay ya (o en camino). */
  function calcular() {
    if (!estado || alDia()) return;
    const hoy = store.hoy(), v = version;
    if (enCurso) { if (enCurso.v !== v || enCurso.hoy !== hoy) otraVez = true; return; }
    document.documentElement.classList.add("calculando");
    const m = modelo();
    if (cache && crearWorker()) {
      enCurso = { id: ++sigId, v, hoy, modelo: m };
      try { worker.postMessage({ id: enCurso.id, modelo: m, hoy }); return; }
      catch (e) { enCurso = null; romperWorker(); }
    }
    try { poner(analizar(m, hoy), v, hoy); }
    catch (e) { console.error("Análisis:", e); }      // sin análisis se puede entrenar igual
  }

  // Puente con el Dashboard: el resumen sale del análisis; si el Worker no responde en 10 s, la subida queda pendiente
  const puente = crearCola({
    cliente: crearCliente(), leer: repos.leerPuente, escribir: repos.guardarPuente, avisar: () => avisar("puente"), ahora: () => reloj(),
    generar: async () => {
      let t;
      const A = await Promise.race([store.analisisFresco(), new Promise((_, no) => { t = setTimeout(() => no(new Error("El análisis tarda demasiado; se reintentará.")), 10000); })]);
      clearTimeout(t);
      // Copia completa (la misma que «Guardar copia en Archivos») junto al resumen: el historial no vive solo en el iPhone
      return { archivos: [{ ruta: RUTA, texto: JSON.stringify(resumenDashboard(A, reloj().toISOString()), null, 1) }, { ruta: RUTA_COPIA, texto: store.textoCopia() }],
        copia: { at: reloj().toISOString(), sesiones: estado.sesiones.length } };
    },
  });
  // Pasos de hoy (Atajo de iOS → salud/pasos.json): se leen con el token del puente; la última lectura buena queda en localStorage
  const LS_PASOS = "gym-pasos";
  let pasos = null, pasosAt = -Infinity, pasosEnCurso = null;
  try { pasos = validarPasos(localStorage.getItem(LS_PASOS) || ""); } catch (e) { /* sin localStorage */ }
  const marcarPuente = () => { try { puente.marcar(); } catch (e) { /* el puente nunca afecta al guardado */ } };

  const store = {
    get estado() { return estado; },
    hoy: () => hoyISO(reloj()),
    suscribir(fn) { subs.add(fn); return () => subs.delete(fn); },

    async cargar(opciones) { estado = await repos.cargar(opciones); version++; calcular(); return estado.informe; },

    /** Último análisis disponible (puede ser del cambio anterior mientras se calcula el nuevo) o null. */
    analisis() { calcular(); return cache; },
    /** ¿El análisis disponible corresponde a los datos y al día actuales? */
    analisisAlDia: alDia,
    /** Promesa con el análisis de los datos actuales (espera al Worker si hace falta). */
    analisisFresco() { calcular(); return alDia() ? Promise.resolve(cache) : new Promise((ok) => esperas.push(ok)); },
    /** "worker" o "hilo principal" (sin Worker o tras un fallo). */
    get modoAnalisis() { return usarWorker && typeof Worker !== "undefined" ? "worker" : "hilo principal"; },
    /** Solo para las pruebas: análisis síncrono en este hilo. */
    analisisSincrono() { return analizar(modelo(), store.hoy()); },

    async guardarAjustes(mutar, { analitico = true } = {}) {
      const a = copiar(estado.ajustes); mutar(a);
      await repos.guardarAjustes(a);
      const horarioCambia = JSON.stringify(a.horario) !== JSON.stringify(estado.ajustes.horario);
      estado.ajustes = a; cambio("ajustes", analitico);
      if (horarioCambia) marcarPuente();     // el Dashboard sigue el horario de gym-app
    },
    async guardarSesion(s) {
      await repos.guardarSesion(s);
      const i = estado.sesiones.findIndex((x) => x.id === s.id);
      if (i >= 0) estado.sesiones[i] = copiar(s); else estado.sesiones.push(copiar(s));
      cambio("sesiones"); marcarPuente();
      // Copia interna cada N sesiones nuevas (si falla, la sesión ya está guardada)
      if (i < 0) try {
        const n = await repos.contarSesionNueva(), cada = (estado.ajustes.copiasInternas && estado.ajustes.copiasInternas.cada) || 5;
        if (n >= cada) await repos.respaldoAuto(estado, "sesiones");
      } catch (e) { console.warn("Copia interna:", e); }
    },
    /** Vuelve a poner una sesión borrada (Deshacer): no cuenta como sesión nueva para las copias internas. */
    async restaurarSesion(s) {
      await repos.guardarSesion(s);
      estado.sesiones = estado.sesiones.filter((x) => x.id !== s.id).concat([copiar(s)]);
      cambio("sesiones"); marcarPuente();
    },
    async borrarSesion(id) {
      await repos.borrarSesion(id);
      estado.sesiones = estado.sesiones.filter((x) => x.id !== id);
      cambio("sesiones"); marcarPuente();
    },
    async guardarPesajes(p) { await repos.guardarPesajes(p); estado.pesajes = copiar(p); cambio("pesajes"); },
    async guardarMedidas(m) { await repos.guardarMedidas(m); estado.medidas = copiar(m); cambio("medidas", false); },
    async guardarMolestias(m) { await repos.guardarMolestias(m); estado.molestias = copiar(m); cambio("molestias", false); },
    async guardarRutinas(r) { await repos.guardarRutinas(r); estado.rutinas = copiar(r); cambio("rutinas"); },
    async guardarCatalogo(c) { await repos.guardarCatalogo(c); estado.catalogo = copiar(c); cambio("catalogo"); },
    /** El borrador del entrenamiento en curso no afecta al análisis. */
    async guardarBorrador(b) { await repos.guardarBorrador(b); estado.borrador = b ? copiar(b) : null; avisar("borrador"); },

    // ── copias ──
    textoCopia() { return JSON.stringify(crearCopia(estado, reloj().toISOString()), null, 1); },
    async marcarCopia() { await store.guardarAjustes((a) => { a.copia = { at: reloj().toISOString(), sesiones: estado.sesiones.length }; a.avisoCopia = { pospuestoHasta: null }; }, { analitico: false }); },
    /** La copia más reciente: la exportada a Archivos o la que sube el puente a GitHub (`nube: true`). */
    estadoCopia() {
      const a = estado.ajustes, pc = puente.estado().copia, nube = !!(pc && pc.at && (!a.copia || !a.copia.at || pc.at > a.copia.at));
      return Object.assign(estadoCopia(nube ? pc : a.copia, estado.sesiones.length, reloj().getTime(), a.avisoCopia && a.avisoCopia.pospuestoHasta), { nube });
    },
    /** Lee una copia (lanza Error con el motivo) sin aplicarla. */
    leerCopia(texto) { return leerCopia(texto, { ahora: reloj().toISOString() }); },
    /** Sustituye todo por la copia `m`; los datos actuales quedan en «respaldo-importacion» y en las copias internas. */
    async importar(m, motivo = "importar", borrador = null) {
      await repos.reemplazarTodo(m, estado, motivo);
      await store.guardarBorrador(borrador);
      estado = Object.assign({}, estado, { sesiones: copiar(m.sesiones), catalogo: copiar(m.catalogo), rutinas: copiar(m.rutinas), pesajes: copiar(m.pesajes), medidas: copiar(m.medidas || []), molestias: copiar(m.molestias || []), ajustes: copiar(m.ajustes) });
      cambio("todo"); marcarPuente();
    },
    /** Deja la app sin sesiones, pesajes, medidas, rutinas ni borrador. Conserva ajustes y catálogo; antes guarda una copia interna. */
    async borrarTodo() {
      await store.importar({ sesiones: [], catalogo: estado.catalogo, rutinas: [], pesajes: [], medidas: [], molestias: [], ajustes: estado.ajustes }, "borrar");
    },
    /** Borra un ejercicio de sesiones, rutinas, catálogo y entreno en curso en una sola operación; antes guarda una copia interna. */
    /** Renombra o une ejercicios (Map: id viejo → { id, nombre }) en una sola operación; antes guarda una copia interna. */
    async unirEjercicios(mapa, catalogo) {
      const r = modeloConEjerciciosUnidos(estado, mapa, catalogo);
      await store.importar(r.modelo, "ejercicio", r.borrador);
    },
    async borrarEjercicio(id) {
      await store.importar(modeloSinEjercicio(estado, id), "ejercicio", borradorSin(estado.borrador, id));
    },
    /** Quita sesiones, pesajes, medidas, molestias y borrador. Conserva rutinas, catálogo y ajustes; antes guarda una copia interna. */
    async borrarHistorial() {
      await store.importar({ sesiones: [], catalogo: estado.catalogo, rutinas: estado.rutinas, pesajes: [], medidas: [], molestias: [], ajustes: estado.ajustes }, "borrar");
    },
    listarRespaldos: () => repos.listarRespaldos(),
    /** Restaura una copia interna: se valida igual que un archivo y los datos actuales se guardan antes. */
    async restaurarRespaldo(clave) {
      const r = await repos.leerRespaldo(clave);
      if (!r) throw new Error("La copia ya no existe.");
      await store.importar(store.leerCopia(JSON.stringify(r)), "restaurar");
    },
    // ── puente con el Dashboard (el token vive aparte de los datos y no sale de aquí) ──
    /** { conectado, ultima, pendiente, error, subiendo }: sin el token. */
    puenteEstado: () => puente.estado(),
    /** Lee el estado guardado y, si quedó algo pendiente, programa la subida (al arrancar y al volver a la app). */
    reanudarPuente: () => puente.reanudar(),
    conectarPuente: (token) => puente.conectar(token),
    desconectarPuente: () => puente.desconectar(),
    /** Pasos de hoy o null (sin dato de hoy). */
    pasosHoy: () => pasosDe(pasos, hoyISO(reloj())),
    /** Relee salud/pasos.json (como mucho cada 5 min salvo `forzar`). Sin red se queda la última lectura; nunca lanza. */
    actualizarPasos(forzar = false) {
      if (pasosEnCurso || (!forzar && Date.now() - pasosAt < 300000)) return pasosEnCurso;
      pasosAt = Date.now();
      pasosEnCurso = puente.leer(RUTA_PASOS).then((t) => {
        const d = t === null ? null : validarPasos(t);
        if (t !== null && !d) return;                       // archivo ilegible: se conserva lo anterior
        if (JSON.stringify(d) === JSON.stringify(pasos)) return;
        pasos = d;
        try { if (d) localStorage.setItem(LS_PASOS, JSON.stringify(d)); else localStorage.removeItem(LS_PASOS); } catch (e) { /* sin localStorage */ }
        avisar("pasos");
      }).catch(() => {}).finally(() => { pasosEnCurso = null; });
      return pasosEnCurso;
    },
    estadoAlmacen: () => repos.estadoAlmacen(),
    pedirPersistencia: () => repos.pedirPersistencia(),
  };
  return store;
}
