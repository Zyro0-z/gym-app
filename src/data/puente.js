// Puente con el Dashboard: sube gym/resumen.json (y la copia completa, gym/copia.json) a un repo privado de GitHub (API de contenidos) con un token del usuario.
// · crearCliente: GET/PUT con `fetch` inyectable. Los mensajes de error no incluyen nunca el token.
// · crearCola: espera 3 s para agrupar, guarda en `kv.puente` (aparte de los datos, no se exporta) el token y
//   lo pendiente, y reintenta al abrir la app y con la siguiente sesión. Nada de esto lanza hacia quien llama:
//   un fallo del puente no puede impedir ni retrasar el guardado de una sesión.
export const REPO = "Zyro0-z/dashboard-data";
export const RUTA = "gym/resumen.json";
export const RUTA_COPIA = "gym/copia.json";
export const urlDe = (ruta) => "https://api.github.com/repos/" + REPO + "/contents/" + ruta;
export const URL_ARCHIVO = urlDe(RUTA);
export const MENSAJE_COMMIT = "gym sync";
export const ESPERA_MS = 3000;

/** Token tal cual lo da GitHub (ghp_…, github_pat_…): solo letras, cifras, «_», «-» y «.». null si no lo es. */
export const normalizarToken = (t) => { const x = String(t == null ? "" : t).trim(); return /^[\w.-]{8,255}$/.test(x) ? x : null; };

const MOTIVOS = {
  401: "GitHub no acepta el token (caducado o mal copiado).",
  403: "El token no tiene permiso para este repositorio (necesita «Contents: Read and write» en dashboard-data) o GitHub pide esperar.",
  404: "No se encuentra el repositorio dashboard-data: revisa que el token tenga acceso a él.",
  409: "Conflicto al guardar en GitHub; se reintentará.",
  422: "GitHub rechazó el archivo; se reintentará.",
  429: "GitHub pide esperar un poco.",
};
const errorDe = (status) => Object.assign(new Error(MOTIVOS[status] || (status >= 500 ? "GitHub no responde ahora mismo (" + status + ")." : "GitHub respondió " + status + ".")), { status });
const sinRed = () => Object.assign(new Error("Sin conexión con GitHub."), { red: true });
const aBase64 = (texto) => { let b = ""; for (const x of new TextEncoder().encode(texto)) b += String.fromCharCode(x); return btoa(b); };
const cuerpoJSON = async (r) => { try { return (await r.json()) || {}; } catch (e) { return {}; } };

/** Cliente con `fetch` inyectable (para probarlo sin red). */
export function crearCliente({ fetchFn = (...a) => globalThis.fetch(...a) } = {}) {
  const llamar = async (token, metodo, cuerpo, ruta = RUTA) => {
    const t = normalizarToken(token);
    if (!t) throw Object.assign(new Error("El token no tiene un formato válido."), { status: 401 });
    try {
      return await fetchFn(urlDe(ruta), { method: metodo, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
        headers: Object.assign({ Authorization: "Bearer " + t, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, cuerpo ? { "Content-Type": "application/json" } : {}),
        body: cuerpo });
    } catch (e) { throw sinRed(); }
  };
  /** sha del archivo actual, o null si no existe todavía. */
  const sha = async (token, ruta = RUTA) => {
    const r = await llamar(token, "GET", undefined, ruta);
    if (r.status === 404) return null;
    if (!r.ok) throw errorDe(r.status);
    return (await cuerpoJSON(r)).sha || null;
  };
  const poner = async (token, texto, ruta) => {
    const s = await sha(token, ruta);
    return llamar(token, "PUT", JSON.stringify(Object.assign({ message: MENSAJE_COMMIT, content: aBase64(texto) }, s ? { sha: s } : {})), ruta);
  };
  return {
    /** Texto de un archivo del repo, o null si no existe. */
    async leer(token, ruta) {
      const r = await llamar(token, "GET", undefined, ruta);
      if (r.status === 404) return null;
      if (!r.ok) throw errorDe(r.status);
      const b = await cuerpoJSON(r);
      if (typeof b.content !== "string") return null;
      const bin = atob(b.content.replace(/\s/g, ""));
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    },
    /** Valida el token con un GET: 200 (el archivo existe) y 404 (aún no) valen. */
    async comprobar(token) { await sha(token); },
    /** Sustituye el archivo entero. Con 409 o 422 por sha relee y reintenta una vez. */
    async subir(token, texto, ruta = RUTA) {
      let r = await poner(token, texto, ruta);
      if (r.status === 409 || (r.status === 422 && /sha/i.test(String((await cuerpoJSON(r)).message || "")))) r = await poner(token, texto, ruta);
      if (!r.ok) throw errorDe(r.status);
    },
  };
}

/**
 * Cola de subidas. `leer()` y `escribir(obj|null)` guardan { token, ultima, pendiente, error, copia } (no exportable);
 * `generar()` devuelve el texto del resumen, o { archivos: [{ ruta, texto }], copia } para subir varios archivos en orden;
 * `copia` ({ at, sesiones }) se guarda al terminar bien, para saber cuándo fue la última copia completa. Con `esperaMs` y los temporizadores inyectables se prueba sin esperar.
 */
export function crearCola({ cliente, leer, escribir, generar, avisar = () => {}, ahora = () => new Date(), esperaMs = ESPERA_MS, poner = setTimeout, quitar = clearTimeout }) {
  let cfg, t = 0, subiendo = false, gen = 0;      // cfg: undefined = sin leer; null = sin conectar
  const aviso = () => { try { avisar(); } catch (e) { /* un oyente roto no debe tumbar la cola */ } };
  const cargar = async () => { if (cfg === undefined) cfg = (await leer()) || null; return cfg; };
  const guardar = async (c) => { cfg = c; await escribir(c); };
  const estado = () => ({ conectado: !!(cfg && cfg.token), ultima: (cfg && cfg.ultima) || null, pendiente: !!(cfg && cfg.pendiente), error: (cfg && cfg.error) || null, subiendo,
    copia: (cfg && cfg.copia) || null });
  const programar = () => { quitar(t); t = poner(() => { ejecutar(); }, esperaMs); };

  async function ejecutar() {
    t = 0;
    if (subiendo) return;
    const c = await cargar().catch(() => null);
    if (!c || !c.token || !c.pendiente) return;
    subiendo = true; aviso();
    const mia = gen;
    try {
      const g = await generar(), archivos = typeof g === "string" ? [{ ruta: RUTA, texto: g }] : g.archivos;
      for (const a of archivos) await cliente.subir(c.token, a.texto, a.ruta);
      if (!cfg || cfg.token !== c.token) { subiendo = false; aviso(); return; }     // se desconectó mientras subía
      // Si una sesión se guardó mientras subía, sigue pendiente y se vuelve a subir
      await guardar(Object.assign({}, cfg, { ultima: ahora().toISOString(), pendiente: gen !== mia, error: null }, typeof g === "string" || !g.copia ? {} : { copia: g.copia }));
    } catch (e) {
      if (cfg && cfg.token === c.token) try { await guardar(Object.assign({}, cfg, { pendiente: true, error: String((e && e.message) || "No se pudo subir.") })); } catch (e2) { /* sin almacén */ }
    }
    subiendo = false; aviso();
    if (cfg && cfg.pendiente && !cfg.error) programar();
  }

  return {
    /** Estado para pintar, sin el token: lo último leído (conectado: false hasta que se lea). */
    estado,
    /** Lee el almacén (al arrancar) y, si quedó algo pendiente, programa la subida. */
    async reanudar() {
      try {
        const antes = JSON.stringify(estado());
        const c = await cargar();
        if (JSON.stringify(estado()) !== antes) aviso();      // sin cambios no se repinta nada (esto se llama en cada vuelta a la app)
        if (c && c.token && c.pendiente && !subiendo) programar();
      } catch (e) { /* sin almacén: se queda sin conectar */ }
    },
    /** Valida el token y lo guarda; la primera subida sale sola. Lanza Error con el motivo si no vale. */
    async conectar(token) {
      const tk = normalizarToken(token);
      if (!tk) throw new Error("El token no tiene un formato válido.");
      await cliente.comprobar(tk);
      gen++;
      await guardar({ token: tk, ultima: null, pendiente: true, error: null });
      aviso(); programar();
    },
    /** Lee un archivo con el token guardado (solo lectura). null sin conectar o si no existe; lanza si falla la red o GitHub. */
    async leer(ruta) { const c = await cargar().catch(() => null); return c && c.token ? cliente.leer(c.token, ruta) : null; },
    /** Sube ya lo pendiente sin esperar (al salir de la app: iOS congela el temporizador y la subida no salía hasta volver). */
    async ahora() { quitar(t); t = 0; await ejecutar(); },
    async desconectar() { quitar(t); t = 0; gen++; await guardar(null); aviso(); },
    /** Hay datos nuevos (sesión guardada). Síncrono y sin lanzar: lo importante ya está guardado. */
    marcar() {
      try {
        gen++;
        cargar().then(async (c) => {
          if (!c || !c.token) return;
          if (!c.pendiente) await guardar(Object.assign({}, c, { pendiente: true }));
          aviso(); programar();
        }).catch(() => {});
      } catch (e) { /* nunca debe afectar al guardado */ }
    },
  };
}
