"""Imágenes del mapa corporal con fondo transparente (assets/cuerpo-frente.webp y cuerpo-espalda.webp) y el contorno de las
piernas sin las manos, que assets/cuerpo-muscular.svg lleva como <clipPath id="solo-piernas"> para la portada de Hoy.
Lo usa generar.py; suelto rehace solo eso, sin tocar las regiones de los músculos.
Uso (desde la raíz del repositorio): python3 -I tools/cuerpo/recortar.py
Necesita numpy, scipy y pillow.
"""
import re
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

FUENTE, SVG = "tools/cuerpo/fuentes/imagen.png", "assets/cuerpo-muscular.svg"
ESCALA, Y0, Y1 = 0.75, 20, 1420
RECORTES = [("f", 380, 1000, "frente"), ("e", 1630, 2260, "espalda")]   # clave, columnas de la fuente, fichero
FONDO, HUECO = 26, 1600   # brillo máximo del fondo negro; un hueco encerrado mayor (entre brazo y tronco) también es fondo
PIERNAS_Y = 425           # las manos quedan sueltas al cortar la figura por aquí (unidades del SVG)

def transparente(gris):
    """Imagen en grises → RGBA sin el fondo negro, con el borde suavizado."""
    a = np.asarray(gris); osc = a < FONDO
    lab, k = ndi.label(osc)
    tam = ndi.sum(osc, lab, range(1, k + 1))
    borde = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    fuera = np.isin(lab, [i for i in range(1, k + 1) if i in borde or tam[i - 1] > HUECO])
    alfa = Image.fromarray((~fuera * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.1))
    im = gris.convert("RGBA"); im.putalpha(alfa)
    return im

def simplificar(p, tol):
    """Douglas-Peucker sobre una lista de puntos."""
    if len(p) < 3: return p
    a, b = np.array(p[0], float), np.array(p[-1], float); q = np.array(p, float) - a; d = b - a; n = np.hypot(*d) or 1
    dist = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / n; i = int(dist.argmax())
    return simplificar(p[: i + 1], tol)[:-1] + simplificar(p[i:], tol) if dist[i] > tol else [p[0], p[-1]]

def contorno_piernas(alfa, x_off):
    """Camino que rodea las piernas (las piezas grandes por debajo de PIERNAS_Y) y deja fuera las manos."""
    m = np.asarray(alfa)[PIERNAS_Y:] > 60
    lab, k = ndi.label(m); tam = ndi.sum(m, lab, range(1, k + 1))
    m = np.isin(lab, [i + 1 for i, t in enumerate(tam) if t > 0.3 * tam.max()])
    filas = [y for y in range(0, m.shape[0], 5) if m[y].any()]
    izq = [(int(np.flatnonzero(m[y])[0]) - 3, y) for y in filas]; der = [(int(np.flatnonzero(m[y])[-1]) + 3, y) for y in filas]
    p = simplificar(izq, 1.5) + simplificar(der, 1.5)[::-1]
    return "M" + "L".join(f"{x + x_off} {y + PIERNAS_Y}" for x, y in p) + "Z"

def recortar():
    A = Image.open(FUENTE).convert("L"); x_off, d = 0, ""
    for _, x0, x1, nombre in RECORTES:
        w, h = int((x1 - x0) * ESCALA), int((Y1 - Y0) * ESCALA)
        im = transparente(A.crop((x0, Y0, x1, Y1))).resize((w, h), Image.LANCZOS)
        im.save(f"assets/cuerpo-{nombre}.webp", quality=88, alpha_quality=90, method=6)
        d += contorno_piernas(im.getchannel("A"), x_off); x_off += w
    return f'<defs><clipPath id="solo-piernas"><path d="{d}"/></clipPath></defs>\n'

if __name__ == "__main__":
    defs = recortar(); t = re.sub(r"<defs>.*?</defs>\n", "", open(SVG).read(), flags=re.S)
    open(SVG, "w").write(t.replace("-->\n", "-->\n" + defs, 1))
    print("contorno de las piernas:", len(defs), "bytes")
