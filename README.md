# Gym

App de registro de entrenamientos y análisis de progreso para iPhone. Es una PWA estática sin dependencias en
tiempo de ejecución, publicada en GitHub Pages. Funciona sin conexión y los datos viven solo en el dispositivo
(IndexedDB). En el repo se abre tal cual, sin build; al publicarla, el código y los estilos se juntan en tres ficheros.

Instalar: en Safari, Compartir → Añadir a pantalla de inicio.

## Estructura

| Carpeta | Contenido |
|---|---|
| `src/core/` | Lógica de cálculo pura (objetivos, progresión, RPE, estancamiento, fatiga, peso, semanas, calidad). Sin DOM. |
| `src/data/` | Modelo de datos, IndexedDB, migraciones versionadas y copias de seguridad. |
| `src/ui/` | Sistema de diseño: tokens, iconos propios, navegación, hojas, listas, gráficas SVG. |
| `src/views/` | Pantallas. |
| `src/store.js` | Estado de la app con suscripciones; el análisis se calcula bajo demanda. |
| `docs/` | `DISENO.md` (decisiones de diseño) y `ARQUITECTURA.md` (módulos, modelo y migración). |
| `tests/` | Pruebas de núcleo (`node:test`), golden master y extremo a extremo (Playwright). |

`sw.js` precachea todos los ficheros de `FICHEROS` en una caché por versión y sirve siempre desde ella,
sin mezclar versiones. `V` vale `"dev"` en el repo: CI la estampa con el commit y una huella del
contenido. Todo fichero nuevo va en `FICHEROS` (un test sigue los imports desde `index.html` y lo comprueba).
La copia publicada (`tools/publicar.mjs`) lleva su propia lista: la app, el Worker y los estilos van en un fichero
cada uno, porque pedir un centenar era la mitad del arranque.

`assets/mov/` son las animaciones de los ejercicios (`src/core/movimientos.js` dice cuál lleva cada uno). No van en `FICHEROS`: se
guardan aparte al verlas, y las de tus rutinas, solas al poco de abrir. Son de
[free-exercise-db-animations](https://github.com/HediBannour/free-exercise-db-animations): Movepedia, TalktoFit 3D exercises,
human-muscle-rig, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recortadas y con los colores cambiados
(`tools/movimientos/preparar.py`). Otra fuente exige mirar antes su licencia, porque la app es pública.

## Datos

- Las migraciones son atómicas y conservan siempre una copia íntegra de los datos anteriores.
- **Copia en Archivos** (Ajustes › Datos › «Guardar copia en Archivos»): abre la hoja de Compartir con
  `gym-copia-AAAA-MM-DD.json`; desde ahí, «Guardar en Archivos». Ajustes dice cuánto hace de la última.
- **Copias internas**: la app guarda sola una copia en IndexedDB cada 5 sesiones nuevas (configurable)
  y siempre antes de importar o restaurar; conserva las 3 últimas y la de la última importación.
  Renombrar, unir o borrar un ejercicio guarda su propia copia aparte, sin gastar esas. Se pueden
  restaurar desde Ajustes › Datos. Borrar una sesión ofrece «Deshacer». Viven en el mismo iPhone, así que no sustituyen a la copia
  en Archivos.
- **Importar** valida el archivo entero (tipos, rangos, fechas, ids repetidos) antes de tocar nada,
  y rechaza archivos de más de 50 MB.
- **Guardar un entrenamiento** usa un id fijo por borrador: un doble toque o un cierre de iOS a mitad
  no duplica la sesión.

**Límites de la plataforma.** En iPhone, una web no puede escribir sola en iCloud Drive ni en Archivos.
La app no sincroniza entre dispositivos: el camino soportado es la copia a mano en Archivos.

## Progresión y análisis

- **Rutina que toca**: la siguiente a la última hecha, en el orden de Ajustes › Rutinas (`src/core/objetivo.js`).
- **Objetivo de cada serie**: parte de la misma serie de la última vez que hiciste esa rutina. Una repetición más con
  el mismo peso o, al llegar al tope del rango, el peso siguiente si las repeticiones que salen con él siguen dentro.
  En descarga, el mismo peso sin pasar del mínimo del rango. Es el mismo cálculo en Hoy, el entreno y la ficha.
- **Volver de un parón**: un músculo para si pasa más de 21 días sin trabajarse. Al volver, la primera vez de cada ejercicio
  suyo, ese día o en los 10 siguientes, sale con un 10 % menos (el peso que haya más cerca o, si queda lejos, menos
  repeticiones) y la mitad de series. Esa vez se guarda aparte (`vuelta`) y no se compara, ni en el resumen ni en Progreso. La
  siguiente se iguala lo de antes del parón, con todas las series, y después se sigue subiendo. Cuenta el músculo y no el
  ejercicio: uno que haces de tarde en tarde no ha parado si su músculo sigue entrenando, y solo se iguala.
- **Salto de peso** (− y +): el que tenga puesto el ejercicio o, si no, el menor hueco entre los pesos que ya usas en él.
- **Récord**: superar tu mejor 1RM estimado o tu mejor peso. Igualarlos no cuenta, y la primera vez tampoco.
- **Fin del entreno**: si terminas más de 10 minutos después de la última serie, el fin es la hora de esa serie. El día, el
  inicio y el fin se pueden cambiar en el resumen y desde Historial.
- **Descanso**: cada serie guarda la hora en que la marcaste. El descanso es lo que pasa hasta marcar la siguiente, menos lo que
  dura esta (unos 3 s por repetición, el doble si se hace un lado y luego el otro). El resumen da la media de cada ejercicio, y
  Historial, lo que descansaste entre cada dos series y al pasar de un ejercicio a otro (`descansosDe`, `src/core/sesiones.js`).
- **Tarjeta de sesión** (Historial y resumen): imagen PNG 1080 × 1350 con lo esencial, para compartir.

## Con la pantalla bloqueada

Un iPhone bloqueado congela el JavaScript de la app: ningún temporizador corre. Por eso:

- **El descanso guarda la hora de fin**, no un contador. Al volver a la app se recalcula y, si
  terminó mientras no mirabas, dice «Descanso terminado hace 40 s».
- **Pantalla encendida** (Ajustes › Entrenamiento, activado por defecto): pide al sistema que no
  bloquee la pantalla mientras entrenas, y lo vuelve a pedir al volver a la app.

## Fatiga y descarga

La descarga es reactiva, no cada N semanas (`src/core/fatiga.js`). Hoy muestra «Fatiga acumulada»
cuando el e1RM (ajustado por RPE) de las **2 últimas sesiones** de un ejercicio queda por debajo de la
media de las **4 anteriores** más allá de tu ruido personal (mínimo **2 %**), en una serie top o en dos
ejercicios entrenados en los últimos 14 días. Un toque crea una descarga de 7 días para todos los
grupos (un bloque de Ajustes › Bloques) o pospone el aviso 7 días. No aparece durante una descarga ni
en los 21 días siguientes. En descarga, la app no pide subir carga y el semáforo no marca retroceso. Tras un parón de más de 21
días se empieza a contar de nuevo: volver más flojo no es fatiga.

## Actualizar sin perder datos

Los datos viven en IndexedDB, en el iPhone, separados de los ficheros de la app: publicar una versión
nueva no los toca.

1. Antes de publicar, guarda una copia en Archivos por si acaso.
2. Publica (push a `main`): CI pasa las pruebas, estampa la versión y despliega en Pages.
3. Al abrir la app aparece «Actualización disponible · Recargar». Al pulsar Recargar se guarda el
   entrenamiento en curso y se carga la versión nueva completa. Si no pulsas, se aplica sola la
   próxima vez que cierres la app del todo. Una versión instalada sin este aviso (la 1.x) necesita
   cerrar la app por completo y volver a abrirla.
4. Si la versión nueva cambia el modelo de datos, la migración es atómica y deja una copia íntegra
   de los datos anteriores.

## Pruebas

Solo hacen falta para desarrollar; la app no tiene dependencias.

```
npm ci && npx playwright install chromium
npm test              # núcleo (node:test), golden master y lista del service worker
npm run bench         # análisis con 820 sesiones: falla si la mediana de 5 pasa del umbral
npm run test:e2e      # todas las e2e en Chromium (tests/e2e/todas.mjs)
npm run test:webkit   # todas las e2e en WebKit, en el contenedor de Playwright (docker)
npm run test:todo     # todo lo anterior
npm run a11y          # auditoría de accesibilidad (Chromium); con webkit: sh tests/webkit.sh ../tools/auditoria-a11y.mjs webkit
npm run golden        # regenera el golden master con el dashboard antiguo (solo si se decide)
npm run serve         # sirve la app en http://127.0.0.1:8765
node tests/e2e/capturas.mjs <carpeta> [chromium|webkit]   # todas las pantallas, 390×844 y 430×932, claro y oscuro
sh tests/webkit.sh e2e/entreno.mjs webkit                 # una sola prueba e2e con WebKit
node tools/publicar.mjs _site && SITIO=_site npm run test:e2e   # las e2e sobre la copia que se publica, como en CI
```

Las e2e cubren las vistas de análisis, la tarjeta PNG, la migración en IndexedDB real, el arranque con datos de la versión 1, la navegación,
un entrenamiento completo con recarga a mitad, editar y borrar sesiones, exportar e importar la copia,
el uso sin conexión, una caché que no se deja leer, los guardados que fallan y el aviso de versión nueva. Fallan con cualquier error de consola o con textos
«NaN», «undefined» o «[object».

`.github/workflows/ci.yml` ejecuta en cada push y PR el núcleo, el bench y, sobre la copia publicable
(`tools/publicar.mjs`), las e2e y la auditoría de accesibilidad en Chromium. En `main`, si pasan, esa misma copia va a
GitHub Pages. Las e2e en WebKit corren en cada push, pero no bloquean la publicación.

`index.html` lleva una CSP estricta (`style-src 'self'`, script en línea por hash). Los estilos desde JS
van siempre por CSSOM (`el.style`), nunca por el atributo `style`; si tocas el script en línea,
`tests/core/csp.test.mjs` te da el hash nuevo.

## Accesibilidad

`tools/auditoria-a11y.mjs` recorre todas las pantallas, hojas, alertas y el entrenamiento, en claro y
oscuro, con texto normal y con texto grande (28 px de base, como los tamaños de accesibilidad de iOS).
Mide con los colores ya resueltos:

- contraste de 4,5:1 en texto y 3:1 en controles y gráficos;
- objetivos táctiles de 44 × 44;
- que todo control tenga nombre accesible;
- orden de foco lógico y foco visible;
- `role` y `aria-live` en el temporizador y los avisos;
- cambios de diseño (CLS) al cargar;
- con texto grande, que nada se salga, se corte o se solape.

Sale con error si encuentra algo; los textos truncados con «…» son solo un aviso. Opciones:
`--solo normal|grande`, `--parte i/n` (para repartirla en varios procesos) y `--fotos <carpeta>`. El informe queda en `tests/salida/a11y-<motor>.json`.

Las gráficas llevan en su etiqueta un resumen textual (último valor, mínimo, máximo, tendencia) y el
mapa corporal, la lista de grupos de más a menos. Con `prefers-reduced-motion` no hay transiciones ni
animaciones. El tamaño del texto sigue al del sistema (`-apple-system-body`).

## Licencias

Las imágenes del diagrama corporal se generaron con Gemini ([aviso](assets/licencias/NOTICE-cuerpo-muscular.txt)). El resto
del código y los iconos son propios.
