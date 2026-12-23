// Funciona sin internet. Al instalarse guarda toda la app; después, para cada archivo,
// intenta la red (para tener lo más nuevo) y si tarda más de 3 s o no hay red, usa la copia.
// En tu computadora espera más: así nunca mezcla archivos nuevos con copias viejas.
const VERSION = '2.6.2'; // la misma de js/version.js: al cambiarla, el teléfono baja la app nueva
const CACHE = 'mi-ukulele-' + VERSION;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'manifest.en.webmanifest', 'icon.svg', 'logo.svg', 'icon-maskable.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'css/app.css', 'css/curso.css', 'css/playa.css',
  ...['app', 'ask', 'audio', 'character', 'chords', 'cleanup', 'config', 'count', 'course', 'cue', 'hand', 'hands', 'i18n', 'icons', 'islands', 'isle-songs', 'jam', 'music', 'sfx', 'tune', 'shell', 'scenes', 'listen', 'merge', 'packs', 'seed', 'sheet', 'store', 'strum', 'tabs', 'tempo', 'theme', 'ui', 'voice', 'welcome', 'sync', 'verified', 'seals', 'version', 'whisper-worker', 'youtube', 'lessons', 'lang/es', 'lang/en', 'lang/lessons.es', 'lang/lessons.en'].map(f => `js/${f}.js`),
  ...['chords', 'data', 'ear', 'game', 'home', 'lesson', 'me', 'songs', 'tuner'].map(f => `js/views/${f}.js`),
];
self.addEventListener('install', e => {
  self.skipWaiting();
  // uno por uno: si falta un archivo, los demás igual se guardan
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => fetch(u, { cache: 'no-cache' }).then(r => r.ok && c.put(u, r))))));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('transformers')).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  const nav = req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname); // solo la portada: otras páginas no pisan su copia
  // la página principal se guarda sin «?url=…» (compartir desde YouTube), así no se llena el caché
  const key = nav ? new URL('./', location.href).href : url.origin + url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.ok) cache.put(key, r.clone()); // un error del servidor no pisa la copia buena
      return r;
    });
    const timeout = new Promise(res => setTimeout(res, location.hostname === 'localhost' ? 20000 : 3000, null));
    const fromNet = await Promise.race([net.catch(() => null), timeout]);
    if (fromNet) return fromNet;
    const cached = await cache.match(key, { ignoreSearch: true });
    return cached || net; // sin copia: hay que esperar a la red
  })());
});
