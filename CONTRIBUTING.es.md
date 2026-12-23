[English](CONTRIBUTING.md) · **Español**

# Cómo colaborar con OpenUkulele

¡Gracias por querer ayudar! Toda ayuda cuenta: arreglar un error, sumar un acorde, mejorar
un texto o contar qué te costó entender.

## Antes de empezar

- **¿Tienes una pregunta o una idea suelta?** Ábrela en [Discussions](../../discussions). Hacia dónde va el proyecto está en la [hoja de ruta](ROADMAP.es.md).
- **¿Encontraste un error o tienes una idea concreta?** Abre un [issue](../../issues/new/choose).
  Si es un error, cuenta qué hiciste, qué esperabas y qué pasó, y en qué celular o navegador.
- **¿Quieres programar algo?** Mira los issues con la etiqueta
  [`good first issue`](../../issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22):
  son tareas chicas pensadas para empezar. Comenta en el issue que lo tomas, así no lo hacen dos
  personas a la vez.
- **No hace falta pedir que te asignen un issue.** Deja ese comentario y manda tu pull request cuando
  esté listo. Si un issue ya está asignado pero lleva dos semanas sin moverse, está libre: avísalo en
  un comentario y adelante.

## Levantar la app en tu equipo

No hay que instalar nada ni compilar: es HTML, CSS y JavaScript.

```bash
git clone https://github.com/<tu-usuario>/openukulele.git
cd openukulele
python serve.py        # abre http://localhost:8790
```

El micrófono funciona en `localhost`. Si cambias un archivo y no ves el cambio, recarga con
**Ctrl+Shift+R** (la app guarda una copia para funcionar sin internet).

## Cómo está ordenado

| Dónde | Qué hay |
| --- | --- |
| `js/views/` | una pantalla por archivo: `songs.js` (canciones y modo escenario), `tuner.js`, `chords.js`, `game.js`, `ear.js`, `home.js` |
| `js/chords.js` | los acordes y sus diagramas (`frets` en orden G, C, E, A) |
| `js/audio.js`, `js/listen.js` | micrófono, afinador y reconocimiento de acordes |
| `js/tune.js` | cómo decide el afinador que una cuerda está afinada (`node test/afinador.test.mjs`) |
| `js/sheet.js`, `js/cleanup.js` | leer, ordenar y dibujar los cifrados |
| `js/lessons.js`, `js/isle-songs.js` | el curso y las canciones que cierran cada isla (`node test/islas.test.mjs`) |
| `js/cue.js` | los dos acordes que sirven de botón en *Inicio* y en las lecciones |
| `js/hands.js` | escoger una opción en *Inicio* con las cuerdas La y Sol, y su explicación |
| `js/hand.js` | el dibujo de la mano con los números de los dedos |
| `js/merge.js` | juntar dos copias del progreso de alguien (`node test/juntar.test.mjs`) |
| `js/store.js` | lo que se guarda en el navegador, estrellas, logros y racha |
| `js/sync.js`, `js/views/data.js` | guardar, cargar y cuenta (del lado del puente, `bridge/sync.js` y `bridge/account.js`; `node test/cuentas.test.mjs` lo prueba) |
| `css/app.css` | todos los estilos |
| `bridge/worker.js` | el puente en Cloudflare para buscar videos y cifrados |
| `sw.js` | la copia sin internet: si agregas un archivo `.js`, súmalo a `SHELL` |

## Textos e idiomas

La app está en español e inglés con el mismo código.

- **Todo texto que ve la persona pasa por `t('clave')`** de `js/i18n.js`. Para plurales usa `tn`,
  y para números y fechas, `num` y `date`. Nada de textos escritos directo en el código.
- **Un texto nuevo va en los dos diccionarios**, `js/lang/es.js` y `js/lang/en.js`, con la misma clave.
- Antes de enviar, corre `node test/i18n.test.mjs`. Revisa que los dos diccionarios tengan las mismas
  claves y las mismas `{variables}`, y que cada clave usada en el código exista.
- **No se traducen** los nombres de los acordes ni los títulos de las canciones.
- Las reglas de `js/cleanup.js` se quedan en español: ordenan cifrados que vienen en español.

## Al enviar tu cambio (pull request)

1. Haz un *fork*, crea una rama (`git checkout -b acorde-bb7`) y haz tu cambio.
2. **Pruébalo en tamaño de celular** (en Chrome: F12 → ícono del teléfono). La mayoría de la
   gente usa la app en el teléfono.
3. Revisa que la consola no muestre errores.
4. Si agregaste o cambiaste textos, ponlos en los dos idiomas y corre `node test/i18n.test.mjs`.
5. Abre el *pull request* contando qué cambiaste y por qué. Si cambia algo que se ve, suma una captura.

## Reglas de la casa

- **Nada de letras ni cifrados con derechos de autor** en el repositorio, ni en ejemplos ni en
  pruebas. Usa canciones inventadas.
- **La cuenta es opcional:** los datos de cada persona viven en su navegador. Guardar una copia, el nombre de usuario y Google los escoge cada quien.
- **Textos simples y en tono cercano.** Quien usa la app está aprendiendo ukulele, no programación.
- Botones con su nombre, no solo íconos, y de al menos 44 px para tocarlos con el dedo.

## Versiones

La app usa tres números, **MAYOR.MENOR.ARREGLO** (por ejemplo 1.2.3), y se ve en la tuerca de ajustes.

- Un arreglo suma el último número (1.2.3 → 1.2.4); algo nuevo, el del medio (1.2.4 → 1.3.0).
- Cambia `VERSION` en `js/version.js` **y** en `sw.js` (`node test/version.test.mjs` revisa que coincidan):
  así los teléfonos bajan la app nueva.
- Anota lo nuevo en `CHANGELOG.md` y `CHANGELOG.es.md`, y en las claves `version.news.*` de los dos diccionarios.
- Cada versión publicada se marca en GitHub como *release* (`v1.2.3`).

## El README siempre al día

Después de cada cambio, revisa **los dos README** (`README.md` en inglés y `README.es.md`) y las guías
(`SELF-HOSTING*.md`, `CONTRIBUTING*.md`):

- que cuenten lo que la app hace hoy, en los dos idiomas, con el mismo contenido;
- que las fotos muestren la app como se ve ahora. Para tomarlas de nuevo, con datos de ejemplo:
  `python serve.py 8792` y luego `node docs/capture.mjs` (escribe `docs/en/` y `docs/es/`).

Al colaborar aceptas que tu aporte se publique con la [licencia MIT](LICENSE) del proyecto.
