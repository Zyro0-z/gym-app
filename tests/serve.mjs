// Servidor estático mínimo para las pruebas. Uso: node serve.mjs [puerto]
// Sirve el repo o, con SITIO=<carpeta> (relativa al repo), la copia que se publica (tools/publicar.mjs): es lo que prueba CI.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { huella } from "../tools/estampar-version.mjs";
const REPO = new URL("..", import.meta.url);
export const RAIZ = fileURLToPath(new URL((process.env.SITIO || ".") + "/", REPO));
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".txt": "text/plain" };
/** `repo`: el repo aunque haya SITIO, para las pruebas que cargan módulos sueltos. */
export function servir(puerto = 8765, { sinSeed = false, transformar = null, repo = false } = {}) {
  const raiz = repo ? fileURLToPath(REPO) : RAIZ;
  const srv = createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const f = normalize(join(raiz, p));
    if (!f.startsWith(raiz) || f.includes("/tests/") || (sinSeed && p === "/seed.json")) { res.writeHead(404); return res.end(); }
    try {
      let b = await readFile(f);
      // Como en CI: la versión del service worker sale del contenido, así un cambio local se instala
      if (p === "/sw.js") b = Buffer.from(String(b).replace('const V = "dev"', `const V = "dev-${huella(raiz)}"`));
      if (transformar) b = transformar(p, b); res.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream", "cache-control": "no-store" }); res.end(b);
    }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise((ok) => srv.listen(puerto, "127.0.0.1", () => ok(srv)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) servir(+process.argv[2] || 8765).then(() => console.log("http://127.0.0.1:" + (+process.argv[2] || 8765)));

/**
 * Recarga la página cuando el Worker de análisis ya ha cargado sus módulos. En WebKit, recargar mientras ese Worker
 * importa src/core/*.js cancela la carga y la consola anota «Cannot load … due to access control checks», que las
 * pruebas cuentan como error. Si el análisis no termina en 5 s, recarga igualmente.
 */
export async function recargar(p) {
  await p.waitForFunction(() => !document.documentElement.classList.contains("calculando"), null, { timeout: 5000 }).catch(() => {});
  await p.reload();
}
