// Versión del service worker. En el repo, sw.js lleva `const V = "dev"`; en la copia publicada es «gym-<commit>-<huella>», donde
// la huella es un hash de la lista FICHEROS y del contenido de cada fichero. Si cambia un fichero o la lista, cambia la
// versión, y el service worker instala una caché nueva completa.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const LISTA = /const FICHEROS = (\[[\s\S]*?\]);/;

/** Los ficheros que cachea el service worker de la carpeta. */
export const leerFicheros = (raiz) => JSON.parse(readFileSync(join(raiz, "sw.js"), "utf8").match(LISTA)[1].replace(/,\s*\]$/, "]"));

export function ponerFicheros(raiz, lista) {
  const f = join(raiz, "sw.js");
  writeFileSync(f, readFileSync(f, "utf8").replace(LISTA, () => "const FICHEROS = " + JSON.stringify(lista, null, 2) + ";"));
}

export function huella(raiz) {
  const lista = leerFicheros(raiz), h = createHash("sha256");
  h.update(JSON.stringify(lista));
  // sw.js también cuenta (sin la línea de la versión, que es lo que se estampa)
  h.update(readFileSync(join(raiz, "sw.js"), "utf8").replace(/const V = "[^"]*"/, ""));
  for (const f of lista) if (f !== "./") { h.update("\0" + f + "\0"); h.update(readFileSync(join(raiz, f))); }
  return h.digest("hex").slice(0, 10);
}

export function estampar(raiz, commit = "local") {
  const f = join(raiz, "sw.js");
  const sw = readFileSync(f, "utf8");
  if (!/const V = "[^"]*"/.test(sw)) throw new Error("sw.js no tiene `const V = \"…\"`");
  const v = "gym-" + String(commit).slice(0, 7) + "-" + huella(raiz);
  writeFileSync(f, sw.replace(/const V = "[^"]*"/, `const V = "${v}"`));
  return v;
}
