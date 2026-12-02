// Tarjeta de sesión para compartir: imagen PNG cuadrada de 1080×1080 dibujada con canvas (sin librerías).
// Solo lo que se quiere enseñar: titular, récords y volumen. Paleta fija (no depende del tema del
// teléfono) para que se vea igual donde se publique.
import { fmt } from "../core/formato.js";
import { titularResumen } from "../core/resumen.js";
import { fechaLarga, capital, kgTotal } from "./textos.js";

const W = 1080, H = 1080, M = 90, MAX_RECORDS = 3;
const FUENTE = '-apple-system, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';

function recortar(ctx, texto, ancho) {
  if (ctx.measureText(texto).width <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && ctx.measureText(t + "…").width > ancho) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

/** Dibuja la tarjeta y devuelve un Blob PNG. `d`: salida de core/tarjeta.js datosTarjeta. */
export function dibujarTarjeta(d, { acento = "#2E8BFF" } = {}) {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#15171C"); g.addColorStop(1, "#0A0B0E");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  const t = (txt, x, y, { tam = 40, peso = 500, color = "#FFFFFF", alinear = "left", ancho = null } = {}) => {
    ctx.font = peso + " " + tam + "px " + FUENTE; ctx.fillStyle = color; ctx.textAlign = alinear;
    ctx.fillText(ancho ? recortar(ctx, txt, ancho) : txt, x, y);
  };
  const records = (d.records || []).slice(0, MAX_RECORDS);
  t(capital(fechaLarga(d.fecha)) + " · " + d.titulo, M, 150, { tam: 34, color: "#9AA0AC", ancho: W - 2 * M });
  t(d.prs ? titularResumen({ prs: d.prs }) : d.titulo, M, 250, { tam: 88, peso: 800, ancho: W - 2 * M });
  // récords: nombre a la izquierda, cifra en acento a la derecha y la mejora debajo
  let y = 390;
  for (const r of records) {
    ctx.fillStyle = "#1E2128"; ctx.beginPath(); ctx.roundRect(M, y - 70, W - 2 * M, 130, 28); ctx.fill();
    t(r.nombre, M + 36, y, { tam: 40, peso: 600, ancho: W - 2 * M - 380 });
    t(fmt(r.valor, 1) + " kg", W - M - 36, y, { tam: 48, peso: 700, color: acento, alinear: "right" });
    t((r.tipo === "e1RM" ? "e1RM" : "peso") + (r.mejora != null ? " · +" + fmt(r.mejora, 1) + " kg" : " · primera marca"), W - M - 36, y + 40, { tam: 28, color: "#9AA0AC", alinear: "right" });
    y += 150;
  }
  t(d.volumen ? kgTotal(d.volumen) : "—", M, H - 150, { tam: 96, peso: 800, color: records.length ? "#FFFFFF" : acento });
  t("volumen", M, H - 100, { tam: 32, color: "#9AA0AC" });
  t("Gym", W - M, H - 100, { tam: 30, peso: 600, color: "#5E6370", alinear: "right" });
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("No se pudo crear la imagen"))), "image/png"));
}

/** Dibuja y comparte la tarjeta (hoja Compartir del sistema o descarga). */
export async function compartirTarjeta(app, datos) {
  const acento = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#2E8BFF";
  const blob = await dibujarTarjeta(datos, { acento });
  const f = new File([blob], "gym-" + datos.fecha + ".png", { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: datos.titulo });
    else { const u = URL.createObjectURL(f); const a = document.createElement("a"); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
    return true;
  } catch (e) { if (e.name !== "AbortError") await app.alerta({ titulo: "No se pudo compartir", mensaje: e.message }); return false; }
}
