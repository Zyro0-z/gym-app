# Prepara la imagen de un ejercicio: quita el fondo verde, recorta a la figura y guarda assets/ejercicios/<id>.webp y <id>-mini.webp.
# Uso: python3 tools/ejercicios/preparar.py <id del catálogo> <imagen con fondo #00FF00>     (pip install pillow numpy)
# Después, el id va en src/core/imagenes.js. Si sustituye a una ya publicada, hay que subir el número de IMG en sw.js y ui/imagen.js.
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

RAIZ = Path(__file__).resolve().parents[2]


def sin_verde(im):
    a = np.asarray(im.convert("RGB")).astype(float)
    borde = np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3), a[:, :6].reshape(-1, 3), a[:, -6:].reshape(-1, 3)])
    fondo = np.median(borde, 0)
    verde = a[..., 1] - np.maximum(a[..., 0], a[..., 2])          # cuánto sobra de verde: 0 en grises y azules
    alfa = 1 - np.clip((verde / (fondo[1] - max(fondo[0], fondo[2])) - .04) / .9, 0, 1)
    color = (a - (1 - alfa[..., None]) * fondo) / np.maximum(alfa[..., None], .05)
    color[..., 1] = np.minimum(color[..., 1], np.maximum(color[..., 0], color[..., 2]))
    alfa = np.clip((alfa - .2) / .8, 0, 1)                        # un poco hacia dentro: sin halo sobre el fondo oscuro
    x0, y0, x1, y1 = Image.fromarray(((alfa > .15) * 255).astype("uint8")).filter(ImageFilter.MedianFilter(3)).getbbox()
    final = Image.fromarray(np.dstack([np.clip(color, 0, 255), alfa * 255]).round().astype("uint8"), "RGBA")
    return final.crop((max(0, x0 - 4), max(0, y0 - 4), x1 + 4, y1 + 4))


if __name__ == "__main__":
    ident, origen = sys.argv[1:]
    figura = sin_verde(Image.open(origen))
    for sufijo, lado in (("", 720), ("-mini", 372)):              # panel a 3x y miniatura de 124 px a 3x
        im = figura.copy()
        im.thumbnail((lado, lado), Image.LANCZOS)
        im.save(RAIZ / "assets/ejercicios" / (ident + sufijo + ".webp"), quality=84, method=6)
