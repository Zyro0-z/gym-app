# Prepara las animaciones de la app: descarga las de ejercicios.txt (id del catálogo y carpeta de origen), las recorta, pasa a gris
# lo que no es músculo y escribe assets/mov/<nombre>.webp y <nombre>-0.webp (el primer cuadro). Saca por pantalla las líneas de
# MOVIMIENTOS para src/core/movimientos.js.  Uso: python3 tools/movimientos/preparar.py  (necesita numpy, pillow y curl)
# Origen: https://github.com/HediBannour/free-exercise-db-animations, CC BY 4.0. Crédito obligatorio, puesto en Ajustes: «Movepedia,
# TalktoFit 3D exercises, human-muscle-rig, CC BY 4.0», y que los colores están cambiados.
import json,os,re,subprocess,tempfile,urllib.parse
import numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
AQUI=os.path.dirname(os.path.abspath(__file__))
DEST=os.path.join(AQUI,'../../assets/mov/')
URL='https://raw.githubusercontent.com/HediBannour/free-exercise-db-animations/main/exercises/%s/animation.webp'
m=dict(l.split() for l in open(os.path.join(AQUI,'ejercicios.txt')))
nom=lambda v:re.sub(r'[^a-z0-9]+','-',v.lower()).strip('-')
def neutro(a):
  # esterillas azules y cajones de madera, a gris: el filtro de color de la app solo debe ver el rojo y el naranja de los músculos
  f=a[...,:3].astype(float)/255;mx,mn=f.max(-1),f.min(-1);s=(mx-mn)/np.maximum(mx,.01);h=(f[...,1]-f[...,2])/np.maximum(mx-mn,.01)
  otro=(s>.12)&((f[...,2]>=f[...,0]) | ((f[...,0]>=f[...,1])&(h>.52)))
  g=(f@[.3,.59,.11]);o=a.copy()
  for c in range(3): o[...,c]=np.where(otro,(g*255).astype('uint8'),a[...,c])
  return o
def uno(v):
  tmp=tempfile.NamedTemporaryFile(suffix='.webp');subprocess.run(['curl','-sf','--retry','3','-o',tmp.name,URL%urllib.parse.quote(v)],check=True)
  im=Image.open(tmp.name);fr=[];du=[];W=0
  for i in range(im.n_frames):
    im.seek(i);a=neutro(np.array(im.convert('RGBA')));fr.append(a);du.append(im.info.get('duration') or 80)
    f=a[...,:3].astype(float)/255;W=W+np.clip(f[...,0]-f[...,1]-.15,0,1)*(a[...,3]/255)
  al=np.max([x[...,3] for x in fr],0)>20;ys,xs=np.where(al)
  x0,x1,y0,y1=int(max(0,xs.min()-4)),int(min(480,xs.max()+5)),int(max(0,ys.min()-4)),int(min(320,ys.max()+5))
  o=[Image.fromarray(x[y0:y1,x0:x1]) for x in fr];n=nom(v)
  o[0].save(DEST+n+'.webp',save_all=True,append_images=o[1:],duration=du,loop=0,quality=70,method=4)
  o[0].save(DEST+n+'-0.webp',quality=82,method=6)
  w,h=x1-x0,y1-y0;cx=(W.sum(0)*np.arange(480)).sum()/max(W.sum(),.001)-x0
  # object-position horizontal de la miniatura cuadrada: los músculos, centrados
  return v,[n,round(100*min(1,max(0,(cx-h/2)/(w-h)))) if w>h else 50, w>h]
if __name__=='__main__':
  os.makedirs(DEST,exist_ok=True)
  with ProcessPoolExecutor() as p: r=dict(p.map(uno,sorted(set(m.values()))))
  for k,v in m.items():
    n,x,ancha=r[v];print(f'  {json.dumps(k,ensure_ascii=False)}: ["{n}"{", "+str(x) if ancha else ""}],')
