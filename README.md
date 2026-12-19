<div align="center">

**Español** · [English](README.en.md)

<img src="icon.svg" width="96" alt="Logo de Ukulele Coach">

# Ukulele Coach

**Aprende ukulele con una app que te escucha tocar.**

Afinador, acordes que se marcan solos cuando el micrófono los reconoce, tus canciones con
la letra sincronizada al video, juegos y una racha que te anima a tocar cada día.

**[▶ Abrir la app](https://meleangel28.github.io/ukulele-coach/)** · sin cuentas · gratis · funciona en el celular y en el computador

<img src="docs/telefonos.png" alt="La app en dos celulares: una canción con sus acordes y la pantalla Hoy con la racha" width="820">

</div>

---

## Cómo funciona

1. **Afinas.** Tocas una cuerda y la aguja te dice si subir o bajar. Cada cuerda afinada queda con ✓.
2. **Agregas una canción.** Pegas el enlace de YouTube: la app llena el nombre, el artista,
   el tempo y busca el cifrado. Lo ordena, lo revisa y, si está incompleto, te avisa antes de usarlo.
3. **Tocas.** La letra avanza con el video, cada acorde aparece encima de su palabra y el
   micrófono cuenta los acordes que tocas.
4. **Vuelves mañana.** La pantalla *Hoy* te arma la práctica del día: qué acorde repasar,
   cuál aprender y qué canción tocar.

## Lo que trae

### 🌎 En español y en inglés

La app también viene en **inglés**. Toma el idioma de tu navegador y lo cambias con un toque
en el botón de la barra de arriba. Recuerda tu elección.

### 🎶 Tus canciones, con la letra al ritmo del video

<img src="docs/cancion.png" alt="Página de una canción: letra con acordes encima, tiempos de cada línea, diagramas y rasgueo" width="820">

- **Acordes encima de la letra** y la línea actual resaltada mientras suena el video.
  Tocas cualquier palabra y el video salta ahí.
- **Letra sincronizada** con [LRCLIB](https://lrclib.net), sola, sin marcar nada.
- **Seguir mi voz**: si no hay video, cantas y la letra te sigue.
- **Modo escenario**: pantalla completa, letra grande y el acorde de *Ahora* y *Luego*.
- **Rasgueo** con flechas que se iluminan al compás y **tempo** de la canción
  (lo trae de Deezer).
- Hasta **5 ⭐** por canción, de «la tocaste» a «dominada»: completarla en el modo escenario,
  acordes limpios, cambios rápidos, de memoria y volver a tocarla una semana después.
  El estado (*por comenzar*, *en proceso*, *puliendo*, *aprendida*) avanza con ellas.

### ✨ Cifrados ordenados y revisados

Los cifrados de internet vienen como vienen: en mayúsculas, con errores, cortados. Al traer uno, la app:

- lo **ordena**: secciones como `[Coro]`, progresiones `C-G-Am` separadas, `A#` → `Bb`,
  acordes en español (`Do`, `Rem`) a letras, tildes al revés (`canciòn` → `canción`);
- **corrige la letra** comparándola con LRCLIB: errores de escritura (`Iluvia` → `lluvia`,
  `k` → `que`), líneas cortadas y letra en MAYÚSCULAS, sin cambiar palabras distintas
  (pueden ser otra versión de la canción);
- lo **revisa**: si tiene poca letra o casi no tiene acordes, prueba otra versión y, si
  ninguna está completa, te pregunta antes de usarla;
- te deja **cambiarlo** en *Ajustes → Cifrado*: eliges otra versión o pegas otro enlace.

Son reglas que corren en tu equipo, sin inteligencia artificial.

### 🎸 Libros de acordes que se marcan solos

<img src="docs/acordes.png" alt="Libros de acordes con diagramas y estados dominado, aprendiendo y oxidándose" width="820">

40 acordes en 4 libros, de los básicos a los avanzados. Tocas, el micrófono reconoce el acorde
y lo marca: **aprendiendo**, **dominado** (reconocido en 3 días distintos) u **oxidándose**
(hace mucho que no lo tocas). Cada acorde guarda cuántas veces lo tocaste y tu cambio más rápido.

### 🎯 Afinador y acordes en el celular

<img src="docs/afinador.png" alt="Afinador con aguja y detalle del acorde Am en el celular" width="820">

### ⏱️ Juegos

<img src="docs/juego.png" alt="Pantalla de juegos con grupos de acordes por tonalidad" width="820">

- **Contrarreloj**: empiezas con 30 s; cada acorde bien tocado suma tiempo y cada nivel va más rápido.
  Puedes jugarlo con los acordes de tus canciones o en *modo memoria* (sin diagrama).
- **Entrena el oído**: la app toca un acorde y tú adivinas cuál es.
- **Reto del día**: los mismos acordes para todos y una sola partida cuenta (puedes practicar antes).

### 🔥 Hoy: racha, meta semanal y 37 logros

<img src="docs/hoy.png" alt="Pantalla Hoy con la racha de días, estadísticas y la práctica del día" width="820">

Racha de días, meta semanal que te da **protectores de racha**, un plan de práctica para hoy
y 37 logros con su sonidito.

<div align="center">
<img src="docs/telefonos-claro.png" alt="Modo claro: lista de canciones y juego de oído" width="820">

*También en modo claro, y con varios diseños para elegir.*
</div>

## Instalarla en el celular

Abre **<https://meleangel28.github.io/ukulele-coach/>** en Chrome y elige
*Agregar a pantalla de inicio* / *Instalar app*. En Android, ya instalada, puedes
**compartir un video desde YouTube a la app** y se abre *Nueva canción* con ese enlace.

El micrófono necesita `https` (la versión publicada lo tiene) o `localhost`.

## Usarla en tu computador

```bash
python serve.py
```

y abre <http://localhost:8790>. `serve.py` sirve la app y hace de puente para buscar videos y
cifrados (ver abajo).

## ⚠️ Los puentes y las páginas de terceros

El navegador no deja leer directamente la búsqueda de YouTube ni ukulele-tabs, así que la app
usa un puente:

| Ruta | Qué hace |
| --- | --- |
| `/api/tab` | trae el cifrado de una página de ukulele-tabs.com |
| `/api/tabsearch` | busca canciones en ukulele-tabs.com |
| `/api/ytsearch` | busca videos en YouTube (leyendo la página de resultados) |
| `/api/ytinfo` | título y canal de un video (oEmbed de YouTube) |

Hay dos puentes con las mismas rutas: `serve.py`, en tu equipo, y `bridge/worker.js`, en internet,
para la versión publicada. El de internet corre gratis en
[Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/)
(100.000 pedidos al día) y solo responde a las direcciones de su lista `ALLOWED`:

```bash
cd bridge
npx wrangler login      # con tu cuenta de Cloudflare
npx wrangler deploy     # te da una dirección *.workers.dev
```

Pon esa dirección en `js/config.js` (`BRIDGE`).

**Este proyecto no está afiliado a esas páginas.** Leer su contenido de forma automática puede
ir contra sus términos de uso, y pueden cambiarlo o bloquearlo en cualquier momento (si haces
muchas búsquedas seguidas te piden una pausa). Está pensado para uso personal. **Cada persona
decide si lo usa, y lo hace bajo su propia responsabilidad y riesgo.** No subas ni compartas
cifrados o letras con derechos de autor.

Sin puente la app funciona igual: el nombre del video, la letra sincronizada y el tempo se
leen directo, y el cifrado lo pegas tú.

## Privacidad

- Tus datos viven en el `localStorage` de tu navegador. No hay cuentas.
- Si creas un **código de sincronización** (*Canciones → Tus datos en todos tus equipos*), una copia
  de tu progreso se guarda en el puente de Cloudflare (`bridge/sync.js`, base D1) para que tus otros
  equipos la traigan. El código es la llave: no se guarda tal cual, solo su huella SHA-256. Quien
  tenga el código puede ver ese progreso. Si no creas un código, no sale nada de tu navegador.
- *Canciones → Respaldo* descarga un archivo con todo, por si acaso.
- El sonido del micrófono se analiza en tu equipo. El reconocimiento de voz de Chrome puede
  enviarlo a los servidores de Google; el respaldo con Whisper corre en tu equipo (descarga el
  modelo la primera vez, unos 80–100 MB).

## Hecho con

HTML, CSS y JavaScript, sin compilación. Los acordes se reconocen con la Web Audio API:
la app mide qué notas suenan y las compara con cada acorde.

## Gracias 💛

Este proyecto existe gracias a herramientas abiertas y gratuitas que otras personas construyen
y comparten:

- **[LRCLIB](https://lrclib.net)**: letras sincronizadas, libres y hechas por su comunidad.
  Sin ella no habría letra al ritmo del video.
- **[Whisper](https://github.com/openai/whisper)** (OpenAI), en las versiones de
  [onnx-community](https://huggingface.co/onnx-community), y
  **[Transformers.js](https://github.com/huggingface/transformers.js)** de Hugging Face:
  reconocimiento de voz dentro del navegador.
- **[ONNX Runtime Web](https://github.com/microsoft/onnxruntime)**, que hace correr esos modelos.
- **[jsDelivr](https://www.jsdelivr.com)**, la CDN abierta que los sirve.
- **[Google Fonts](https://fonts.google.com)** y sus tipografías libres: Baloo 2, Nunito, Fredoka,
  Lexend, Quicksand, Plus Jakarta Sans, Atkinson Hyperlegible y Caveat Brush.
- **[Wrangler](https://github.com/cloudflare/workers-sdk)**, para publicar el puente.
- Las APIs abiertas de **Deezer** (tempo) y el **oEmbed de YouTube** (nombre de los videos).
- La comunidad de **[ukulele-tabs.com](https://www.ukulele-tabs.com)**, que comparte sus cifrados.
- Y los estándares web que lo hacen posible sin instalar nada: Web Audio, Web Speech,
  Service Workers y Web Share Target.

## Colaborar

¿Encontraste un error, tienes una idea o quieres programar algo? Lee [CONTRIBUTING.md](CONTRIBUTING.md)
y mira los issues con la etiqueta
[`good first issue`](https://github.com/Meleangel28/ukulele-coach/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

## Licencia

[MIT](LICENSE)
