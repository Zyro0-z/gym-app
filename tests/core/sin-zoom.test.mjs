import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (r) => readFileSync(new URL("../../" + r, import.meta.url), "utf8");

test("el viewport no deja ampliar la app", () => {
  const vp = leer("index.html").match(/name="viewport" content="([^"]+)"/)[1];
  assert.match(vp, /maximum-scale=1\b/);
  assert.match(vp, /user-scalable=no/);
});

test("ningún campo de texto baja de 16 px (iOS ampliaría al enfocarlo)", () => {
  const css = ["src/ui/base.css", "src/ui/componentes.css", "src/ui/analisis.css"].map(leer).join("\n");
  const reglas = [...css.matchAll(/([^{}]*\.(?:campo-[\w-]+|area-nota|buscador)[^{}]*)\{([^}]*)\}/g)];
  assert.ok(reglas.length > 0);
  for (const [, sel, cuerpo] of reglas) {
    const fs = cuerpo.match(/font-size:\s*([^;]+)/);
    if (!fs) continue;
    const v = fs[1].trim();
    const n = parseFloat(v);
    const ok = v.startsWith("max(16px") || (v.endsWith("px") && n >= 16) || (v.endsWith("rem") && n >= 1);
    assert.ok(ok, `${sel.trim()} → font-size: ${v}`);
  }
});

test("Safari: se bloquean los gestos de pellizco", () => {
  const app = leer("src/app.js");
  assert.match(app, /gesturestart/);
  assert.match(app, /e\.touches\.length > 1\) e\.preventDefault\(\)/);
});
