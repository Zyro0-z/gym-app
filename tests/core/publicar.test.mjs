// La copia que se publica (tools/publicar.mjs): el código y los estilos en tres ficheros, y nada que no esté en la caché.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { huella, leerFicheros } from "../../tools/estampar-version.mjs";
import { publicar } from "../../tools/publicar.mjs";

const tmp = mkdtempSync(join(tmpdir(), "gym-publicar-")), sitio = join(tmp, "sitio");
test.after(() => rmSync(tmp, { recursive: true, force: true }));
const version = await publicar(sitio, "abcdef0123"), lista = leerFicheros(sitio), leer = (f) => readFileSync(join(sitio, f), "utf8");

test("la app, el Worker y los estilos van en un fichero cada uno, y todo lo que se cachea existe", () => {
  assert.deepEqual(lista.filter((f) => f.startsWith("src/")), ["src/app.js", "src/worker/analisis.js", "src/ui/app.css"]);
  for (const f of lista) if (f !== "./") assert.ok(existsSync(join(sitio, f)), f);
});

test("la página y el código solo piden ficheros que están en la caché", () => {
  const html = leer("index.html"), pide = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map((m) => m[1]);
  assert.ok(pide.includes("src/app.js") && pide.includes("src/ui/app.css"));
  for (const f of ["src/app.js", "src/worker/analisis.js"]) {
    const js = leer(f);
    assert.doesNotMatch(js, /\bimport\s*["'({*]|\bfrom\s*["']\.|^import\b/m, f + " no importa nada");
    for (const m of js.matchAll(/new URL\("([^"]+)",\s*import\.meta\.url\)/g)) pide.push(new URL(m[1], "http://x/" + f).pathname.slice(1));
    for (const m of js.matchAll(/fetch\("([^"]+\.\w+)"/g)) pide.push(m[1]);
  }
  assert.ok(pide.includes("src/worker/analisis.js") && pide.includes("assets/cuerpo-muscular.svg"));
  for (const f of pide) assert.ok(lista.includes(f), f);
});

test("lleva la versión estampada y no se mezcla con una copia anterior", async () => {
  assert.equal(version, "gym-abcdef0-" + huella(sitio));
  assert.ok(leer("sw.js").includes(`const V = "${version}"`));
  await assert.rejects(publicar(sitio), /EEXIST/);
});
