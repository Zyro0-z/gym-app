import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

test("la CSP de index.html autoriza el script en línea tal como está (si lo tocas, actualiza el hash)", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.ok(csp, "hay CSP");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const hash = createHash("sha256").update(scripts[0]).digest("base64");
  assert.ok(csp[1].includes("'sha256-" + hash + "'"), "hash del script en línea: sha256-" + hash);
});
