# Ukulele Coach 🎵

Una app web para aprender ukulele **escuchándote con el micrófono**. Funciona en el navegador
(computador o celular), se puede instalar como app y guarda todo en tu propio navegador:
no hay cuentas ni servidores.

## Qué trae

- **Afinador** con modo guiado (G → C → E → A).
- **Libros de acordes** (40 acordes en 4 libros): el micrófono reconoce lo que tocas y marca cada
  acorde como *aprendiendo*, *dominado* u *oxidándose*.
- **Tus canciones**: agregas las que estás aprendiendo con su video de YouTube y su cifrado
  (acordes encima de la letra). La app:
  - sincroniza los acordes con el video;
  - te sigue mientras cantas (reconocimiento de voz del navegador, o Whisper local como respaldo);
  - trae la letra sincronizada de [LRCLIB](https://lrclib.net) cuando existe;
  - te da hasta 3 ⭐ por canción.
- **Juegos**:
  - *Contrarreloj*: empiezas con 30 s, cada acorde bien tocado suma segundos y cada nivel es más difícil.
  - *Entrena el oído*: la app toca un acorde y tú adivinas cuál es.
  - *Reto del día*: los mismos acordes para todos, una sola partida cuenta.
- **Hoy**: racha de días, meta semanal con protectores de racha, 37 logros y un plan de práctica.
- Una guía corta la primera vez: permiso del micrófono, afinar y agregar tu primera canción.

La app **empieza vacía**: tú agregas tus canciones desde *Canciones → Nueva*.

## Cómo usarla

Solo necesitas servir la carpeta. Con Python:

```bash
python serve.py
```

y abre <http://localhost:8790>. El micrófono necesita `localhost` o `https`.

También está publicada en **<https://meleangel28.github.io/ukulele-coach/>** (GitHub Pages).
Desde el celular ábrela ahí y elige *Instalar app* / *Agregar a pantalla de inicio*. En Android,
ya instalada, puedes **compartir un video de YouTube a la app** y abre *Nueva canción* con ese enlace.

En la versión publicada, buscar videos y cifrados solos necesita el **puente en internet**
(ver abajo). Sin él, la app funciona igual: pegas tú el enlace del video y el cifrado.

## ⚠️ El programa de Python (`serve.py`) y las páginas de terceros

`serve.py` sirve la app y además hace de puente con otras páginas, porque el navegador no
puede leerlas directamente:

| Ruta | Qué hace |
| --- | --- |
| `/api/tab` | trae el cifrado de una página de ukulele-tabs.com |
| `/api/tabsearch` | busca canciones en ukulele-tabs.com |
| `/api/ytsearch` | busca videos en YouTube (leyendo la página de resultados) |
| `/api/ytinfo` | título y canal de un video (oEmbed de YouTube) |

**Este proyecto no está afiliado a esas páginas.** Leer su contenido de forma automática puede
ir contra sus términos de uso, y pueden cambiar o bloquearlo en cualquier momento. Está pensado
para uso personal. **Cada persona decide si lo usa y lo hace bajo su propia responsabilidad y
riesgo.** No subas ni compartas cifrados o letras con derechos de autor.

Sin `serve.py` la app funciona igual: pegas tú el enlace del video y el cifrado.

### El puente en internet (`bridge/worker.js`)

Es lo mismo que el puente de `serve.py`, pero para la versión publicada. Corre gratis en
[Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/) (plan gratis:
100.000 pedidos al día) y solo responde a las direcciones de la lista `ALLOWED`.

```bash
cd bridge
npx wrangler login      # con tu cuenta de Cloudflare
npx wrangler deploy     # te da una dirección *.workers.dev
```

Pon esa dirección en `js/config.js` (`BRIDGE`). Rige el mismo aviso de arriba: **lo publicas y lo
usas bajo tu propia responsabilidad.**

## Cifrados ordenados

Al traer un cifrado, la app lo ordena sola (y en *Editar* está el botón **✨ Ordenar**, que se
puede deshacer): pasa las secciones a `[Coro]`, `[Verso]`…, separa progresiones como
`C-G-Am`, cambia acordes en español (`Do`, `Rem`) y `A#`→`Bb`, corrige tildes al revés
(`canciòn`) y quita la numeración de estrofas. Después compara la letra con la de
[LRCLIB](https://lrclib.net) y corrige errores de escritura (`Iluvia`→`lluvia`) y líneas
cortadas, sin cambiar palabras distintas (pueden ser otra versión de la canción).
Son reglas en tu equipo, sin inteligencia artificial.

## Privacidad

- Tus datos viven en el `localStorage` de tu navegador. Usa *Canciones → Respaldo* para
  descargarlos de vez en cuando.
- El audio del micrófono se analiza en tu equipo. El reconocimiento de voz de Chrome puede
  enviarlo a los servidores de Google; el respaldo con Whisper corre en tu equipo (descarga el
  modelo la primera vez, ~80–100 MB).

## Hecho con

HTML, CSS y JavaScript sin dependencias ni compilación.
[transformers.js](https://github.com/huggingface/transformers.js) se carga desde un CDN solo
cuando se usa Whisper.

## Licencia

[MIT](LICENSE)
