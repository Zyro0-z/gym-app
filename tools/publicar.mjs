// Copia que se publica en GitHub Pages:  node tools/publicar.mjs <carpeta nueva> [commit]
// En el repo la app se abre tal cual, módulo a módulo. Publicada, el código va en un fichero, el Worker en otro y los estilos
// en otro: pedir un centenar de ficheros al service worker era la mitad del arranque. Están donde estaban app.js, el Worker y
// las hojas, así que las direcciones relativas valen en las dos.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { estampar, leerFicheros, ponerFicheros } from "./estampar-version.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const CODIGO = ["src/app.js", "src/worker/analisis.js"], ESTILOS = "src/ui/app.css";

export async function publicar(carpeta, commit) {
  const destino = resolve(carpeta), en = (f) => join(destino, f);
  mkdirSync(destino);     // si ya existe falla: no se mezcla con una copia anterior
  for (const f of ["manifest.webmanifest", "sw.js", ".nojekyll", "assets", "icons"]) cpSync(join(RAIZ, f), en(f), { recursive: true });

  const op = { absWorkingDir: RAIZ, bundle: true, minify: true, target: "safari17", legalComments: "none", logLevel: "warning" };
  await build({ ...op, entryPoints: CODIGO, outbase: ".", outdir: destino, format: "esm" });

  const hojas = [];
  const html = readFileSync(join(RAIZ, "index.html"), "utf8").replace(/<link rel="stylesheet" href="([^"]+)">\n/g, (_, f) => (hojas.push(f) > 1 ? "" : `<link rel="stylesheet" href="${ESTILOS}">\n`));
  await build({ ...op, stdin: { contents: hojas.map((f) => `@import "./${f}";`).join("\n"), resolveDir: RAIZ, loader: "css" }, outfile: en(ESTILOS) });
  writeFileSync(en("index.html"), html);

  ponerFicheros(destino, leerFicheros(destino).filter((f) => !f.startsWith("src/")).concat(CODIGO, ESTILOS));
  return estampar(destino, commit);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [carpeta, commit] = process.argv.slice(2);
  if (!carpeta) { console.error("Uso: node tools/publicar.mjs <carpeta nueva> [commit]"); process.exit(2); }
  console.log(await publicar(carpeta, commit));
}
