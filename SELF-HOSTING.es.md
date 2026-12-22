[English](SELF-HOSTING.md) · **Español**

# Hostear OpenUkulele tú mismo

No necesitas nuestro enlace para usar la app. Es HTML, CSS y JavaScript: no se compila, no tiene base de
datos propia ni servicios pagos. Elige hasta dónde quieres llegar:

| | Qué tienes | Tiempo |
| --- | --- | --- |
| [1. Tu copia en GitHub Pages](#1-tu-copia-en-github-pages) | toda la app en `https://<tu-usuario>.github.io/openukulele/` | 5 min |
| [2. Tu propio puente en Cloudflare](#2-tu-propio-puente-en-cloudflare-gratis) | + buscar videos y cifrados, + sincronizar equipos | 15 min |
| [3. Solo en tu computador](#3-solo-en-tu-computador) | todo, sin publicar nada en internet | 2 min |

## 1. Tu copia en GitHub Pages

1. Toca **Fork** arriba en [el repositorio](https://github.com/Meleangel28/openukulele).
2. En tu fork: **Settings → Pages → Build and deployment**: *Deploy from a branch*, rama `main`, carpeta `/ (root)`. Guarda.
3. En uno o dos minutos está en `https://<tu-usuario>.github.io/openukulele/`.

Nuestro puente solo le responde a nuestra dirección, así que en tu copia **no funcionan la búsqueda de
videos, la de cifrados ni sincronizar** hasta que publiques tu propio puente (paso 2). Todo lo demás sí:
afinador, libros de acordes, juegos, canciones (pegas tú el enlace de YouTube y el cifrado), la letra
sincronizada de LRCLIB y el tempo. Mientras tanto puedes poner
`BRIDGE = ''` en [`js/config.js`](js/config.js) para que la app no intente usar el nuestro (las búsquedas
te dirán que no hay servidor y pegas tú las cosas).

**Para tenerla al día:** en la página de tu fork, **Sync fork → Update branch** trae las versiones nuevas.
Los teléfonos bajan la versión nueva solos (el número de versión de `sw.js` cambia con cada publicación).

Cualquier hosting de archivos estáticos sirve igual (Cloudflare Pages, Netlify, tu propio servidor): subes la carpeta tal cual.

## 2. Tu propio puente en Cloudflare (gratis)

El puente ([`bridge/`](bridge)) busca videos y cifrados para la app y guarda las copias para sincronizar.
Corre en el plan gratis de Cloudflare: 100.000 pedidos y 100.000 escrituras en la base al día, mucho más
de lo que usa una persona o una familia. Necesitas [Node.js](https://nodejs.org) y una
[cuenta gratis de Cloudflare](https://dash.cloudflare.com/sign-up).

```bash
cd bridge
npx wrangler login                    # abre el navegador para entrar a Cloudflare
npx wrangler d1 create ukulele-sync   # la base para sincronizar; copia el database_id que muestra
```

Luego cambia dos archivos de `bridge/`:

- **`wrangler.toml`**: cambia `name` (la dirección será `https://<name>.<tu-subdominio>.workers.dev`)
  y pega tu `database_id`.
- **`worker.js`**: en `ALLOWED`, cambia `meleangel28\.github\.io` por tu dirección,
  por ejemplo `/^https:\/\/tu-usuario\.github\.io$/`.

```bash
npx wrangler deploy                   # muestra la dirección de tu puente
```

Las tablas (copias guardadas, cuentas, fichas de canciones y opiniones) se crean solas la primera vez que se usan. Al final, pon la dirección de tu puente en
[`js/config.js`](js/config.js) (`BRIDGE`), haz commit y push.

**Qué lo protege:** solo responde a las direcciones de `ALLOWED`, limita los pedidos por persona por minuto
(`[[ratelimits]]` en `wrangler.toml`), cada copia puede pesar hasta 300 KB y no entran códigos nuevos
cuando la base se acerca a los 500 MB gratis. En el plan gratis Cloudflare nunca te cobra: si se llega a un límite, el puente se pausa hasta las
00:00 UTC y la app sigue funcionando con lo que hay en cada equipo.

### Opcional: «Continuar con Google»

Sin esto el botón no aparece y todo lo demás funciona.

1. En [Google Auth Platform](https://console.cloud.google.com/auth/clients), crea un proyecto y llena **Branding**:
   nombre, correo de soporte, la dirección de tu app y tu `privacy.html`.
2. En **Clients → Create client → Web application**, agrega esta *Authorized redirect URI*:
   `https://<tu puente>/auth/callback`. Copia el client ID y el client secret.
3. Pon el client ID en `GOOGLE_CLIENT_ID` (`bridge/wrangler.toml`) y en `bridge/` corre:

   ```bash
   npx wrangler secret put GOOGLE_CLIENT_SECRET   # pega el client secret
   npx wrangler secret put SECRET                 # pega un texto largo al azar; no lo cambies después
   npx wrangler deploy
   ```

4. En **Audience**, toca *Publish app*. La app solo pide el identificador de la cuenta y el correo, que no necesitan
   la verificación de permisos de Google.

Si después cambias `SECRET`, las cuentas de Google ya conectadas dejan de servir y cada quien necesita su código.

## 3. Solo en tu computador

```bash
git clone https://github.com/Meleangel28/openukulele.git
cd openukulele
python serve.py                       # abre http://localhost:8790
```

`serve.py` (Python 3, sin instalar nada) sirve la app y también es puente, así que la búsqueda funciona.
`serve.py` no guarda copias: van al puente que diga `js/config.js`. Si no tienes uno, usa
*Ajustes → Mi progreso guardado → Descargar respaldo*.
El micrófono funciona en `localhost`; desde otro equipo de tu red necesita `https`.

## Sobre las páginas de terceros

El puente lee los resultados de búsqueda de YouTube y las páginas de ukulele-tabs.com. Este proyecto no
está afiliado a ellas, y leerlas automáticamente puede ir contra sus condiciones. Si publicas un puente,
**tú decides si lo usas, bajo tu propia responsabilidad.** Mira el aviso del [README](README.es.md).
