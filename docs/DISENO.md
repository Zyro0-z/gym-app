# Diseño

La app es un registro de entrenamientos y un análisis de progreso para iPhone, instalada como PWA. Este documento fija el
mapa de pantallas, el sistema de diseño y el porqué de cada decisión. El rediseño de diciembre de 2026 sustituyó las
pantallas anteriores; su descripción está en el historial de git (`git show 0fa4cbe:docs/DISENO.md`).

## 1. Principios

1. **Lo que toca ahora, abajo y grande.** Mientras entrenas, la serie actual está en un panel fijo, al alcance del pulgar, con
   los números a 52 px y un solo botón.
2. **Menos cajas.** Solo el panel, la barra de pestañas y las dos tarjetas de Hoy llevan fondo propio; lo demás se separa con
   líneas y espacio.
3. **Un color con significado por pantalla.** Cada rutina tiñe su entreno con el color que tiene en Historial. Verde, naranja y
   rojo son estados. El botón principal es tinta sobre el fondo (`--principal`), no el acento: con el acento grafito parecía apagado.
4. **Sin texto que explique lo que se entiende solo.** Las explicaciones largas van en una hoja («Cómo se calcula»).
5. **Cifras que no engañan.** Igualar una marca no es un récord, la primera vez tampoco; lo que no hiciste no cuenta como cambio.
6. **Una pregunta por pantalla.** Hoy: «¿qué hago ahora?». Progreso: «¿voy bien?». Historial: «¿qué hice?».

## 2. Mapa de pantallas

```
Hoy ─────────┬─ Entreno (pantalla completa; minimizable a barra) ── Resumen
             ├─ Ejercicios de la rutina (panel) · Rutinas (panel) · Peso (panel)
             ├─ Pesajes (push)
             └─ Ajustes (push, desde el engranaje)
                  Rutinas · Horario · Ejercicios · Entrenamiento · Objetivos · Peso corporal · Bloques ·
                  Grupos · Apariencia · Datos · Calidad de los datos · Avanzado
Progreso ────┬─ Ejercicios: Ejercicio (push) · Todos los ejercicios (push)
             ├─ Músculos: Grupo (push) · Por músculo (push)
             └─ Peso
Historial ───── Sesión (push) ── Editar (pantalla completa)
#/guia          página oculta con todos los componentes, en claro y en oscuro
```

Tres pestañas. Ajustes se abre encima de Hoy: se usa poco y no merece un sitio fijo. El engranaje lleva un punto rojo si hay
datos por revisar.

## 3. Sistema

Los valores están en `src/ui/tokens.css`, por tema (`:root[data-theme]`, y `data-tono="niebla"` sobre el claro).

- **Tipografía.** Cinco tamaños en `rem`: 52 (cifra), 30 (título), 22 (subtítulo), 17 (texto) y 13 (detalle). Nada baja de 13 px,
  salvo la barra de pestañas. El tamaño raíz es el del sistema (`-apple-system-body`). Cifras con `tabular-nums`.
- **Color.** `--label`, `--label-2` y `--label-3` para texto; `--principal`/`--sobre-principal` para el botón; `--ruta-0…7` para
  las rutinas; `--ok`, `--warn` y `--bad` para estados, con variantes `*-ink` para texto; `--rango-falta/bien/pasa` y
  `--zona-*` para las series frente al objetivo; `--accent` y `--accent-ink` (12 acentos) para enlaces y controles de Ajustes.
- **Contraste.** 4,5:1 en texto y 3:1 en controles y gráficos, medido con los colores resueltos (`npm run a11y`).
- **Geometría.** Márgenes de 16 px, objetivos táctiles de 44 × 44 como mínimo, panel con radio 40 y botones con radio 26–30.
- **Movimiento.** `cubic-bezier(.32,.72,0,1)`, 250–420 ms, solo `transform` y `opacity`. Con `prefers-reduced-motion`, nada.
- **Iconos.** SVG propios, rejilla de 24, `currentColor`, sin emojis.

**Niebla** (Ajustes › Apariencia) es el tema claro con superficies gris azulado sin blanco puro, y textos, estados y colores de
rutina reajustados a AA. La tinta del acento se oscurece al aplicarse (`tintaEnTono`, en `tema.js`).

La etiqueta `theme-color` la crea el script en línea de `index.html` con el color del tema ya elegido (no hay una fija en el
HTML) y `tema.js` la sustituye por otra nueva en cada cambio: Safari en pantalla de inicio pinta la barra de estado con la
primera que lee y no siempre atiende a cambios de `content`.

**La app no se amplía** (ni pellizco ni doble toque): `maximum-scale=1`, campos de 16 px o más y gestos cortados en `app.js`.
`tests/core/sin-zoom.test.mjs` lo comprueba. El tamaño de la letra sigue siendo el del iPhone.

## 4. Piezas (`src/ui/`)

| Pieza | Qué es |
|---|---|
| `panel.js` | Panel flotante de abajo (`abrirPanel`) y menú corto junto a su botón (`abrirMenu`). |
| `teclado.js` | Campos numéricos con − y + y teclado propio; el de iOS taparía media pantalla y no deja poner una tecla de aceptar. |
| `haptica.js` | Vibración. Desde iOS 26.5 solo vibra un interruptor nativo que pulsa el dedo: `conToque` pone uno transparente encima del botón. En el resto, `navigator.vibrate`. |
| `portada.js`, `cuerpo.js` | Mapa muscular: recortado como portada (Hoy y resumen) o entero y tocable (Progreso, ficha). |
| `imagen.js` | La imagen de un ejercicio, entera, sin fondo ni caja. Ficha y entreno. |
| `graficas.js` | Líneas y barras SVG de lado a lado, con cifras y fechas encima, selección con el dedo y resumen en la etiqueta. |
| `calor.js` | Mes de Historial, cada día con el color de su rutina. |
| `controles.js` | Listas, celdas, interruptores, segmentados, anillo, filas que se deslizan o se ordenan. |
| `capas.js` | Hojas, alertas, menús de acciones y avisos; foco atrapado y devuelto. |
| `navegacion.js` | Pila por pestaña con la History API, gesto de borde y deslizamiento entre pestañas. |

## 5. Pantallas

**Hoy.** De portada, los músculos de la rutina que toca: la siguiente en el orden de tu lista tras la última hecha, no la del
día del horario. Tocarla enseña los ejercicios con su objetivo; el botón de al lado cambia de rutina. Debajo, la semana (aro
con las series frente al objetivo y lo que sumaría hoy, siete días y racha) y el peso. Con un entreno a medias, el botón pasa a
«Seguir»; si ya has entrenado hoy, la portada enseña esa sesión.

**Entreno.** Arriba, un tramo por serie, que también lleva a cada ejercicio. En el centro, el ejercicio con sus series y las de la
vez anterior, y debajo los que quedan. Abajo, el panel: kilos, repeticiones, tiempo desde la última serie y «Hecha», que pasa
solo a lo siguiente. Cada serie viene con su objetivo (`core/objetivo.js`): una repetición más que la última vez, o el peso
siguiente al llegar al tope del rango. Si la vez anterior queda a más de tres semanas, en lugar de «Antes» pone «Hace 25 días»,
que explica por qué hoy se pide menos. Tocar una serie hecha deja corregirla y poner el RPE. Deslizarla la quita. El menú tiene
cambiar, ordenar, historial, discos (solo con barra) y quitar; el rango se cambia tocándolo. La imagen del ejercicio va junto al
nombre y entera: recortada al músculo no se entendía (Sergio, 1 de enero de 2027). Tocarla la amplía.

**Terminar** guarda y enseña el resumen: músculos, récords, totales y cada ejercicio frente a la vez anterior, con tu descanso
medio debajo de la mejor serie. El día, el inicio y el fin se cambian ahí. Si terminas más de 10 minutos después de la última
serie, el fin es la hora de esa serie (`finPorDefecto`). Con series por hacer se puede volver atrás y seguir; si has cambiado
ejercicios o series, ofrece actualizar la rutina.

**Progreso.** Tres apartados que se eligen arriba, en una cápsula como la de las pestañas y siempre a mano, y que caben casi enteros sin bajar: ejercicios
que suben y bajan en los últimos 30 días, series por grupo de la última semana cerrada sobre el mapa y su objetivo, y el peso.
Se recuerda el último. En una sola página había que bajar demasiado (Sergio, 23 de diciembre de 2026).

**Ficha del ejercicio.** 1RM a lo grande con lo ganado en el periodo, curva, próxima vez, sesiones y récords por repeticiones.
Debajo del nombre, la imagen del ejercicio junto a los músculos que trabaja; si no tiene, el mapa corporal va al final.

**Historial.** El mes con el color de cada rutina y la lista de sesiones. La sesión enseña cada serie, lo que cambia frente a la
vez anterior y, entre cada dos, lo que descansaste.

### Lo que se quitó en el rediseño

Notas, calentamientos, back-offs y superseries (las antiguas se conservan y se ven), «Repetir última», la señal del día, la
fatiga dentro de la sesión y la fiabilidad del 1RM.

## 6. Repaso después de cada cambio

1. ¿Se entiende qué hacer en dos segundos?
2. ¿Hay texto cortado o de menos de 13 px?
3. ¿Todos los objetivos miden 44 px o más?
4. ¿Funciona en claro, en Niebla, en oscuro, con letra grande y con movimiento reducido?

## 7. Decisiones de navegación y controles

| Decisión | Motivo |
|---|---|
| Barra de estado `default` en lugar de `black-translucent` | Con `black-translucent` el texto de la barra de estado es siempre blanco y desaparece en el tema claro. Con `default`, iOS la pinta según la apariencia del sistema y el contenido empieza debajo. |
| Cambiar de pestaña no deja entradas en el historial | En iOS el gesto de atrás nunca cruza pestañas. Al salir de una pestaña se rebobina su parte del historial y al volver se reconstruye, así que su pila se conserva. |
| Las hojas no entran en el historial | Una hoja es modal y efímera (HIG · Sheets). Si llega un «atrás» del sistema con una hoja abierta, la hoja se cierra y la navegación vuelve con normalidad. |
| Botón atrás con el título anterior, o «Atrás» si pasa de 14 caracteres | Es la regla de UINavigationBar: el título anterior solo si cabe. |
| Gesto de borde de 24 pt, con umbral del 35 % del ancho o un lanzamiento rápido | Coincide con la sensación de UINavigationController. La velocidad se suaviza para que un arrastre lento y corto no cuente como lanzamiento. |
| Un toque a media transición la acaba al momento y se atiende | Antes se perdía todo toque hecho en los 0,3 s que dura. La pantalla que entra ya se puede tocar y la que sale no; una capa que se cierra deja pasar los toques a lo de debajo. |
| Dos toques en el mismo sitio en menos de 250 ms son uno si el primero ha cambiado de pantalla o ha abierto o cerrado una capa | En un doble toque sin querer, el segundo caería en lo que haya salido debajo del dedo. |
| Segmentado y stepper de 34 pt de alto, con el área táctil ampliada a 44 pt | El tamaño visual es el del sistema y el área táctil cumple el mínimo de 44 pt (HIG · Layout). |
| Colores de grupo del usuario si existen; si no, la paleta del sistema | Los colores migrados son datos del usuario. Siguen usándose solo como punto, barra fina o relleno del diagrama. |
| Animaciones con la Web Animations API y un temporizador de respaldo | Algunos WebKit no resuelven `finished` en animaciones recién creadas; sin respaldo, la pila quedaría con dos pantallas visibles. |
| Velo de alertas y hojas de acciones con `--veil` | Con un velo del 20 %, en oscuro el contenido de detrás competía con el texto de la alerta. |


## 8. Decisiones de Ajustes y del entreno

| Decisión | Por qué |
|---|---|
| Ajustes guarda al momento, sin botón «Guardar» | Es el patrón de Ajustes de iOS. Solo las altas (rutina, grupo, fase, bloque) y los nombres usan una hoja o un botón explícito, porque crean algo nuevo. |
| Cambiar el nombre de un ejercicio o rutina reescribe las sesiones | El análisis agrupa por nombre canónico; sin reescribir, el historial quedaría partido en dos. Se pide confirmación con el número de sesiones afectadas. Si el nombre nuevo ya existe, se ofrece unirlos. |
| Reordenar con asa y arrastre; quitar deslizando | Igual que las listas editables de iOS. El asa ocupa 44 pt y tiene `touch-action: none` para que el desplazamiento de la página no interfiera. |
| Stepper compacto en el editor de rutina | Con el stepper normal, los nombres de ejercicio se partían en tres líneas a 390 pt. Las zonas táctiles siguen siendo de 44 pt de alto. |
| Valores de celda en una línea con puntos suspensivos | iOS nunca parte el valor de una celda; el título manda. |
| Calidad de los datos: cada aviso lleva a la pantalla que lo arregla | Un aviso que no se puede resolver con un toque es ruido. Los informativos (rutinas que ya no existen) no llevan chevron. |
| El entrenamiento se reabre como se dejó | Si se cerró la app con el entrenamiento minimizado, vuelve la barra; si estaba a pantalla completa, vuelve la pantalla completa con el mismo ejercicio, serie elegida y desplazamiento. Se recuerda en el almacenamiento local, que no guarda datos de entrenamiento. |

## 9. Decisiones de las actualizaciones

| Decisión | Por qué |
|---|---|
| Aviso de versión nueva arriba, como píldora, con «Recargar» | No tapa la tab bar, la barra del entrenamiento ni la del descanso. Se oculta durante el entrenamiento a pantalla completa para no distraer. |
| La versión nueva espera a que el usuario pulse | Recargar solo sin preguntar podría cortar un entrenamiento. Antes de activarla se guarda el entrenamiento en curso. |

## 10. Decisiones de accesibilidad

| Decisión | Por qué |
|---|---|
| Colores más oscuros (claro) / tintas más claras (oscuro) que los de iOS | La auditoría (`npm run a11y`) mide el contraste con colores resueltos; los del sistema no llegan a 4,5:1 en texto ni a 3:1 en gráficos. |
| Texto grande: el contenido crece sin límite; barras, cabeceras de hoja, segmentados y la cabecera de la tabla de series se limitan a ~20 px | Igual que iOS: las barras no escalan con los tamaños de accesibilidad y así nada se solapa. Los valores de celda pasan a otra línea en vez de cortarse. |
| Interruptor apagado en `--label-icono` (no el gris de iOS) | El gris del sistema se queda en 1,3:1 sobre la celda; un control necesita 3:1 para que se vea su estado. |
| Hojas, alertas y el entrenamiento atrapan el foco; Escape cierra o minimiza y el foco vuelve al botón de origen | Uso con teclado externo y VoiceOver. |
| Tarjeta «Añadir a pantalla de inicio» solo en Safari de iPhone sin instalar, una vez | Sin atajos en el manifiesto (iOS no los muestra). |

## 11. Otras decisiones

| Decisión | Por qué |
|---|---|
| El punto máximo de una gráfica avisa con háptica de impacto al recorrerla | Se siente el récord del periodo sin mirar. |
| Tarjeta de sesión con paleta fija, no la del tema | Se ve igual donde se publique. Se comparte como archivo PNG (hoja de Compartir) o se descarga. |
| Sonido: se desbloquea en cualquier toque, se reanuda al volver a la app y la campana reintenta si el contexto estaba parado; guardado también en `pagehide`/`freeze` | iOS suspende el audio (llamadas, Siri, bloqueo) y a veces cierra la app sin `visibilitychange`. |

## 12. Detalles

- Alertas con una etiqueta de más de 13 caracteres apilan los botones.
- Filas no pulsables de detalle: `estilo: "compacta"` (36 px). Las pulsables mantienen 44 pt.
- Cambiar ejercicio en sala: arriba, «Mismo músculo principal» (`equivalentes` en `core/musculos.js`) con los del mismo músculo; al elegir se aplica el tipo del catálogo (peso o solo repeticiones).
- Descanso propio por ejercicio (`catalogo[].descanso`, en la ficha del ejercicio): sustituye al de Ajustes; con «No» en Ajustes no hay descanso automático.
- Mapa por músculos: cada ejercicio cuenta en su subgrupo (pecho superior frente a pecho medio e inferior): el press plano tiene como principal el esternal y el inclinado el clavicular; el otro entra como secundario (peso ajustable, 0 = asignación estricta). Los ejercicios sin músculos se rellenan con «Asignar músculos automáticamente» (`asignarMusculos` en `core/musculos.js`); `baseDe` entiende nombres con paréntesis («Press Plano (Manc)»).
- `npm run demo` genera `gym-demo.json` con la rutina real de Sergio (12 semanas, músculos asignados); `node tools/demo.mjs --sintetico` conserva el historial del modelo de pruebas.
- Catálogo base de ejercicios (`core/catalogo-base-datos.js`, ~120 ejercicios con grupo, material, modo de carga y músculos): se añade desde Ajustes › Ejercicios › «Añadir ejercicios comunes» sin tocar los existentes.
- Ajustes › Ejercicios: «Unir ejercicios duplicados» (`unirDuplicados` en `editores/comun.js`) junta los repetidos del catálogo base en el que lleva su nombre, conserva historial, rutinas y ajustes (`fusionarAjustes`); la ficha permite borrar un ejercicio aunque tenga historial (`quitarDeHistorial`: lo quita de las sesiones y borra las que quedan vacías).
- **Borrar historial** (Ajustes › Datos): `store.borrarHistorial()` quita sesiones, pesajes, medidas, molestias y borrador y conserva rutinas, catálogo y ajustes (tablas de estándares incluidas); antes deja una copia interna («Antes de borrar»).
- **Borrar un ejercicio con historial**: `store.borrarEjercicio(id)` es una sola operación (`importar` con copia interna «borrar»): quita el ejercicio de sesiones (las que quedan vacías se descartan), catálogo y rutinas, desvincula las molestias (`ejercicioId:null`) y limpia el borrador en curso. La lógica pura está en `core/borrado.js`. `store.importar(m, motivo, borrador)` descarta siempre el entreno en curso (salvo el que se le pase) para no mezclar datos de dos conjuntos.
- **Renombrar / unir ejercicios** reasigna también sesiones, rutinas, molestias y borrador (`store.unirEjercicios`, lógica pura en `core/borrado.js`).
- **Mapa corporal** (`ui/cuerpo.js`): `assets/cuerpo-muscular.svg` lleva dos imágenes (frente y espalda, hechas con Gemini y recortadas) y una región tocable por trozo de músculo (`m-<músculo>-<lado>-<n>`), que genera `tools/cuerpo/generar.py` a partir de la imagen y de su versión segmentada por colores. El SVG se parsea una vez y cada diagrama es una copia. Las zonas con datos se tiñen con `--mapa` (el acento del tema claro también en oscuro, para que la escala de menos a más sea la misma) en 4 niveles, con `mix-blend-mode: multiply` sobre la imagen para conservar las fibras. Al enfocar un grupo, una capa negra atenúa el resto y la zona enfocada lleva un contorno blanco. El hueco del resumen tiene alto fijo, el mapa mantiene su alto en las tres vistas y tocar una zona ni desplaza la página ni cambia de cara (solo el selector lo hace). `generar.py` etiqueta solo la mitad izquierda y refleja la derecha (la figura es simétrica por construcción); los bordes se ajustan a las líneas de la imagen con una cuenca (watershed) y el pecho y el trapecio se parten después, con la forma ya ajustada. Las piezas que la fuente no separa (pecho superior/inferior, trapecio superior/romboides/medio-inferior) se parten con una línea geométrica.
- Historial: con dos sesiones el mismo día el calendario pregunta cuál abrir (`abrirSesionDelDia`); las filas de «Sesiones» de la ficha del ejercicio abren su sesión.
- El aviso «Actualización disponible» espera mientras haya un entreno en curso. Sale sobre la barra de pestañas y no arriba, donde taparía los
  apartados de Progreso; la pantalla gana ese hueco al final para que nada quede debajo.
